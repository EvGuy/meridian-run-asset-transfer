import test from "node:test";
import assert from "node:assert/strict";
import { createRace, playRound, activePower, dcFor, ending } from "../scripts/race-engine.js";
import { CATCH_THE_BOGGLE as R, SKILL_NAMES } from "../scripts/race-data.js";

const runners = [{ id: "a", name: "Ann", skills: {} }, { id: "b", name: "Bo", skills: {} }];
const picks = (run, id) => Object.fromEntries(runners.map((r) => [r.id, R.rounds[run.round].skills[0]]));
// rng that yields the given d20 faces in order
const faces = (...f) => { let i = 0; return () => (f[i++] - 1) / 20 + 0.001; };
const play = (run, a, b, edges = {}) => playRound(R, run, runners, picks(run), edges, faces(...(Array.isArray(a) ? a : [a]), ...(Array.isArray(b) ? b : [b])));

test("every round skill has a display name", () => {
  for (const r of R.rounds) for (const s of r.skills) assert.ok(SKILL_NAMES[s], s);
});

test("DC is 13, then 15 for the catch", () => {
  assert.equal(dcFor(R, 0), 13); assert.equal(dcFor(R, 1), 13); assert.equal(dcFor(R, 2), 15);
});

test("three successes wins; a 14 does not make the catch", () => {
  let run = createRace(R, runners);
  run = play(run, 13, 1).run; run = play(run, 13, 1).run;
  const miss = play(run, 14, 1);
  assert.equal(miss.run.score.a, 2);
  const hit = play(run, 15, 1);
  assert.deepEqual(hit.run.winners, ["a"]);
  assert.ok(hit.run.finished);
  assert.equal(hit.result.loss, R.finalLoss);
  assert.equal(ending(R, hit.run, runners).title, "Ann catches him!");
});

test("same round: higher total wins, exact tie is shared", () => {
  let run = createRace(R, runners);
  run = play(run, 20, 20).run; run = play(run, 20, 20).run;
  assert.deepEqual(play(run, 16, 19).run.winners, ["b"]);
  assert.deepEqual(play(run, 18, 18).run.winners, ["a", "b"]);
});

test("nobody at three after round 4: the rival wins", () => {
  let run = createRace(R, runners);
  for (let i = 0; i < 4; i++) run = play(run, 1, 1).run;
  assert.ok(run.finished); assert.deepEqual(run.winners, []);
  assert.equal(ending(R, run, runners).title, "Granny Maud wins!");
  assert.throws(() => playRound(R, run, runners, {}, {}));
});

test("powers start the round after the leader reaches the score", () => {
  let run = createRace(R, runners);
  const r1 = play(run, 13, 1);
  assert.equal(r1.result.power, null);
  assert.equal(activePower(R, r1.run).name, "Greased Up");
  const r2 = play(r1.run, 13, 1);
  assert.equal(r2.result.power.name, "Greased Up");
  assert.equal(activePower(R, r2.run).name, "Rift Hopping");
  assert.equal(r2.result.worry.name, "Ann");
});

test("clothing goes every round, credited to the best success", () => {
  const run = createRace(R, runners);
  assert.equal(play(run, 14, 18).result.loss, "Bo comes away with his hat!");
  assert.equal(play(run, 1, 1).result.loss, "He snags his hat on something and leaves it behind.");
});

test("each player keeps one pet name", () => {
  let run = createRace(R, runners);
  const r1 = play(run, 1, 1); const r2 = play(r1.run, 1, 1);
  assert.notEqual(r1.run.pets.a, r1.run.pets.b);
  assert.deepEqual(r1.run.pets, r2.run.pets);
  assert.ok(r2.result.taunts[0].text.includes(r2.run.pets.a));
});

test("advantage and disadvantage pick the right die", () => {
  const run = createRace(R, runners);
  const out = play(run, [2, 19], [19, 2], { a: "adv", b: "dis" });
  assert.deepEqual(out.result.rolls.map((r) => r.nat), [19, 2]);
});

test("a missing or off-list pick blocks the roll", () => {
  const run = createRace(R, runners);
  assert.throws(() => playRound(R, run, runners, { a: "ath" }));
  assert.throws(() => playRound(R, run, runners, { a: "ath", b: "arc" }));
});

test("odds stay in the intended range at 60% per roll", () => {
  const four = ["a", "b", "c", "d"].map((id) => ({ id, name: id, skills: Object.fromEntries(Object.keys(SKILL_NAMES).map((k) => [k, 4])) }));
  let seed = 7; const rng = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  let rival = 0; const n = 20000;
  for (let i = 0; i < n; i++) {
    let run = createRace(R, four);
    while (!run.finished) run = playRound(R, run, four, Object.fromEntries(four.map((r) => [r.id, R.rounds[run.round].skills[0]])), {}, rng).run;
    if (!run.winners.length) rival++;
  }
  console.log(`rival wins ${(rival / n * 100).toFixed(1)}%`);
  assert.ok(rival / n > 0.07 && rival / n < 0.18);
});
