import test from "node:test";
import assert from "node:assert/strict";
import { TRESCOTT_CHALLENGE as T } from "../scripts/trescott-challenge.js";
import { createRun, effectiveDc, availableOptions, resolveOption, applyResult, makeRng, scoreOutcome, migrate } from "../scripts/engine.js";
import { SKILL_NAMES } from "../scripts/race-data.js";

const party = [
  { id: "a", name: "A", skills: { per: 5, his: 5, itm: 5, prf: 5 } },
  { id: "b", name: "B", skills: { per: 3, his: 3, itm: 3, prf: 3 } }
];

test("every option points at a real node and a real skill", () => {
  for (const n of Object.values(T.nodes)) for (const o of n.options) {
    assert.ok(SKILL_NAMES[o.skill], o.id);
    assert.ok(T.nodes[o.successNodeId] && T.nodes[o.failureNodeId], o.id);
    assert.ok(o.successLine && o.failureLine && o.critSuccessLine && o.critFailureLine, o.id);
  }
  assert.ok(T.nodes[T.startNodeId]);
});

test("starts at T0 S0 L1 and migrates cleanly", () => {
  const run = createRun(migrate(T));
  assert.deepEqual(run.track, { T: 0, S: 0, L: 1 });
});

test("round 3 DC follows the shape: met -3, both lanes missing +3", () => {
  const seq = migrate(T), node = seq.nodes.r3, opt = node.options[0];
  const run = createRun(seq);
  assert.equal(effectiveDc(seq, run, node, opt).total, 14 + 2);           // L1 short 1, T short 1 -> +2
  run.track = { T: 0, S: 0, L: 0 };
  assert.equal(effectiveDc(seq, run, node, opt).total, 14 + 3);
  run.track = { T: 1, S: 0, L: 2 };
  assert.equal(effectiveDc(seq, run, node, opt).total, 14 - 3);
});

test("a full run with winning rolls reaches full success", () => {
  const seq = migrate(T);
  let run = createRun(seq);
  const pick = [["r1", "r1-read"], ["r2", "r2-perform"], ["r3", "r3-report"]];
  for (const [nid, oid] of pick) {
    const node = seq.nodes[nid], opt = node.options.find((o) => o.id === oid);
    const res = resolveOption(seq, run, node, opt, party, () => 0.99);   // natural 20s
    ({ run } = applyResult(seq, run, node, opt, res));
  }
  assert.ok(run.finished);
  assert.equal(run.outcome.kind, "full");
});

test("a miss on every round fails and never crashes", () => {
  const seq = migrate(T);
  let run = createRun(seq);
  for (const nid of ["r1", "r2", "r3"]) {
    const node = seq.nodes[nid], opt = node.options[0];
    const res = resolveOption(seq, run, node, opt, party, () => 0.01);   // natural 1s
    ({ run } = applyResult(seq, run, node, opt, res));
  }
  assert.ok(run.finished);
  assert.ok(["failure", "crisis"].includes(run.outcome.kind));
});

test("0.9.1: opening scene and a 'what is happening' line on every round", () => {
  assert.ok(T.intro.text && T.intro.happening && T.intro.image);
  assert.ok(T.intro.speech.some((x) => /writ case/i.test(x.line)));
  for (const id of ["r1", "r2", "r3"]) {
    assert.ok(T.nodes[id].title, id);
    assert.ok(T.nodes[id].happening && T.nodes[id].happening.length < 220, id);
  }
  assert.ok(!Object.values(T.nodes).some((n) => /^Round \d/.test(n.description)), "round label lives in the heading, not the narration");
});

test("the opening scene gives no DM-only information", () => {
  const all = JSON.stringify(T.intro) + T.nodes.r1.happening + T.nodes.r2.happening + T.nodes.r3.happening;
  assert.ok(!/shape|Leverage|Trust|Status|hidden|DC \d/i.test(all));
});

test("0.9.3: every Trescott option says what happened on every result (player line is a full outcome)", async () => {
  const { TRESCOTT_CHALLENGE: T } = await import("../scripts/trescott-challenge.js");
  for (const n of Object.values(T.nodes)) for (const o of n.options) {
    for (const k of ["successLine", "failureLine", "critSuccessLine", "critFailureLine"]) {
      assert.ok(o[k] && o[k].split(/\s+/).length >= 12, `${o.id} ${k} should be a full outcome sentence`);
    }
    const lines = [o.successLine, o.failureLine, o.critSuccessLine, o.critFailureLine];
    assert.equal(new Set(lines).size, 4, `${o.id} four distinct outcomes`);
    assert.ok(!/shape|lane|leverage|trust|status/i.test(lines.join(" ")), `${o.id} no hidden-shape words`);
  }
});
