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

import { OPEN_BERTRUDE as T } from "../scripts/team-data.js";

test("Boggle intro introduces Pudding as the wizard's apprentice, with the warning kept for the GM", () => {
  assert.match(R.intro.text, /named Pudding in a prize ribbon/);
  assert.ok(R.intro.speech.some((x) => x.line.startsWith("Don't let Pudding fool you.")));
  assert.equal(R.intro.speech.length, 3);
});

test("Boggle has an early-win note for the GM", () => {
  assert.match(R.earlyWinNote, /exactly as in the picture/);
});

const teamScreens = [T.intro, ...T.rounds, T.endings.final];

test("mimic player-facing text holds no spoken lines", () => {
  for (const s of teamScreens) assert.doesNotMatch(s.text, /["“”]/);
  for (const r of T.rounds.filter((x) => x.kind !== "lock")) { assert.doesNotMatch(r.passText, /["“”]/); assert.doesNotMatch(r.forcedText, /["“”]/); }
  for (const v of T.lock.voices) for (const t of [v.text, v.pinText, v.missText]) assert.doesNotMatch(t, /["“”]/);
  for (const t of [T.lock.openText, T.lock.forcedText]) assert.doesNotMatch(t, /["“”]/);
});

test("mimic: every screen has lines for the GM to read", () => {
  for (const s of teamScreens) assert.ok(s.speech.length > 0 && s.speech.every((x) => x.who && x.line));
});
