import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  buildRecentWeeksStrip,
  selectDetailOccurrence,
  summarizePreviousWeek,
} from "./views.ts";

describe("summarizePreviousWeek (RF-41)", () => {
  it("cuenta cumplidas de la semana anterior y pendientes aún dentro de los 7 días", () => {
    // Semana actual empieza lunes 2026-12-21; hoy es miércoles 2026-12-23.
    // Semana anterior: lunes 2026-12-14 a domingo 2026-12-20.
    // Ventana de 7 días desde hoy (2026-12-23): incluye fechas >= 2026-12-16.
    const summary = summarizePreviousWeek(
      [
        // Lunes 14: cumplida -> cuenta en cumplidas
        {
          scheduled_date: "2026-12-14",
          completed_at: "2026-12-14T20:00:00Z",
          skipped_at: null,
        },
        // Martes 15: sin marcar, pero 15 + 7 = 22 < 23 -> ya cerrada, NO pasa a esta semana
        {
          scheduled_date: "2026-12-15",
          completed_at: null,
          skipped_at: null,
        },
        // Miércoles 16: sin marcar, 16 + 7 = 23 >= 23 -> aún en gracia, pasa a esta semana
        {
          scheduled_date: "2026-12-16",
          completed_at: null,
          skipped_at: null,
        },
        // Viernes 18: saltada -> ni cumplida ni pasa
        {
          scheduled_date: "2026-12-18",
          completed_at: null,
          skipped_at: "2026-12-18T12:00:00Z",
        },
        // Domingo 20: sin marcar -> en gracia, pasa a esta semana
        {
          scheduled_date: "2026-12-20",
          completed_at: null,
          skipped_at: null,
        },
        // Lunes 21 (semana actual): se ignora en el resumen de semana anterior
        {
          scheduled_date: "2026-12-21",
          completed_at: "2026-12-21T12:00:00Z",
          skipped_at: null,
        },
      ],
      "2026-12-23",
    );

    assert.equal(summary.mondayIso, "2026-12-14");
    assert.equal(summary.endIso, "2026-12-20");
    assert.equal(summary.total, 5);
    assert.equal(summary.cumplidas, 1);
    assert.equal(summary.pasanAEstaSemana, 2);
  });
});

describe("buildRecentWeeksStrip (RF-35)", () => {
  it("genera 8 semanas recientes primero terminando en la semana actual", () => {
    const strip = buildRecentWeeksStrip(
      [
        {
          scheduled_date: "2026-12-22",
          completed_at: null,
          skipped_at: null,
        },
        {
          scheduled_date: "2026-12-15",
          completed_at: "2026-12-15T19:00:00Z",
          skipped_at: null,
        },
        {
          scheduled_date: "2026-12-08",
          completed_at: null,
          skipped_at: "2026-12-08T10:00:00Z",
        },
      ],
      "2026-12-24",
      8,
    );

    assert.equal(strip.length, 8);
    assert.equal(strip[0]?.mondayIso, "2026-12-21");
    assert.equal(strip[0]?.isCurrentWeek, true);
    assert.equal(strip[0]?.compliance.porcentaje, 0);
    assert.equal(strip[1]?.mondayIso, "2026-12-14");
    assert.equal(strip[1]?.compliance.porcentaje, 100);
    assert.equal(strip[2]?.mondayIso, "2026-12-07");
    assert.equal(strip[2]?.allSkipped, true);
    assert.equal(strip[2]?.compliance.porcentaje, null);
    assert.equal(strip[7]?.mondayIso, "2026-11-02");
  });
});

describe("selectDetailOccurrence (RF-35)", () => {
  const sample = [
    { id: "occ-mon", scheduled_date: "2026-12-21" },
    { id: "occ-thu", scheduled_date: "2026-12-24" },
    { id: "occ-sat", scheduled_date: "2026-12-26" },
  ];

  it("selecciona la fecha solicitada cuando existe", () => {
    const res = selectDetailOccurrence(sample, "2026-12-26", "2026-12-24");
    assert.equal(res.occurrence?.id, "occ-sat");
    assert.equal(res.dateNotice, null);
  });

  it("informa fecha inválida o sin ocurrencia sin lanzar excepción", () => {
    const invalid = selectDetailOccurrence(sample, "2026-99-99", "2026-12-24");
    assert.equal(invalid.occurrence, null);
    assert.equal(invalid.dateNotice, "invalid_date");

    const missing = selectDetailOccurrence(sample, "2026-12-25", "2026-12-24");
    assert.equal(missing.occurrence, null);
    assert.equal(missing.dateNotice, "not_found_for_date");
  });

  it("sin fecha solicitada prioriza hoy y luego la más cercana de la semana actual", () => {
    const onToday = selectDetailOccurrence(sample, undefined, "2026-12-24");
    assert.equal(onToday.occurrence?.id, "occ-thu");

    const upcomingInWeek = selectDetailOccurrence(
      sample,
      undefined,
      "2026-12-22",
    );
    assert.equal(upcomingInWeek.occurrence?.id, "occ-thu");
  });
});
