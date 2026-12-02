import test from "node:test";
import assert from "node:assert/strict";
import { createTeam, playTeamRound, needFor, latchTotal, teamEnding } from "../scripts/team-engine.js";
import { ending } from "../scripts/race-engine.js";
import { OPEN_BERTRUDE as T } from "../scripts/team-data.js";
import { SKILL_NAMES, RACES } from "../scripts/race-data.js";

const mk = (n) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, skills: {} }));
const picks = (run, runners) => Object.fromEntries(runners.map((r) => [r.id, T.rounds[run.round].skills[0]]));
// rng that yields the given d20 faces in order
const faces = (...f) => { let i = 0; return () => (f[i++] - 1) / 20 + 0.001; };
const play = (run, runners, ...f) => playTeamRound(T, run, runners, picks(run, runners), {}, faces(...f));

test("registered as a team race with a display name for every skill", () => {
  assert.equal(RACES[T.id], T);
  for (const r of T.rounds) for (const s of r.skills) assert.ok(SKILL_NAMES[s], s);
  assert.equal(T.mode, "team");
});

test("every round has four actions, a DC and gag lines", () => {
  for (const r of T.rounds) {
    assert.equal(r.skills.length, 4);
    for (const s of r.skills) assert.ok(r.actions[s]);
    assert.ok(r.dc >= 12 && r.spit.length && r.passSpeech.length && r.forcedSpeech.length);
  }
  assert.deepEqual(T.rounds.map((r) => r.dc), [12, 13, 15, 14]);
});

test("a latch needs 2 successes, or 1 with three players or fewer; the rescue needs 3", () => {
  assert.equal(needFor(T.rounds[0], 4), 2);
  assert.equal(needFor(T.rounds[0], 3), 1);
  assert.equal(needFor(T.rounds[0], 1), 1);
  assert.equal(needFor(T.rounds[3], 5), 3);
  assert.equal(needFor(T.rounds[3], 2), 2);
  assert.equal(latchTotal(T), 3);
});

test("passing a latch opens it; misses are swallowed, not hurt", () => {
  const runners = mk(4);
  const out = play(createTeam(T, runners), runners, 12, 12, 1, 1);
  assert.equal(out.result.passed, true);
  assert.equal(out.result.successes, 2);
  assert.equal(out.run.opened, 1);
  assert.equal(out.run.round, 1);
  assert.deepEqual([out.run.score.p0, out.run.score.p2, out.run.score.p3], [0, 1, 1]);
  assert.match(out.result.loss, /P2 and P3 are swallowed to the waist and spat out slimed\./);
  assert.match(out.result.loss, /gets the credit/);
});

test("a failed latch still opens: the wizard forces it, and nobody loses", () => {
  const runners = mk(4);
  const out = play(createTeam(T, runners), runners, 11, 11, 11, 11);
  assert.equal(out.result.passed, false);
  assert.equal(out.run.opened, 0);
  assert.equal(out.run.round, 1);
  assert.ok(!out.run.finished);
  assert.match(out.result.loss, /hard thump with a ladle/);
  assert.ok(!/credit/.test(out.result.loss));
  assert.equal(out.result.speech[0].line, T.rounds[0].forcedSpeech[0].line);
});

test("a full run: three latches, then the rescue, then the ending", () => {
  const runners = mk(4);
  let run = createTeam(T, runners);
  run = play(run, runners, 20, 20, 20, 20).run;
  run = play(run, runners, 20, 20, 20, 20).run;
  run = play(run, runners, 20, 20, 20, 20).run;
  assert.equal(run.opened, 3);
  assert.ok(!run.finished && !teamEnding(T, run));
  const last = play(run, runners, 20, 20, 20, 1);
  assert.equal(last.result.passed, true);
  assert.ok(last.run.finished);
  assert.equal(last.run.round, 3, "round stays on the last round once finished");
  assert.equal(ending(T, last.run, runners).title, "Berty is thrown out!");
  assert.throws(() => play(last.run, runners, 20, 20, 20, 20));
});

test("rescue falls short: the groom still comes out", () => {
  const runners = mk(4);
  let run = createTeam(T, runners);
  for (let i = 0; i < 3; i++) run = play(run, runners, 20, 20, 20, 20).run;
  const last = play(run, runners, 20, 20, 1, 1);
  assert.equal(last.result.passed, false);
  assert.match(last.result.loss, /groom shoots out/);
  assert.ok(last.run.finished);
});

test("modifiers, advantage and the DC all apply", () => {
  const runners = [{ id: "a", name: "Ann", skills: { thf: 5 } }, { id: "b", name: "Bo", skills: { thf: 0 } }];
  const run = createTeam(T, runners);
  const out = playTeamRound(T, run, runners, { a: "thf", b: "thf" }, { b: "adv" }, faces(7, 3, 12));
  assert.deepEqual(out.result.rolls.map((r) => [r.nat, r.total, r.success]), [[7, 12, true], [12, 12, true]]);
});

test("a missing or off-list pick blocks the roll", () => {
  const runners = mk(2);
  assert.throws(() => playTeamRound(T, createTeam(T, runners), runners, { p0: "thf" }));
  assert.throws(() => playTeamRound(T, createTeam(T, runners), runners, { p0: "thf", p1: "ath" }));
});

test("gag lines name the player who was swallowed", () => {
  const runners = mk(2);
  const out = play(createTeam(T, runners), runners, 1, 1);
  assert.ok(out.result.speech.some((s) => s.line.includes("P0")));
  assert.ok(out.result.speech.every((s) => !s.line.includes("{name}")));
});
