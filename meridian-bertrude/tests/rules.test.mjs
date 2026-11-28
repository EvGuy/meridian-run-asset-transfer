import test from "node:test";
import assert from "node:assert/strict";
import * as r from "../scripts/rules.js";
import { VOICES, voiceId, nextVoice, line } from "../scripts/voices.js";
const item = (o = {}) => ({ type: "loot", system: { quantity: 1, weight: { value: 10, units: "lb" }, ...o } });

test("weight counts stacks and converts kg", () => {
  assert.equal(r.totalWeight([item({ quantity: 3 })]), 30);
  assert.ok(Math.abs(r.itemWeight(item({ weight: { value: 1, units: "kg" } })) - 2.2046) < 1e-6);
});
test("300 lb is allowed, anything over is refused; held items count", () => {
  const held = { ...item({ weight: { value: 290 } }), flags: { [r.MOD]: { held: {} } } };
  assert.equal(r.checkFits([held], item(), 1, 300), null);
  assert.match(r.checkFits([held], item({ weight: { value: 10.5 } }), 1, 300), /full/);
});
test("containers, bad quantities and identified items are refused", () => {
  assert.ok(r.checkMovable({ type: "container", system: {} }, 1));
  for (const q of [0, -1, 1.5, 2]) assert.ok(r.checkMovable(item(), q));
  assert.ok(r.checkFeed(item({ identified: true })));
  assert.equal(r.checkFeed(item({ identified: false })), null);
});
test("one try per item between long rests", () => {
  assert.ok(r.canPersuade({ lastTry: 4 }, 4));
  assert.equal(r.canPersuade({ lastTry: 4 }, 5), null);
  assert.equal(r.canPersuade({ lastTry: null }, 0), null);
  assert.ok(r.canPersuade(null, 5));
});
test("success releases; third failed attempt is the pity release", () => {
  assert.equal(r.resolveAttempt({ fails: 0 }, { total: 13, dc: 13, rest: 1 }).released, true);
  const a = r.resolveAttempt({ fails: 0 }, { total: 1, dc: 13, rest: 1 });
  const b = r.resolveAttempt(a.held, { total: 1, dc: 13, rest: 2 });
  const c = r.resolveAttempt(b.held, { total: 1, dc: 13, rest: 3 });
  assert.deepEqual([a.released, b.released, c.released, c.pity], [false, false, true, true]);
});
test("every voice has six lines and three challenges", () => {
  for (const v of Object.keys(VOICES)) {
    for (const k of ["greet","store","hold","refuse","release","poke"]) assert.ok(line(v, k).text);
    assert.equal(r.CHALLENGES[v].length, 3);
  }
  assert.equal(r.TREATS.length, 6);
});
test("challenges only work for the awake voice", () => {
  assert.equal(r.findChallenge("berty", "con").save, "con");
  assert.equal(r.findChallenge("hinge", "con"), null);
  assert.equal(r.findChallenge("dowager", "per").skill, "per");
});
test("a long rest always changes the voice", () => {
  for (const v of Object.keys(VOICES)) for (const n of [0, 0.49, 0.5, 0.999]) {
    assert.notEqual(nextVoice(v, n), v);
    assert.ok(VOICES[nextVoice(v, n)]);
  }
  assert.equal(voiceId("junk"), "berty");
});
