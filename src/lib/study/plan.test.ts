import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  MENSAJE_JW_PERMANECE,
  MENSAJE_JW_SOLO_PRIMERAS,
  applyPlanCategoryChange,
  deriveTopicStatus,
  getVisibleSectionTypes,
  hasSectionContent,
  proposeMonthPlan,
} from "./plan.ts";

describe("propuesta del plan mensual", () => {
  it("coloca JW Broadcasting en la semana 1 y rota las otras siete", () => {
    const weeks = proposeMonthPlan([
      "2026-03-02",
      "2026-03-09",
      "2026-03-16",
      "2026-03-23",
      "2026-03-30",
    ]);
    assert.deepEqual(
      weeks.map((week) => [week.weekIndex, week.category]),
      [
        [1, "jw_broadcasting"],
        [2, "jehova"],
        [3, "jesus"],
        [4, "organizacion"],
        [5, "historia_ciencia"],
      ],
    );
  });

  it("empieza por la categoría que lleva más tiempo sin verse", () => {
    const weeks = proposeMonthPlan(["2026-12-07", "2026-12-14", "2026-12-21"], {
      jehova: "2026-11-02",
      jesus: "2026-09-07",
      organizacion: "2026-10-05",
      historia_ciencia: null,
      cualidades: "2026-08-03",
      servicio: "2026-11-30",
      familia: "2026-10-26",
    });
    assert.deepEqual(
      weeks.map((week) => week.category),
      ["jw_broadcasting", "historia_ciencia", "cualidades"],
    );
  });

  it("devuelve lista vacía si el mes no tiene lunes", () => {
    assert.deepEqual(proposeMonthPlan([]), []);
  });
});

describe("ajuste de categoría del plan", () => {
  const baseWeeks = [
    { weekIndex: 1, category: "jw_broadcasting" as const },
    { weekIndex: 2, category: "familia" as const },
    { weekIndex: 3, category: "servicio" as const },
    { weekIndex: 4, category: "cualidades" as const },
  ];

  it("intercambia JW con la semana 2 al moverlo", () => {
    const result = applyPlanCategoryChange(baseWeeks, 2, "jw_broadcasting");
    assert.deepEqual(result, {
      ok: true,
      changes: [
        { weekIndex: 1, category: "familia" },
        { weekIndex: 2, category: "jw_broadcasting" },
      ],
    });
  });

  it("impide sacar JW de las dos primeras semanas", () => {
    const result = applyPlanCategoryChange(baseWeeks, 1, "servicio");
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.message, MENSAJE_JW_PERMANECE);
    }
  });

  it("impide poner JW en semana 3 o posterior", () => {
    const result = applyPlanCategoryChange(baseWeeks, 3, "jw_broadcasting");
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.message, MENSAJE_JW_SOLO_PRIMERAS);
    }
  });

  it("permite cambiar una semana no-JW y no marca cambios si repite", () => {
    assert.deepEqual(applyPlanCategoryChange(baseWeeks, 3, "jesus"), {
      ok: true,
      changes: [{ weekIndex: 3, category: "jesus" }],
    });
    assert.deepEqual(applyPlanCategoryChange(baseWeeks, 3, "servicio"), {
      ok: true,
      changes: [],
    });
  });
});

describe("estado y secciones visibles", () => {
  it("deriva guardado, programado y abordado", () => {
    assert.equal(
      deriveTopicStatus({ archivedAt: null, hasActiveSession: false }),
      "guardado",
    );
    assert.equal(
      deriveTopicStatus({ archivedAt: null, hasActiveSession: true }),
      "programado",
    );
    assert.equal(
      deriveTopicStatus({
        archivedAt: "2026-12-24T10:00:00Z",
        hasActiveSession: false,
      }),
      "abordado",
    );
  });

  it("oculta secciones vacías y exige texto o enlace", () => {
    assert.equal(hasSectionContent({ body: "  ", links: [] }), false);
    assert.equal(
      hasSectionContent({ body: "", links: [{ url: "https://jw.org" }] }),
      true,
    );
    assert.deepEqual(
      getVisibleSectionTypes({
        discurso_video: { body: "Introducción", links: [] },
        preguntas: { body: " ", links: [] },
        interactivo: {
          body: "",
          links: [{ url: "https://www.jw.org/es/" }],
        },
      }),
      ["discurso_video", "interactivo"],
    );
  });
});
