import test from "node:test";
import assert from "node:assert/strict";
import { COVER_MS, coverTitle, coverLines, needsCover } from "../scripts/cover.js";

test("cover titles", () => {
  assert.equal(coverTitle("social"), "Social Challenge");
  assert.equal(coverTitle("caravan"), "Caravan Challenge");
  assert.equal(coverTitle("skill"), "Skill Challenge");
  assert.equal(coverTitle("custom"), "Skill Challenge");
  assert.equal(coverTitle(undefined), "Skill Challenge");
});

test("cover shows once, only at the start of a run, for five seconds", () => {
  assert.equal(COVER_MS, 5000);
  assert.ok(needsCover({ runId: "a", atStart: true }, null));
  assert.ok(!needsCover({ runId: "a", atStart: true }, "a"));
  assert.ok(!needsCover({ runId: "a", atStart: false }, null));
  assert.ok(needsCover({ runId: "b", atStart: true }, "a"));
  assert.ok(!needsCover({ closed: true }, "a"));
});

test("cover title is two lines ending in an exclamation", () => {
  assert.equal(coverLines("Skill Challenge"), "<span>Skill</span><span>Challenge!</span>");
  assert.equal(coverLines("Caravan Challenge"), "<span>Caravan</span><span>Challenge!</span>");
});
