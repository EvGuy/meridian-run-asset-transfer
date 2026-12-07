import test from "node:test";
import assert from "node:assert/strict";
import { RACES } from "../scripts/race-data.js";
import { normalizeChallenge } from "../scripts/challenge-data.js";
import { addHappening } from "../scripts/library.js";

test("every built-in race and team round has a short 'what is happening' line, and so does each intro", () => {
  for (const c of Object.values(RACES)) {
    assert.ok(c.intro.happening, c.id);
    for (const r of c.rounds) assert.ok(r.happening && r.happening.length < 200, `${c.id} ${r.title}`);
  }
});

test("normalizeChallenge keeps happening on the intro and every round, lock rounds included", () => {
  for (const c of Object.values(RACES)) {
    const n = normalizeChallenge(structuredClone(c));
    assert.equal(n.intro.happening, c.intro.happening);
    n.rounds.forEach((r, i) => assert.equal(r.happening, c.rounds[i].happening));
  }
});

test("addHappening fills a stored copy by round title and never touches edited text", () => {
  const built = RACES["catch-the-boggle"];
  const stored = normalizeChallenge(structuredClone(built));
  stored.intro.happening = ""; stored.intro.text = "Evan's own words.";
  stored.rounds.forEach((r) => { r.happening = ""; });
  stored.rounds[0].text = "Evan's round one.";
  const out = addHappening(stored, built);
  assert.equal(out.intro.text, "Evan's own words.");
  assert.equal(out.rounds[0].text, "Evan's round one.");
  assert.equal(out.intro.happening, built.intro.happening);
  assert.equal(out.rounds[3].happening, built.rounds[3].happening);
  assert.equal(addHappening(out, built), null, "second pass changes nothing");
});

import { readFileSync } from "node:fs";
test("module.json is valid JSON and reads 0.9.3", () => {
  const m = JSON.parse(readFileSync(new URL("../module.json", import.meta.url), "utf8"));
  assert.equal(m.id, "meridian-challenge");
  assert.equal(m.version, "0.9.3");
});

test("withHappening fills a stored copy at read time and leaves a complete one alone", async () => {
  const { withHappening } = await import("../scripts/library.js");
  const stored = normalizeChallenge(structuredClone(RACES["open-bertrude"]));
  stored.intro.happening = ""; stored.rounds.forEach((r) => { r.happening = ""; });
  const out = withHappening(stored);
  assert.ok(out.intro.happening);
  assert.ok(out.rounds.every((r) => r.happening), "every round, lock rounds included");
  assert.equal(withHappening(out), out);
});
