import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  formatWeekdayMaskLabel,
  isValidWeekdayMask,
  maskHasDate,
  maskHasWeekday,
  maskToWeekdays,
  weekdaysToMask,
} from "./masks.ts";

describe("máscara de días de la semana", () => {
  it("convierte días ISO a bits lunes..domingo y viceversa", () => {
    assert.equal(weekdaysToMask([1]), 1);
    assert.equal(weekdaysToMask([7]), 64);
    assert.equal(weekdaysToMask([1, 7]), 65);
    assert.equal(weekdaysToMask([1, 3, 5]), 1 + 4 + 16);
    assert.equal(weekdaysToMask([1, 2, 3, 4, 5, 6, 7]), 127);
    assert.deepEqual(maskToWeekdays(65), [1, 7]);
    assert.deepEqual(maskToWeekdays(127), [1, 2, 3, 4, 5, 6, 7]);
    assert.deepEqual(maskToWeekdays(0), []);
    assert.deepEqual(maskToWeekdays(128), []);
  });

  it("valida rango y rechaza días inválidos", () => {
    assert.equal(isValidWeekdayMask(1), true);
    assert.equal(isValidWeekdayMask(127), true);
    assert.equal(isValidWeekdayMask(0), false);
    assert.equal(isValidWeekdayMask(128), false);
    assert.equal(isValidWeekdayMask(1.5), false);
    assert.throws(() => weekdaysToMask([0]));
    assert.throws(() => weekdaysToMask([8]));
    assert.throws(() => weekdaysToMask([1.5]));
  });

  it("consulta si un día o una fecha están en la máscara", () => {
    const mask = weekdaysToMask([1, 4]);
    assert.equal(maskHasWeekday(mask, 1), true);
    assert.equal(maskHasWeekday(mask, 4), true);
    assert.equal(maskHasWeekday(mask, 2), false);
    assert.equal(maskHasWeekday(mask, 8), false);
    assert.equal(maskHasDate(mask, "2026-12-21"), true);
    assert.equal(maskHasDate(mask, "2026-12-24"), true);
    assert.equal(maskHasDate(mask, "2026-12-22"), false);
    assert.equal(maskHasDate(mask, "2026-02-30"), false);
  });

  it("formatea la etiqueta corta de la máscara", () => {
    assert.equal(formatWeekdayMaskLabel(weekdaysToMask([1, 3, 5])), "Lun, Mié, Vie");
    assert.equal(formatWeekdayMaskLabel(weekdaysToMask([7])), "Dom");
    assert.equal(formatWeekdayMaskLabel(0), "");
  });
});
