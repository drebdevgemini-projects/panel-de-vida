import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  calculateCompliance,
  formatComplianceFormula,
  getActivityHeatmap,
  getComplianceBand,
  getGeneralHeatmap,
  getHeatmapWeeks,
  type HeatmapActivityInput,
  type HeatmapOccurrenceInput,
} from "./heatmap.ts";

const TODAY = "2026-06-25"; // jueves

function occ(
  overrides: Partial<HeatmapOccurrenceInput> &
    Pick<HeatmapOccurrenceInput, "id" | "activity_id" | "scheduled_date">,
): HeatmapOccurrenceInput {
  return {
    completed_at: null,
    skipped_at: null,
    ...overrides,
  };
}

describe("fórmula de cumplimiento (RF-43)", () => {
  it("excluye futuras, resta saltadas y no divide por cero", () => {
    const summary = calculateCompliance(
      [
        occ({
          id: "o1",
          activity_id: "a1",
          scheduled_date: "2026-06-22",
          completed_at: "2026-06-22T15:00:00Z",
        }),
        occ({
          id: "o2",
          activity_id: "a1",
          scheduled_date: "2026-06-23",
          skipped_at: "2026-06-23T15:00:00Z",
        }),
        occ({ id: "o3", activity_id: "a1", scheduled_date: "2026-06-24" }),
        occ({ id: "o4", activity_id: "a1", scheduled_date: "2026-06-26" }),
        occ({ id: "o5", activity_id: "a1", scheduled_date: "2026-06-19" }),
      ],
      TODAY,
    );
    assert.deepEqual(summary, {
      cumplidas: 1,
      programadas: 4,
      saltadas: 1,
      denominador: 3,
      porcentaje: 33,
    });
    assert.equal(
      formatComplianceFormula(summary),
      "1 ÷ (4 − 1) = 33 %",
    );
  });

  it("redondea porcentajes y devuelve Sin datos con denominador cero", () => {
    assert.equal(
      calculateCompliance(
        [
          occ({
            id: "o1",
            activity_id: "a1",
            scheduled_date: "2026-06-22",
            completed_at: "x",
          }),
          occ({
            id: "o2",
            activity_id: "a1",
            scheduled_date: "2026-06-23",
            completed_at: "x",
          }),
          occ({ id: "o3", activity_id: "a1", scheduled_date: "2026-06-24" }),
        ],
        TODAY,
      ).porcentaje,
      67,
    );

    const allSkipped = calculateCompliance(
      [
        occ({
          id: "o1",
          activity_id: "a1",
          scheduled_date: "2026-06-22",
          skipped_at: "x",
        }),
        occ({
          id: "o2",
          activity_id: "a1",
          scheduled_date: "2026-06-23",
          skipped_at: "x",
        }),
      ],
      TODAY,
    );
    assert.deepEqual(allSkipped, {
      cumplidas: 0,
      programadas: 2,
      saltadas: 2,
      denominador: 0,
      porcentaje: null,
    });
    assert.equal(
      formatComplianceFormula(allSkipped),
      "0 ÷ (2 − 2) = Sin datos",
    );

    const allFuture = calculateCompliance(
      [occ({ id: "o1", activity_id: "a1", scheduled_date: "2026-06-29" })],
      TODAY,
    );
    assert.equal(allFuture.programadas, 0);
    assert.equal(allFuture.porcentaje, null);

    const empty = calculateCompliance([], TODAY);
    assert.equal(empty.denominador, 0);
    assert.equal(empty.porcentaje, null);
  });

  it("asigna bandas por porcentaje", () => {
    assert.equal(getComplianceBand(null), "sin_datos");
    assert.equal(getComplianceBand(0), "cero");
    assert.equal(getComplianceBand(1), "bajo");
    assert.equal(getComplianceBand(66), "bajo");
    assert.equal(getComplianceBand(67), "medio");
    assert.equal(getComplianceBand(99), "medio");
    assert.equal(getComplianceBand(100), "alto");
  });

  it("genera las semanas del semestre con recientes primero", () => {
    const weeks = getHeatmapWeeks("2026-1", "recent-first");
    assert.equal(weeks.length, 26);
    assert.equal(weeks[0].mondayIso, "2026-06-29");
    assert.equal(weeks[0].label, "S27");
    assert.equal(weeks[0].rangeLabel, "29 jun – 5 jul");
    assert.equal(weeks[25].mondayIso, "2026-01-05");
    const chronological = getHeatmapWeeks("2026-1", "chronological");
    assert.equal(chronological[0].mondayIso, "2026-01-05");
  });
});

describe("mapa general (RF-42)", () => {
  const activities: HeatmapActivityInput[] = [
    { id: "a1", title: "Reunión", kind: "fija", archived_at: null },
    {
      id: "a2",
      title: "Archivada",
      kind: "fija",
      archived_at: "2026-05-01T12:00:00Z",
    },
    { id: "a3", title: "Variable", kind: "variable", archived_at: null },
    { id: "a4", title: "Sin datos", kind: "fija", archived_at: null },
  ];

  const occurrences: HeatmapOccurrenceInput[] = [
    occ({
      id: "o1",
      activity_id: "a1",
      scheduled_date: "2026-06-08",
    }),
    occ({
      id: "o2",
      activity_id: "a1",
      scheduled_date: "2026-06-15",
      completed_at: "x",
    }),
    occ({
      id: "o3",
      activity_id: "a1",
      scheduled_date: "2026-06-17",
      skipped_at: "x",
    }),
    occ({
      id: "o4",
      activity_id: "a1",
      scheduled_date: "2026-06-22",
      completed_at: "x",
    }),
    occ({
      id: "o5",
      activity_id: "a1",
      scheduled_date: "2026-06-24",
    }),
    occ({
      id: "o6",
      activity_id: "a1",
      scheduled_date: "2026-06-26",
    }),
    occ({
      id: "o7",
      activity_id: "a1",
      scheduled_date: "2026-06-29",
    }),
    occ({
      id: "o8",
      activity_id: "a2",
      scheduled_date: "2026-02-02",
      completed_at: "x",
    }),
    occ({
      id: "o9",
      activity_id: "a3",
      scheduled_date: "2026-06-22",
      completed_at: "x",
    }),
    occ({
      id: "o10",
      activity_id: "a4",
      scheduled_date: "2026-07-06",
      completed_at: "x",
    }),
    // Semana cuyo lunes (29 jun) cae en el semestre 1 aunque la fecha sea julio.
    occ({
      id: "o11",
      activity_id: "a4",
      scheduled_date: "2026-07-01",
      completed_at: "x",
    }),
  ];

  it("incluye solo fijas con ocurrencias en el semestre, activas primero", () => {
    const data = getGeneralHeatmap(activities, occurrences, TODAY, "2026-1");
    assert.equal(data.empty, false);
    assert.deepEqual(
      data.rows.map((row) => [row.activityId, row.archived]),
      [
        ["a1", false],
        ["a4", false],
        ["a2", true],
      ],
    );
    assert.equal(data.weeks[0].mondayIso, "2026-06-29");
    assert.equal(data.weeks.length, 26);
  });

  it("calcula celdas por semana con Sin datos y bandas", () => {
    const data = getGeneralHeatmap(activities, occurrences, TODAY, "2026-1");
    const row = data.rows.find((item) => item.activityId === "a1")!;
    const cellFor = (mondayIso: string) =>
      row.cells.find((cell) => cell.weekMondayIso === mondayIso)!;

    const weekJun22 = cellFor("2026-06-22");
    assert.equal(weekJun22.occurrenceCount, 3);
    assert.equal(weekJun22.porcentaje, 50);
    assert.equal(weekJun22.band, "bajo");
    assert.equal(weekJun22.bandLabel, "1–66 %");
    assert.match(weekJun22.ariaLabel, /50 % \(1 de 2 cumplidas\)/);

    const weekJun15 = cellFor("2026-06-15");
    assert.equal(weekJun15.porcentaje, 100);
    assert.equal(weekJun15.band, "alto");
    assert.equal(weekJun15.compliance.saltadas, 1);

    const weekJun8 = cellFor("2026-06-08");
    assert.equal(weekJun8.porcentaje, 0);
    assert.equal(weekJun8.band, "cero");

    const weekJun29 = cellFor("2026-06-29");
    assert.equal(weekJun29.porcentaje, null);
    assert.equal(weekJun29.band, "sin_datos");
    assert.equal(weekJun29.bandLabel, "Sin datos");
    assert.match(weekJun29.ariaLabel, /Sin datos/);

    const weekJun1 = cellFor("2026-06-01");
    assert.equal(weekJun1.occurrenceCount, 0);
    assert.equal(weekJun1.band, "sin_datos");
  });

  it("resume la actividad y el total del semestre con la fórmula", () => {
    const data = getGeneralHeatmap(activities, occurrences, TODAY, "2026-1");
    const row = data.rows.find((item) => item.activityId === "a1")!;
    assert.deepEqual(row.summary, {
      cumplidas: 2,
      programadas: 5,
      saltadas: 1,
      denominador: 4,
      porcentaje: 50,
    });
    assert.equal(row.formulaLabel, "2 ÷ (5 − 1) = 50 %");
    const archived = data.rows.find((item) => item.activityId === "a2")!;
    assert.equal(archived.formulaLabel, "1 ÷ (1 − 0) = 100 %");

    // a1 (2/5/1) + a2 (1/1/0); la de a4 (jul 1) es futura y no cuenta.
    assert.deepEqual(data.total, {
      cumplidas: 3,
      programadas: 6,
      saltadas: 1,
      denominador: 5,
      porcentaje: 60,
    });
    assert.equal(data.totalFormulaLabel, "3 ÷ (6 − 1) = 60 %");
  });

  it("asigna al semestre del lunes de la semana y no al mes de la fecha", () => {
    const laterToday = "2026-07-10";
    const sem1 = getGeneralHeatmap(activities, occurrences, laterToday, "2026-1");
    const row = sem1.rows.find((item) => item.activityId === "a4")!;
    assert.equal(row.cells[0].weekMondayIso, "2026-06-29");
    assert.equal(row.cells[0].porcentaje, 100);
    assert.equal(row.summary.programadas, 1);

    const sem2 = getGeneralHeatmap(activities, occurrences, laterToday, "2026-2");
    const rowA4 = sem2.rows.find((item) => item.activityId === "a4")!;
    assert.equal(
      rowA4.cells.some((cell) => cell.weekMondayIso === "2026-06-29"),
      false,
    );
    assert.equal(rowA4.cells[0].weekMondayIso, "2026-12-28");
    assert.equal(rowA4.summary.programadas, 1); // solo jul 6
  });

  it("muestra estado vacío si no hay fijas con historial", () => {
    const data = getGeneralHeatmap(
      [{ id: "v1", title: "Variable", kind: "variable", archived_at: null }],
      [occ({ id: "o1", activity_id: "v1", scheduled_date: "2026-06-22" })],
      TODAY,
      "2026-1",
    );
    assert.equal(data.empty, true);
    assert.deepEqual(data.rows, []);
    assert.equal(data.total.porcentaje, null);
  });
});

describe("mapa por actividad (RF-43)", () => {
  const occurrences: HeatmapOccurrenceInput[] = [
    occ({
      id: "o1",
      activity_id: "a1",
      scheduled_date: "2026-06-22", // lunes, cumplida
      completed_at: "x",
    }),
    occ({
      id: "o2",
      activity_id: "a1",
      scheduled_date: "2026-06-24", // miércoles, pendiente hoy
    }),
    occ({
      id: "o3",
      activity_id: "a1",
      scheduled_date: "2026-06-18", // jueves, pendiente último día
    }),
    occ({
      id: "o4",
      activity_id: "a1",
      scheduled_date: "2026-06-25", // jueves, saltada
      skipped_at: "x",
    }),
    occ({
      id: "o5",
      activity_id: "a1",
      scheduled_date: "2026-06-12", // viernes, no cumplida
    }),
    occ({
      id: "o6",
      activity_id: "a1",
      scheduled_date: "2026-07-01", // miércoles de la semana del 29 jun, futura
    }),
    occ({
      id: "o7",
      activity_id: "a1",
      scheduled_date: "2026-07-08", // semana del 6 jul, fuera del semestre 1
    }),
    occ({
      id: "o8",
      activity_id: "a2",
      scheduled_date: "2026-06-22",
      completed_at: "x",
    }),
  ];

  it("usa días programados como filas y semanas recientes primero", () => {
    const data = getActivityHeatmap(
      { id: "a1", title: "Reunión" },
      occurrences,
      TODAY,
      "2026-1",
    );
    assert.equal(data.empty, false);
    assert.deepEqual(
      data.rows.map((row) => row.weekday),
      [1, 3, 4, 5],
    );
    assert.equal(data.weeks[0].mondayIso, "2026-06-29");
    assert.equal(data.weeks.length, 26);
    assert.equal(data.rows[0].weekdayLabel, "Lunes");
    assert.equal(data.rows[0].weekdayShortLabel, "Lun");
  });

  it("muestra estados por fecha e incluye fechas reprogramadas", () => {
    const data = getActivityHeatmap(
      { id: "a1", title: "Reunión" },
      occurrences,
      TODAY,
      "2026-1",
    );
    const cellFor = (weekday: number, weekMondayIso: string) =>
      data.rows
        .find((row) => row.weekday === weekday)!
        .cells.find((cell) => cell.weekMondayIso === weekMondayIso)!;

    const mondayDone = cellFor(1, "2026-06-22");
    assert.equal(mondayDone.dateIso, "2026-06-22");
    assert.equal(mondayDone.status, "cumplida");
    assert.equal(mondayDone.stateLabel, "Cumplida");
    assert.equal(mondayDone.occurrenceId, "o1");
    assert.match(mondayDone.ariaLabel, /Lunes.*Cumplida/);

    const wedPending = cellFor(3, "2026-06-22");
    assert.equal(wedPending.status, "pendiente");
    assert.equal(wedPending.dateIso, "2026-06-24");

    const wedFuture = cellFor(3, "2026-06-29");
    assert.equal(wedFuture.status, "futura");
    assert.equal(wedFuture.dateIso, "2026-07-01");

    const thuPending = cellFor(4, "2026-06-15");
    assert.equal(thuPending.dateIso, "2026-06-18");
    assert.equal(thuPending.status, "pendiente");

    const thuSkipped = cellFor(4, "2026-06-22");
    assert.equal(thuSkipped.dateIso, "2026-06-25");
    assert.equal(thuSkipped.status, "saltada");

    const friMissed = cellFor(5, "2026-06-08");
    assert.equal(friMissed.dateIso, "2026-06-12");
    assert.equal(friMissed.status, "no_cumplida");

    const gap = cellFor(1, "2026-06-29");
    assert.equal(gap.dateIso, "2026-06-29");
    assert.equal(gap.status, "sin_datos");
    assert.equal(gap.stateLabel, "Sin programar");
    assert.equal(gap.occurrenceId, null);

    assert.equal(
      data.rows.some((row) => row.cells.some((cell) => cell.dateIso === "2026-07-08")),
      false,
    );
  });

  it("calcula la fórmula semestral de la actividad e informa vacío", () => {
    const data = getActivityHeatmap(
      { id: "a1", title: "Reunión" },
      occurrences,
      TODAY,
      "2026-1",
    );
    assert.deepEqual(data.compliance, {
      cumplidas: 1,
      programadas: 5,
      saltadas: 1,
      denominador: 4,
      porcentaje: 25,
    });
    assert.equal(data.formulaLabel, "1 ÷ (5 − 1) = 25 %");

    const empty = getActivityHeatmap(
      { id: "sin-ocurrencias", title: "Nada" },
      occurrences,
      TODAY,
      "2026-1",
    );
    assert.equal(empty.empty, true);
    assert.deepEqual(empty.rows, []);
    assert.equal(empty.compliance.porcentaje, null);
  });
});
