/** Pure data rules for editable challenges (races and team puzzles). No Foundry calls, so node can test them.
    A challenge is the same plain object the race engines already play; the Studio only edits it.
    normalizeChallenge() fills every field the engines read, so a half-filled form can never crash a run. */
import { SKILL_NAMES } from "./race-data.js";

export const CATEGORIES = [["skill", "Skill Challenge"], ["social", "Social Challenge"], ["caravan", "Caravan Challenge"]];
export const MODES = [["race", "Race (each player scores, first to the target wins)"], ["team", "Team puzzle (the whole party works together)"]];
export const PRIZES = [["", "No prize"], ["ribbon", "Pudding's Prize Ribbon (one-use Misty Step) to the winner"]];
/** Skills the Studio offers, in alphabetical order by display name. */
export const SKILL_ORDER = Object.keys(SKILL_NAMES).sort((a, b) => SKILL_NAMES[a].localeCompare(SKILL_NAMES[b]));

const str = (v, d = "") => (v == null ? d : String(v));
const int = (v, d, min = -Infinity, max = Infinity) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d;
};
const clean = (list) => (Array.isArray(list) ? list : []).map((s) => str(s).trim()).filter(Boolean);

/** Spoken lines are stored as [{ who, line }] and edited as one "Speaker: line" per row. */
export const speechList = (v) => (Array.isArray(v) ? v : [])
  .map((x) => ({ who: str(x?.who).trim(), line: str(x?.line).trim() })).filter((x) => x.line);
export const speechToText = (list) => speechList(list).map((x) => (x.who ? `${x.who}: ${x.line}` : x.line)).join("\n");
export function textToSpeech(text) {
  return str(text).split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
    const i = l.indexOf(": ");
    return i > 0 && i <= 40 ? { who: l.slice(0, i).trim(), line: l.slice(i + 2).trim() } : { who: "GM", line: l };
  }).filter((x) => x.line);
}
export const linesToText = (list) => clean(list).join("\n");
export const textToLines = (text) => clean(str(text).split("\n"));

export const slugify = (name) => str(name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "challenge";

function normSkills(skills, actions) {
  const picked = clean(skills).filter((s, i, a) => a.indexOf(s) === i && SKILL_NAMES[s]);
  const out = {};
  for (const s of picked) out[s] = str(actions?.[s]).trim();
  return { skills: picked, actions: out };
}

const scene = (v) => ({ image: str(v?.image).trim(), text: str(v?.text).trim(), speech: speechList(v?.speech) });
const introScene = (v) => ({ ...scene(v), happening: str(v?.happening).trim() });

function normRaceRound(r = {}) {
  return {
    title: str(r.title).trim(), image: str(r.image).trim(), happening: str(r.happening).trim(), ...normSkills(r.skills, r.actions),
    text: str(r.text).trim(), speech: speechList(r.speech),
    loses: str(r.loses).trim() || "something", lossLine: str(r.lossLine).trim()
  };
}

function normTeamRound(r = {}) {
  if (r.kind === "lock") return structuredClone(r);   // lock rounds carry role-encoded choices the Studio does not edit
  const spit = clean(r.spit);
  const need = int(r.need, 2, 1, 12);
  const out = {
    title: str(r.title).trim(), image: str(r.image).trim(), happening: str(r.happening).trim(), voice: str(r.voice).trim(), dc: int(r.dc, 13, 1, 40), need,
    small: r.small === null || r.small === undefined || r.small === "" ? null : int(r.small, need, 1, 12),
    ...normSkills(r.skills, r.actions),
    text: str(r.text).trim(), speech: speechList(r.speech),
    passText: str(r.passText).trim(), forcedText: str(r.forcedText).trim(),
    passSpeech: speechList(r.passSpeech), forcedSpeech: speechList(r.forcedSpeech),
    spit: spit.length ? spit : ["{name} is spat out."]
  };
  if (r.rescue) out.rescue = true;
  if (str(r.resultImage).trim()) out.resultImage = str(r.resultImage).trim();
  if (out.small === null) delete out.small;
  return out;
}

export function blankRound(mode = "race") {
  return mode === "team" ? normTeamRound({ title: "New round", skills: ["ath"], need: 2 }) : normRaceRound({ title: "New round", skills: ["ath"] });
}

/** Bring any saved or hand-written challenge up to the full shape the engines need. Extra keys are kept. */
export function normalizeChallenge(raw = {}, fallbackMode = "race") {
  const mode = raw.mode === "team" || (raw.mode == null && fallbackMode === "team") ? "team" : "race";
  const category = CATEGORIES.some(([k]) => k === raw.category) ? raw.category : "skill";
  const base = {
    ...structuredClone(raw),
    id: str(raw.id).trim() || slugify(raw.name),
    type: "race", mode, category, name: str(raw.name).trim() || "Untitled challenge",
    intro: introScene(raw.intro)
  };
  if (raw.builtinId) base.builtinId = str(raw.builtinId);
  const rounds = (Array.isArray(raw.rounds) ? raw.rounds : []);
  if (mode === "team") {
    const fin = raw.endings?.final ?? {};
    return {
      ...base, mode: "team", target: int(raw.target, Math.max(1, rounds.length), 1, 99),
      rounds: rounds.map(normTeamRound),
      endings: { ...(raw.endings ?? {}), final: { ...scene(fin), title: str(fin.title).trim() } }
    };
  }
  const taunts = clean(raw.taunts), worries = clean(raw.worries), pets = clean(raw.pets);
  const pl = raw.endings?.player ?? {}, rv = raw.endings?.rival ?? {};
  return {
    ...base, mode: "race",
    target: int(raw.target, 3, 1, 12), dc: int(raw.dc, 13, 1, 40), catchDc: int(raw.catchDc, 15, 1, 40),
    rival: str(raw.rival).trim(), quarry: str(raw.quarry).trim(),
    prize: raw.prize === "ribbon" ? "ribbon" : "",
    finalLoss: str(raw.finalLoss).trim(), earlyWinNote: str(raw.earlyWinNote).trim(),
    pets: pets.length ? pets : ["buttercup"],
    taunts: taunts.length ? taunts : ["Missed me, {pet}!"],
    worries: worries.length ? worries : ["Careful now."],
    powers: (Array.isArray(raw.powers) ? raw.powers : []).map((p) => ({ leader: int(p?.leader, 1, 1, 12), name: str(p?.name).trim(), text: str(p?.text).trim() })).filter((p) => p.name || p.text),
    rounds: rounds.map(normRaceRound),
    endings: { ...(raw.endings ?? {}), player: { ...scene(pl) }, rival: { ...scene(rv), title: str(rv.title).trim() || "The rival wins!" } }
  };
}

/** Problems that stop a save (errors) and things worth a second look (warnings). */
export function validateChallenge(c) {
  const errors = [], warnings = [];
  if (!str(c.name).trim() || c.name === "Untitled challenge") warnings.push("Give the challenge a name.");
  if (!c.rounds?.length) errors.push("Add at least one round.");
  c.rounds?.forEach((r, i) => {
    if (r.kind === "lock") return;
    const n = `Round ${i + 1}${r.title ? ` (${r.title})` : ""}`;
    if (!r.skills.length) errors.push(`${n}: choose at least one skill, or players have nothing to pick.`);
    if (!r.title) warnings.push(`${n}: no title.`);
    if (!r.text && !r.happening) warnings.push(`${n}: no text for the players.`);
    if (!r.happening) warnings.push(`${n}: no "what is happening" line, so players see the long text.`);
    if (!r.image) warnings.push(`${n}: no picture.`);
    for (const s of r.skills) if (!r.actions[s]) warnings.push(`${n}: no action text for ${SKILL_NAMES[s]}.`);
    if (c.mode === "team") {
      if (!r.passText) warnings.push(`${n}: no pass text.`);
      if (!r.forcedText) warnings.push(`${n}: no forced-through text.`);
    }
  });
  if (!c.intro.text) warnings.push("The introduction has no text.");
  if (c.mode === "race") {
    if (c.catchDc < c.dc) warnings.push("The final-push DC is lower than the normal DC.");
    if (c.target > c.rounds.length) warnings.push("The target is more than the number of rounds, so nobody can win before the last round.");
    if (!c.endings.player.text) warnings.push("The player-win ending has no text.");
    if (!c.endings.rival.text) warnings.push("The rival-win ending has no text.");
  } else if (!c.endings.final.text) warnings.push("The ending has no text.");
  return { errors, warnings };
}

/** Unique id for a new challenge among `taken`. */
export function freshId(name, taken = []) {
  const base = slugify(name);
  if (!taken.includes(base)) return base;
  let n = 2;
  while (taken.includes(`${base}-${n}`)) n += 1;
  return `${base}-${n}`;
}

/** A new challenge with one round, ready to edit. */
export function blankChallenge(mode = "race") {
  const team = mode === "team";
  return normalizeChallenge({
    name: team ? "New team puzzle" : "New race", mode, category: "skill", id: "",
    rounds: [blankRound(mode)], endings: team ? { final: { title: "The party gets through!" } } : {}
  }, mode);
}
