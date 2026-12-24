import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  findConflicts,
  type ConflictAssigneeMap,
  type ConflictOccurrence,
} from "./conflicts.ts";

const ANA = { profileId: "p-ana", displayName: "Ana" };
const LUIS = { profileId: "p-luis", displayName: "Luis" };
const EVA = { profileId: "p-eva", displayName: "Eva" };
const PEDRO = { profileId: "p-pedro", displayName: "Pedro" };

const ASSIGNEES: ConflictAssigneeMap = {
  a1: [ANA, LUIS],
  a2: [ANA, EVA],
  a3: [PEDRO],
  a4: [ANA, LUIS],
};

function occ(
  overrides: Partial<ConflictOccurrence> & Pick<ConflictOccurrence, "id">,
): ConflictOccurrence {
  return {
    activity_id: "a1",
    title: "Actividad",
    scheduled_date: "2026-12-24",
    time: "08:00",
    duration_minutes: 60,
    ...overrides,
  };
}

describe("cruces de horario (RF-31)", () => {
  it("detecta solapamiento en el mismo día con responsable compartido", () => {
    const conflicts = findConflicts(
      [
        occ({ id: "o1", activity_id: "a1", title: "Reunión" }),
        occ({
          id: "o2",
          activity_id: "a2",
          title: "Estudio",
          time: "08:30",
          duration_minutes: 30,
        }),
        occ({
          id: "o3",
          activity_id: "a3",
          title: "Gym",
          time: "08:30",
          duration_minutes: 30,
        }),
        occ({
          id: "o4",
          activity_id: "a4",
          title: "Llamada",
          time: "09:00",
          duration_minutes: 30,
        }),
      ],
      ASSIGNEES,
    );
    assert.equal(conflicts.length, 1);
    const [conflict] = conflicts;
    assert.equal(conflict.date, "2026-12-24");
    assert.equal(conflict.startTime, "08:00");
    assert.deepEqual(conflict.occurrenceIds, ["o1", "o2"]);
    assert.deepEqual(conflict.activityIds, ["a1", "a2"]);
    assert.deepEqual(conflict.titles, ["Reunión", "Estudio"]);
    assert.deepEqual(conflict.sharedAssignees, [ANA]);
    assert.equal(
      conflict.message,
      "jue 24 dic, 8:00 a. m.: «Reunión» y «Estudio» coinciden con Ana.",
    );
  });

  it("no marca cruce si no comparten responsable o son días distintos", () => {
    const conflicts = findConflicts(
      [
        occ({ id: "o1", activity_id: "a1" }),
        occ({ id: "o2", activity_id: "a3", time: "08:30" }),
        occ({ id: "o3", activity_id: "a2", scheduled_date: "2026-12-25" }),
      ],
      ASSIGNEES,
    );
    assert.deepEqual(conflicts, []);
  });

  it("sin hora nunca genera cruce", () => {
    const conflicts = findConflicts(
      [
        occ({ id: "o1", activity_id: "a1", time: null }),
        occ({ id: "o2", activity_id: "a2", time: null }),
      ],
      ASSIGNEES,
    );
    assert.deepEqual(conflicts, []);
  });

  it("sin duración compara solo la hora de inicio (punto dentro del intervalo)", () => {
    const base = { activity_id: "a1" as const, scheduled_date: "2026-12-24" };
    const shared = [
      occ({ ...base, id: "p1", activity_id: "a1", time: "10:00", duration_minutes: null }),
      occ({ ...base, id: "p2", activity_id: "a2", time: "10:00", duration_minutes: null }),
    ];
    const bothPoints = findConflicts(shared, ASSIGNEES);
    assert.equal(bothPoints.length, 1);
    assert.deepEqual(bothPoints[0].occurrenceIds, ["p1", "p2"]);

    const pointInside = findConflicts(
      [
        occ({ ...base, id: "p1", activity_id: "a1", time: "10:00", duration_minutes: null }),
        occ({ ...base, id: "p2", activity_id: "a2", time: "09:30", duration_minutes: 60 }),
      ],
      ASSIGNEES,
    );
    assert.equal(pointInside.length, 1);

    const pointAtEnd = findConflicts(
      [
        occ({ ...base, id: "p1", activity_id: "a1", time: "10:00", duration_minutes: null }),
        occ({ ...base, id: "p2", activity_id: "a2", time: "09:30", duration_minutes: 30 }),
      ],
      ASSIGNEES,
    );
    assert.equal(pointAtEnd.length, 0);

    const pointAtStartOfOther = findConflicts(
      [
        occ({ ...base, id: "p1", activity_id: "a1", time: "09:00", duration_minutes: 60 }),
        occ({ ...base, id: "p2", activity_id: "a2", time: "09:00", duration_minutes: null }),
      ],
      ASSIGNEES,
    );
    assert.equal(pointAtStartOfOther.length, 1);
  });

  it("intervalos que solo se tocan no son cruce", () => {
    const conflicts = findConflicts(
      [
        occ({ id: "o1", activity_id: "a1", time: "08:00", duration_minutes: 60 }),
        occ({
          id: "o2",
          activity_id: "a2",
          time: "09:00",
          duration_minutes: 30,
        }),
      ],
      ASSIGNEES,
    );
    assert.deepEqual(conflicts, []);
  });

  it("filtra por rango de fechas y usa scheduled_date reprogramada", () => {
    const occurrences = [
      occ({
        id: "o1",
        activity_id: "a1",
        title: "Reunión",
        scheduled_date: "2026-12-24",
      }),
      occ({
        id: "o2",
        activity_id: "a2",
        title: "Estudio",
        scheduled_date: "2026-12-24",
        time: "08:30",
        duration_minutes: 30,
      }),
      occ({
        id: "o3",
        activity_id: "a1",
        title: "Reunión",
        scheduled_date: "2026-12-31",
      }),
      occ({
        id: "o4",
        activity_id: "a2",
        title: "Estudio",
        scheduled_date: "2026-12-31",
        time: "08:30",
        duration_minutes: 30,
      }),
    ];
    const all = findConflicts(occurrences, ASSIGNEES);
    assert.equal(all.length, 2);
    assert.equal(
      findConflicts(occurrences, ASSIGNEES, {
        dateFrom: "2026-12-31",
        dateTo: "2026-12-31",
      }).length,
      1,
    );
    assert.equal(
      findConflicts(occurrences, ASSIGNEES, { dateTo: "2026-12-24" }).length,
      1,
    );
    assert.equal(
      findConflicts(occurrences, ASSIGNEES, { dateFrom: "2026-12-25" }).length,
      1,
    );
  });

  it("informa varios responsables compartidos", () => {
    const conflicts = findConflicts(
      [
        occ({ id: "o1", activity_id: "a1" }),
        occ({ id: "o2", activity_id: "a4", time: "08:15" }),
      ],
      ASSIGNEES,
    );
    assert.equal(conflicts.length, 1);
    assert.deepEqual(
      conflicts[0].sharedAssignees.map((item) => item.displayName),
      ["Ana", "Luis"],
    );
    assert.match(conflicts[0].message, /Ana, Luis/);
  });
});
