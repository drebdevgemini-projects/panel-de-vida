import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  completeStudySessionSchema,
  createStudyTopicSchema,
  decodeLinksField,
  generateStudyPlanSchema,
  studySessionInputSchema,
  updatePlanWeekSchema,
  updateStudyTopicSchema,
} from "./validators.ts";

const TOPIC_ID = "11111111-1111-4111-8111-111111111111";
const WEEK_ID = "22222222-2222-4222-8222-222222222222";
const SESSION_ID = "33333333-3333-4333-8333-333333333333";
const RESPONSIBLE_ID = "44444444-4444-4444-8444-444444444444";

function emptySections() {
  return {
    discurso_video: { body: "", responsibleId: "", links: "[]" },
    preguntas: { body: "", responsibleId: "", links: "[]" },
    interactivo: { body: "", responsibleId: "", links: "[]" },
  };
}

describe("validadores de temas", () => {
  it("acepta un tema con enlace oficial y descarta filas vacías", () => {
    const parsed = createStudyTopicSchema.safeParse({
      title: "  La paciencia en el hogar  ",
      category: "cualidades",
      reference: " Santiago 5:7-11 ",
      notes: "",
      links: JSON.stringify([
        { label: "Lectura", url: "https://www.jw.org/es/biblioteca/" },
        { label: " ", url: " " },
      ]),
    });
    assert.equal(parsed.success, true);
    if (parsed.success) {
      assert.equal(parsed.data.title, "La paciencia en el hogar");
      assert.equal(parsed.data.reference, "Santiago 5:7-11");
      assert.equal(parsed.data.notes, null);
      assert.equal(parsed.data.links.length, 1);
      assert.equal(parsed.data.links[0].url, "https://www.jw.org/es/biblioteca/");
    }
  });

  it("rechaza enlaces ajenos a jw.org y enlaces vacíos", () => {
    const foreign = createStudyTopicSchema.safeParse({
      title: "Tema",
      category: "familia",
      reference: "",
      notes: "",
      links: JSON.stringify([{ label: "Video", url: "https://example.com/v" }]),
    });
    assert.equal(foreign.success, false);
    if (!foreign.success) {
      assert.match(
        foreign.error.issues.map((issue) => issue.message).join(" "),
        /jw\.org/,
      );
    }

    const empty = createStudyTopicSchema.safeParse({
      title: "Tema",
      category: "familia",
      reference: "",
      notes: "",
      links: "[]",
    });
    assert.equal(empty.success, false);
  });

  it("rechaza título vacío, categoría inválida y JSON roto", () => {
    const base = {
      title: " ",
      category: "otra",
      reference: "",
      notes: "",
      links: "{roto",
    };
    const parsed = createStudyTopicSchema.safeParse(base);
    assert.equal(parsed.success, false);
    assert.equal(decodeLinksField("{roto"), "invalid-json");
  });

  it("valida actualización con id y limita enlaces", () => {
    const parsed = updateStudyTopicSchema.safeParse({
      topicId: TOPIC_ID,
      title: "Tema",
      category: "jesus",
      reference: "",
      notes: "Nota",
      links: JSON.stringify([{ label: "", url: "https://jw.org" }]),
    });
    assert.equal(parsed.success, true);
    const tooMany = updateStudyTopicSchema.safeParse({
      topicId: TOPIC_ID,
      title: "Tema",
      category: "jesus",
      reference: "",
      notes: "",
      links: JSON.stringify(
        Array.from({ length: 9 }, (_, i) => ({
          label: `L${i}`,
          url: "https://jw.org",
        })),
      ),
    });
    assert.equal(tooMany.success, false);
  });
});

describe("validadores del plan", () => {
  it("acepta mes con día 1 y semana con categoría válida", () => {
    assert.equal(
      generateStudyPlanSchema.safeParse({ monthStart: "2026-12-01" })
        .success,
      true,
    );
    assert.equal(
      generateStudyPlanSchema.safeParse({ monthStart: "2026-12-02" })
        .success,
      false,
    );
    assert.equal(
      updatePlanWeekSchema.safeParse({
        planWeekId: WEEK_ID,
        category: "jw_broadcasting",
      }).success,
      true,
    );
  });
});

describe("validadores de sesiones", () => {
  it("acepta una sesión con una sola sección con texto", () => {
    const sections = emptySections();
    sections.discurso_video = {
      body: "Presentación breve",
      responsibleId: RESPONSIBLE_ID,
      links: "",
    };
    const parsed = studySessionInputSchema.safeParse({
      sessionId: "",
      planWeekId: WEEK_ID,
      topicId: TOPIC_ID,
      scheduledDate: "2026-12-24",
      scheduledTime: "19:30",
      scheduledEndTime: "21:00",
      sections,
    });
    assert.equal(parsed.success, true);
    if (parsed.success) {
      assert.equal(parsed.data.sessionId, null);
      assert.equal(parsed.data.scheduledTime, "19:30");
      assert.equal(parsed.data.scheduledEndTime, "21:00");
      assert.equal(
        parsed.data.sections.discurso_video.responsibleId,
        RESPONSIBLE_ID,
      );
    }

    const invertedRange = studySessionInputSchema.safeParse({
      sessionId: "",
      planWeekId: WEEK_ID,
      topicId: TOPIC_ID,
      scheduledDate: "2026-12-24",
      scheduledTime: "19:30",
      scheduledEndTime: "19:00",
      sections,
    });
    assert.equal(invertedRange.success, false);

    const endWithoutStart = studySessionInputSchema.safeParse({
      sessionId: "",
      planWeekId: WEEK_ID,
      topicId: TOPIC_ID,
      scheduledDate: "2026-12-24",
      scheduledTime: "",
      scheduledEndTime: "21:00",
      sections,
    });
    assert.equal(endWithoutStart.success, false);
  });

  it("acepta sección interactiva solo con enlaces", () => {
    const sections = emptySections();
    sections.interactivo = {
      body: "",
      responsibleId: "",
      links: JSON.stringify([{ label: "Quién soy", url: "https://jw.org" }]),
    };
    const parsed = studySessionInputSchema.safeParse({
      sessionId: SESSION_ID,
      planWeekId: WEEK_ID,
      topicId: TOPIC_ID,
      scheduledDate: "2026-12-24",
      scheduledTime: "",
      sections,
    });
    assert.equal(parsed.success, true);
    if (parsed.success) {
      assert.equal(parsed.data.sessionId, SESSION_ID);
      assert.equal(parsed.data.scheduledTime, null);
      assert.equal(parsed.data.sections.interactivo.links.length, 1);
    }
  });

  it("rechaza sesión sin ninguna sección con contenido", () => {
    const sections = emptySections();
    sections.preguntas = {
      body: "   ",
      responsibleId: RESPONSIBLE_ID,
      links: "[]",
    };
    const parsed = studySessionInputSchema.safeParse({
      sessionId: "",
      planWeekId: WEEK_ID,
      topicId: TOPIC_ID,
      scheduledDate: "2026-12-24",
      scheduledTime: "",
      sections,
    });
    assert.equal(parsed.success, false);
    if (!parsed.success) {
      assert.match(
        parsed.error.issues.map((issue) => issue.message).join(" "),
        /al menos una sección/,
      );
    }
  });

  it("rechaza tema inválido, hora inválida, responsable inválido y fecha inválida", () => {
    const sections = emptySections();
    sections.discurso_video = {
      body: "Texto",
      responsibleId: "",
      links: "",
    };
    const base = {
      sessionId: "",
      planWeekId: WEEK_ID,
      topicId: "no-es-uuid",
      scheduledDate: "2026-02-30",
      scheduledTime: "25:99",
      sections,
    };
    assert.equal(studySessionInputSchema.safeParse(base).success, false);

    const badResponsible = emptySections();
    badResponsible.discurso_video = {
      body: "Texto",
      responsibleId: "abc",
      links: "[]",
    };
    assert.equal(
      studySessionInputSchema.safeParse({
        ...base,
        topicId: TOPIC_ID,
        scheduledDate: "2026-12-24",
        scheduledTime: "",
        sections: badResponsible,
      }).success,
      false,
    );
  });

  it("valida el cierre de sesión", () => {
    assert.equal(
      completeStudySessionSchema.safeParse({ sessionId: SESSION_ID }).success,
      true,
    );
    assert.equal(
      completeStudySessionSchema.safeParse({ sessionId: "x" }).success,
      false,
    );
  });
});
