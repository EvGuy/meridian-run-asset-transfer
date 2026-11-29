import test from "node:test";
import assert from "node:assert/strict";
import { CATCH_THE_BOGGLE as R } from "../scripts/race-data.js";

const screens = [R.intro, ...R.rounds, R.endings.player, R.endings.rival];

test("player-facing descriptions hold no spoken lines", () => {
  for (const s of screens) assert.doesNotMatch(s.text, /["“”]|sss/);
});

test("every screen has lines for the GM to read", () => {
  for (const s of screens) assert.ok(s.speech.length > 0 && s.speech.every((x) => x.who && x.line));
});
