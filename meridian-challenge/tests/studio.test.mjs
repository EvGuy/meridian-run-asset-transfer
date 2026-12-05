import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { RACES } from "../scripts/race-data.js";
import { createRace, playRound, ending } from "../scripts/race-engine.js";
import { createTeam, playTeamRound } from "../scripts/team-engine.js";
import {
  normalizeChallenge, validateChallenge, blankChallenge, blankRound, speechToText, textToSpeech, linesToText, textToLines, freshId, slugify, SKILL_ORDER
} from "../scripts/challenge-data.js";
import { render, collect } from "../scripts/studio-form.js";
import { SKILL_NAMES } from "../scripts/race-data.js";

const BOGGLE = RACES["catch-the-boggle"], BERTRUDE = RACES["open-bertrude"];
const mk = (n) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, skills: Object.fromEntries(Object.keys(SKILL_NAMES).map((s) => [s, 3])) }));
const seeded = (seed) => () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };

/** Play a whole challenge with a seeded rng, always picking each round's first skill. */
function playAll(c, runners, seed = 7) {
  const rng = seeded(seed);
  const team = c.mode === "team";
  let run = (team ? createTeam : createRace)(c, runners);
  const log = [];
  for (let guard = 0; guard < 50 && !run.finished; guard++) {
    const rd = c.rounds[run.round];
    // A lock round needs exactly one picker: the first player picks, everyone else assists.
    const picks = Object.fromEntries(runners.map((r, i) => [r.id, rd.kind === "lock" ? (i === 0 ? rd.skills.find((x) => x.startsWith("pick:")) : rd.skills.find((x) => x.startsWith("assist:"))) : rd.skills[0]]));
    const out = (team ? playTeamRound : playRound)(c, run, runners, picks, {}, rng);
    run = out.run;
    log.push(JSON.stringify(out.result));
  }
  assert.ok(run.finished, "challenge ended");
  return { run, log };
}

test("normalizing a built-in changes nothing the engines read: same seeded run, same results", () => {
  for (const built of [BOGGLE, BERTRUDE]) {
    const n = normalizeChallenge(structuredClone(built));
    for (const seed of [1, 2, 3, 4, 5]) {
      for (const players of [2, 4]) assert.deepEqual(playAll(n, mk(players), seed).log, playAll(built, mk(players), seed).log, `${built.id} seed ${seed} players ${players}`);
    }
  }
});

test("normalize is idempotent and keeps built-in text exactly", () => {
  for (const built of [BOGGLE, BERTRUDE]) {
    const once = normalizeChallenge(structuredClone(built));
    assert.deepEqual(normalizeChallenge(structuredClone(once)), once);
    assert.equal(once.intro.text, built.intro.text);
    assert.deepEqual(once.rounds.map((r) => r.text), built.rounds.map((r) => r.text));
    assert.deepEqual(once.rounds.map((r) => r.skills), built.rounds.map((r) => r.skills));
  }
});

test("a brand-new race and team puzzle play to the end without errors, with any party size", () => {
  for (const mode of ["race", "team"]) {
    const c = normalizeChallenge({ ...blankChallenge(mode), rounds: [blankRound(mode), blankRound(mode), blankRound(mode)] });
    for (let seed = 1; seed <= 20; seed++) for (const players of [1, 2, 5]) {
      const { run } = playAll(c, mk(players), seed);
      if (mode === "race") assert.ok(ending(c, run, mk(players)).title, "has an ending title");
    }
  }
});

test("half-filled data cannot crash a run: empty taunts, pets, spit lines and loses get safe defaults", () => {
  const race = normalizeChallenge({ name: "Bare", rounds: [{ skills: ["ath"] }, { skills: ["per"] }], taunts: [], pets: [], worries: [] });
  assert.ok(race.taunts.length && race.pets.length && race.worries.length);
  assert.equal(race.rounds[0].loses, "something");
  const team = normalizeChallenge({ name: "Bare team", mode: "team", rounds: [{ skills: ["ath"], spit: [] }] });
  assert.ok(team.rounds[0].spit.length);
  playAll(race, mk(3)); playAll(team, mk(3));
});

test("unknown skills are dropped, actions only kept for chosen skills, numbers are clamped", () => {
  const c = normalizeChallenge({ name: "X", target: 99, dc: -4, rounds: [{ skills: ["ath", "ath", "zzz"], actions: { ath: " run ", per: "ignored" } }] });
  assert.deepEqual(c.rounds[0].skills, ["ath"]);
  assert.deepEqual(c.rounds[0].actions, { ath: "run" });
  assert.equal(c.target, 12); assert.equal(c.dc, 1);
});

test("validation: errors block, warnings only advise", () => {
  const none = validateChallenge(normalizeChallenge({ name: "Empty" }));
  assert.ok(none.errors.some((e) => /at least one round/.test(e)));
  const noSkill = validateChallenge(normalizeChallenge({ name: "N", rounds: [{ title: "A", skills: [] }] }));
  assert.ok(noSkill.errors.some((e) => /choose at least one skill/.test(e)));
  const ok = validateChallenge(normalizeChallenge(structuredClone(BOGGLE)));
  assert.deepEqual(ok.errors, []);
  assert.deepEqual(validateChallenge(normalizeChallenge(structuredClone(BERTRUDE))).errors, []);
});

test("speech and line text round trips", () => {
  const speech = [{ who: "Hedge wizard", line: "Game One: Catch the Boggle!" }, { who: "Pudding", line: "Hello." }];
  assert.deepEqual(textToSpeech(speechToText(speech)), speech);
  assert.deepEqual(textToSpeech("no speaker here"), [{ who: "GM", line: "no speaker here" }]);
  assert.deepEqual(textToSpeech("\n  \nA: b\n"), [{ who: "A", line: "b" }]);
  assert.deepEqual(textToLines(linesToText([" a ", "", "b"])), ["a", "b"]);
});

test("ids: slugs and unique ids", () => {
  assert.equal(slugify("Catch the Boggle!"), "catch-the-boggle");
  assert.equal(freshId("Catch the Boggle", ["catch-the-boggle"]), "catch-the-boggle-2");
  assert.equal(freshId("New", []), "new");
});

test("every skill the Studio offers has a display name", () => {
  assert.equal(SKILL_ORDER.length, Object.keys(SKILL_NAMES).length);
  assert.ok(SKILL_ORDER.includes("thf") && SKILL_ORDER.includes("sur"));
});

// ---- the form: render to HTML, parse it, read it back --------------------------------------------------------
function loadJsdom() {
  for (const dir of [process.env.JSDOM_DIR, "/home/claude/testdeps"].filter(Boolean)) {
    try { return createRequire(`${dir}/`)("jsdom"); } catch { /* try next */ }
  }
  return null;
}
const jsdom = loadJsdom();
const domTest = jsdom ? test : test.skip;
const dom = (html) => new jsdom.JSDOM(`<body><div id="root">${html}</div></body>`).window.document.getElementById("root").firstElementChild;

domTest("the form reads back exactly what it showed, for both built-ins", () => {
  for (const built of [BOGGLE, BERTRUDE]) {
    const n = normalizeChallenge(structuredClone(built));
    const root = dom(render(n, { docs: [{ id: "a", name: "A" }], docId: "a", builtIn: true }));
    const back = normalizeChallenge(collect(root, n));
    assert.deepEqual(back, n, built.id);
  }
});

domTest("editing fields in the form changes the collected data", () => {
  const n = normalizeChallenge(structuredClone(BOGGLE));
  const root = dom(render(n));
  const set = (sel, v) => { const el = root.querySelector(sel); el.value = v; };
  set('input[name="name"]', "Catch the Gnome");
  set('input[name="target"]', "4");
  set('select[name="category"]', "social");
  set('input[name="quarry"]', "Gnorbert");
  const r0 = root.querySelectorAll(".ms-round")[0];
  r0.querySelector('input[name="title"]').value = "Open Field";
  r0.querySelector('textarea[name="speech"]').value = "Gnorbert: Catch me if you can\nGM line without a speaker";
  r0.querySelector('input[data-skill="ath"]').checked = false;
  r0.querySelector('input[data-skill="sur"]').checked = true;
  r0.querySelector('[data-act-for="sur"]').value = "Track him through the grass.";
  const d = normalizeChallenge(collect(root, n));
  assert.equal(d.name, "Catch the Gnome");
  assert.equal(d.target, 4); assert.equal(d.category, "social"); assert.equal(d.quarry, "Gnorbert");
  assert.equal(d.rounds[0].title, "Open Field");
  assert.deepEqual(d.rounds[0].speech, [{ who: "Gnorbert", line: "Catch me if you can" }, { who: "GM", line: "GM line without a speaker" }]);
  assert.ok(!d.rounds[0].skills.includes("ath") && d.rounds[0].skills.includes("sur"));
  assert.equal(d.rounds[0].actions.sur, "Track him through the grass.");
  assert.ok(!("ath" in d.rounds[0].actions));
  assert.equal(d.rounds.length, BOGGLE.rounds.length);
  assert.deepEqual(validateChallenge(d).errors, []);
});

domTest("team form: round fields, rescue flag and blank small-party need survive", () => {
  const n = normalizeChallenge(structuredClone(BERTRUDE));
  const root = dom(render(n));
  const rounds = root.querySelectorAll(".ms-round");
  assert.equal(rounds.length, n.rounds.length);
  assert.equal(rounds[3].querySelector('[name="rescue"]').checked, true);
  assert.equal(rounds[3].querySelector('[name="small"]').value, "");
  rounds[0].querySelector('input[name="dc"]').value = "17";
  rounds[0].querySelector('textarea[name="spit"]').value = "Yuck, {name}\nBleh, {name}";
  const d = normalizeChallenge(collect(root, n));
  assert.equal(d.rounds[0].dc, 17);
  assert.deepEqual(d.rounds[0].spit, ["Yuck, {name}", "Bleh, {name}"]);
  assert.equal(d.rounds[3].rescue, true);
  assert.ok(!("small" in d.rounds[3]));
  assert.equal(d.rounds[0].small, 1);
});

domTest("text with quotes, angle brackets and ampersands survives the form unchanged", () => {
  const nasty = `He said "hi" <b>& left</b> 'quickly' &amp; slowly`;
  const n = normalizeChallenge({ name: nasty, intro: { text: nasty, image: 'a"b.webp' }, rounds: [{ title: nasty, text: nasty, skills: ["ath"], actions: { ath: nasty } }] });
  const back = normalizeChallenge(collect(dom(render(n)), n));
  assert.equal(back.name, nasty); assert.equal(back.intro.text, nasty); assert.equal(back.intro.image, 'a"b.webp');
  assert.equal(back.rounds[0].actions.ath, nasty);
});

test("team puzzles have no powers and activePower does not throw (FQ-71 Bertrude Start Round 1)", async () => {
  const { activePower } = await import("../scripts/race-engine.js");
  const { RACES } = await import("../scripts/race-data.js");
  const { normalizeChallenge, blankChallenge } = await import("../scripts/challenge-data.js");
  for (const c of [RACES["open-bertrude"], normalizeChallenge(structuredClone(RACES["open-bertrude"])), blankChallenge("team")]) {
    assert.equal(activePower(c, { score: { a: 0 } }), null);
  }
});
