import test from "node:test";
import assert from "node:assert/strict";
import { createTeam, playTeamRound, needFor, latchTotal, teamEnding, lockReady, pickerCount, roleOf, skillOf } from "../scripts/team-engine.js";
import { ending } from "../scripts/race-engine.js";
import { OPEN_BERTRUDE as T } from "../scripts/team-data.js";
import { SKILL_NAMES, RACES } from "../scripts/race-data.js";

const mk = (n, skills = {}) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, skills }));
// rng that yields the given d20 faces in order; a d4 is read as floor(x*4)+1, so use d4(n) for it
const faces = (...f) => { let i = 0; return () => (f[i++] - 1) / 20 + 0.001; };
const d4 = (n) => (n - 1) / 4 + 0.001;
const seq = (...x) => { let i = 0; return () => x[i++]; };
const PICKER = "pick:thf", ASSIST = "assist:inv";
const pickAll = (runners, first = PICKER, rest = ASSIST) => Object.fromEntries(runners.map((r, i) => [r.id, i === 0 ? first : rest]));
const play = (run, runners, picks, edges, rng) => playTeamRound(T, run, runners, picks, edges ?? {}, rng);

test("registered as a team race with a display name for every skill", () => {
  assert.equal(RACES[T.id], T);
  for (const r of T.rounds) for (const s of r.skills) assert.ok(SKILL_NAMES[skillOf(s)], s);
  assert.equal(T.mode, "team");
});

test("five lock rounds cycle the three voices, then the rescue", () => {
  assert.equal(T.rounds.length, 6);
  assert.deepEqual(T.rounds.slice(0, 5).map((r) => r.voice), ["Berty", "Lady Dowager", "The Hinge", "Berty", "Lady Dowager"]);
  assert.ok(T.rounds[5].rescue && T.rounds[5].kind !== "lock");
  assert.deepEqual(T.lock.pinDcs, [12, 13, 15]);
  assert.equal(latchTotal(T), 3);
});

test("every lock round offers pick, assist and its voice's four distraction skills", () => {
  for (const r of T.rounds.filter((x) => x.kind === "lock")) {
    assert.deepEqual(r.groups.map((g) => g.role), ["pick", "assist", "distract"]);
    assert.equal(r.groups[2].skills.length, 4);
    for (const s of r.skills) assert.ok(r.actions[s], s);
  }
});

test("exactly one picker is required", () => {
  const runners = mk(3);
  const run = createTeam(T, runners);
  assert.equal(lockReady(T.rounds[0], runners, pickAll(runners)), true);
  assert.equal(lockReady(T.rounds[0], runners, { p0: PICKER, p1: PICKER, p2: ASSIST }), false);
  assert.equal(lockReady(T.rounds[0], runners, { p0: ASSIST, p1: ASSIST, p2: ASSIST }), false);
  assert.equal(lockReady(T.rounds[0], runners, { p0: PICKER }), false);
  assert.throws(() => play(run, runners, { p0: PICKER, p1: PICKER, p2: ASSIST }), /Exactly one/);
  assert.throws(() => play(run, runners, { p0: PICKER, p1: "distract:per", p2: ASSIST }), /no choice picked/);
  assert.equal(pickerCount({ a: PICKER, b: ASSIST }), 1);
  assert.equal(roleOf("assist:inv"), "assist");
  assert.equal(skillOf("assist:inv"), "inv");
});

test("a solo player can pick the lock alone", () => {
  const runners = mk(1);
  const out = play(createTeam(T, runners), runners, { p0: PICKER }, {}, faces(15));
  assert.equal(out.result.passed, true);
  assert.equal(out.run.opened, 1);
});

test("a pick that beats the pin DC sets a pin; the voice rotates", () => {
  const runners = mk(3);
  // helpers roll first (p1 assist, p2 assist), then the picker: 15 vs DC 12 sets pin 1. Assists miss (1,1): no d4.
  const out = play(createTeam(T, runners), runners, pickAll(runners), {}, faces(1, 1, 15));
  assert.equal(out.result.passed, true);
  assert.equal(out.run.opened, 1);
  assert.equal(out.run.round, 1);
  assert.match(out.result.loss, /pin clicks/);
  assert.match(out.result.loss, /1 of 3 pins are set/);
  assert.equal(out.result.speech[0].line, T.lock.voices[0].pinSpeech[0].line);
});

test("a miss never undoes a pin and nobody is swallowed", () => {
  const runners = mk(3);
  let run = createTeam(T, runners);
  run = play(run, runners, pickAll(runners), {}, faces(1, 1, 20)).run;
  assert.equal(run.opened, 1);
  const out = play(run, runners, pickAll(runners), {}, faces(1, 1, 2));
  assert.equal(out.result.passed, false);
  assert.equal(out.run.opened, 1);
  assert.doesNotMatch(out.result.loss, /swallowed/);
  assert.match(out.result.loss, /slimed/);
  assert.match(out.result.speech[0].line, /P0/);
  assert.equal(out.run.round, 2);
});

test("a successful distraction gives the picker advantage; none gives none", () => {
  const runners = mk(2);
  const dist = { p0: PICKER, p1: "distract:prf" };
  // p1 distract roll 14 (DC 13 ok), then picker rolls two dice (3, 14): takes 14 vs DC 12
  const out = play(createTeam(T, runners), runners, dist, {}, faces(14, 3, 14));
  assert.equal(out.result.rolls[0].edge, "adv");
  assert.equal(out.result.rolls[0].nat, 14);
  assert.equal(out.result.passed, true);
  assert.match(out.result.loss, /keeps Berty busy/);
  // failed distraction (5): one die only
  const none = play(createTeam(T, runners), runners, dist, {}, faces(5, 14));
  assert.equal(none.result.rolls[0].edge, "");
  assert.match(none.result.loss, /watching the picker's hands/);
});

test("a successful assist adds 1d4 to the picker's roll", () => {
  const runners = mk(2);
  const picks = { p0: PICKER, p1: ASSIST };
  // assist 15 ok; picker 9 (needs 12); d4 -> 4 gives 13
  const out = play(createTeam(T, runners), runners, picks, {}, seq(14 / 20 + 0.001, 8 / 20 + 0.001, d4(4)));
  assert.equal(out.result.rolls[0].extra, 4);
  assert.equal(out.result.rolls[0].total, 13);
  assert.equal(out.result.passed, true);
  // two assists still add only one d4
  const three = mk(3);
  const two = play(createTeam(T, three), three, pickAll(three), {}, seq(14 / 20 + 0.001, 14 / 20 + 0.001, 8 / 20 + 0.001, d4(1)));
  assert.equal(two.result.rolls[0].extra, 1);
});

test("modifiers apply: picker's Thieves' Tools bonus and a helper's skill bonus", () => {
  const runners = [{ id: "a", name: "Ann", skills: { thf: 5 } }, { id: "b", name: "Bo", skills: { inv: 2 } }];
  const out = play(createTeam(T, runners), runners, { a: PICKER, b: ASSIST }, {}, faces(10, 7));
  const [pick, help] = out.result.rolls;
  assert.equal(help.total, 12);          // 10 + 2 vs DC 13: fails, so no d4 is read
  assert.equal(pick.total, 12);          // 7 + 5, no assist
  assert.equal(pick.extra, 0);
});

test("pin DCs climb 12, 13, 15 and the lock opens on the third pin", () => {
  const runners = mk(2);
  let run = createTeam(T, runners);
  const win = () => { const o = play(run, runners, pickAll(runners), {}, faces(1, 20)); run = o.run; return o; };
  assert.equal(play(run, runners, pickAll(runners), {}, faces(1, 12)).result.rolls[0].dc, 12);
  win();
  assert.equal(play(run, runners, pickAll(runners), {}, faces(1, 12)).result.passed, false);
  assert.equal(play(run, runners, pickAll(runners), {}, faces(1, 13)).result.rolls[0].dc, 13);
  win();
  assert.equal(play(run, runners, pickAll(runners), {}, faces(1, 14)).result.passed, false);
  const last = win();
  assert.equal(last.result.lock.open, true);
  assert.match(last.result.loss, /springs open/);
  assert.equal(run.round, 5, "jumps to the rescue round");
  assert.ok(!run.finished);
});

test("the wizard forces the lock after five rounds, with no loss", () => {
  const runners = mk(2);
  let run = createTeam(T, runners);
  for (let i = 0; i < 4; i++) { const o = play(run, runners, pickAll(runners), {}, faces(1, 2)); run = o.run; assert.equal(o.result.lock.forced, false); }
  assert.equal(run.round, 4);
  const o = play(run, runners, pickAll(runners), {}, faces(1, 2));
  assert.equal(o.result.lock.forced, true);
  assert.match(o.result.loss, /thumps the lid with a ladle/);
  assert.equal(o.run.round, 5);
  assert.ok(!o.run.finished);
});

test("GM edge: advantage on the picker works, and disadvantage cancels against a distraction", () => {
  const runners = mk(2);
  const adv = play(createTeam(T, runners), runners, { p0: PICKER, p1: ASSIST }, { p0: "adv" }, faces(1, 2, 9));
  assert.equal(adv.result.rolls[0].nat, 9 > 2 ? 9 : 2);
  const dis = play(createTeam(T, runners), runners, { p0: PICKER, p1: "distract:prf" }, { p0: "dis" }, faces(15, 3));
  assert.equal(dis.result.rolls[0].edge, "", "distraction cancels disadvantage");
});

test("the rescue still needs 3 successes, a miss is a slime and not a swallowing, and the ending follows", () => {
  const runners = mk(4);
  let run = createTeam(T, runners);
  run = { ...run, round: 5, opened: 3 };
  const rescue = T.rounds[5];
  assert.equal(needFor(rescue, 5), 3);
  const picks = Object.fromEntries(runners.map((r) => [r.id, rescue.skills[0]]));
  const out = playTeamRound(T, run, runners, picks, {}, faces(20, 20, 20, 1));
  assert.equal(out.result.passed, true);
  assert.match(out.result.loss, /P3 comes away slimed/);
  assert.doesNotMatch(out.result.loss, /swallowed/);
  assert.ok(out.run.finished);
  assert.equal(ending(T, out.run, runners).title, "Berty is thrown out!");
  const short = playTeamRound(T, run, runners, picks, {}, faces(20, 20, 1, 1));
  assert.equal(short.result.passed, false);
  assert.match(short.result.loss, /groom shoots out/);
  assert.ok(short.run.finished);
  assert.throws(() => playTeamRound(T, out.run, runners, picks, {}, faces(1, 1, 1, 1)));
  assert.equal(teamEnding(T, { finished: false }), null);
});

test("the rescue round has a pass picture that is a real file and survives normalising", async () => {
  const { normalizeChallenge } = await import("../scripts/challenge-data.js");
  const fs = await import("node:fs");
  const r = T.rounds[5];
  assert.ok(r.resultImage && r.resultImage.endsWith("mimic-rescue.webp"));
  assert.ok(fs.existsSync(new URL("../assets/scenes/mimic-rescue.webp", import.meta.url)));
  const n = normalizeChallenge(structuredClone(T), "team");
  assert.equal(n.rounds[5].resultImage, r.resultImage);
});
