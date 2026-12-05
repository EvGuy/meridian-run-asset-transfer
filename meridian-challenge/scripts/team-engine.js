/** Pure team-puzzle rules (Open Bertrude): no Foundry calls, so node can test them.
    A team puzzle uses the race window, but the whole party works together: each round has one DC
    and the party needs a number of successes to pass. A miss is a gag, never a loss. */
export function createTeam(race, runners) {
  return {
    round: 0,                                   // index of the round about to be played
    score: Object.fromEntries(runners.map((r) => [r.id, 0])), // times each player was swallowed
    opened: 0,                                  // latch rounds the party has passed
    spitAt: 0,
    finished: false,
    winners: []                                 // unused here; kept so the race window can read it
  };
}

/** Successes needed this round. Small parties (3 or fewer players) need `small`; never more than the party has. */
export const needFor = (round, count) => Math.max(1, Math.min(count, count <= 3 && round.small != null ? round.small : round.need));

export const latchTotal = (race) => race.lock?.pins ?? race.rounds.filter((r) => !r.rescue).length;

/** Lock rounds offer choices encoded as "role:skill" (pick:thf, assist:inv, distract:per). */
export const roleOf = (id) => (String(id).includes(":") ? String(id).split(":")[0] : "");
export const skillOf = (id) => (String(id).includes(":") ? String(id).split(":")[1] : id);
export const ROLE_LABEL = { pick: "Picks the lock", assist: "Assists", distract: "Distracts" };
export const pickerCount = (picks) => Object.values(picks).filter((v) => roleOf(v) === "pick").length;
/** A lock round can be rolled once everyone has chosen and exactly one player is picking. */
export const lockReady = (round, runners, picks) => runners.every((r) => picks[r.id]) && (round.kind !== "lock" || pickerCount(picks) === 1);

const die = (rng) => 1 + Math.floor(rng() * 20);
const list = (names) => (names.length < 3 ? names.join(" and ") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

export function playTeamRound(race, runIn, runners, picks, edges = {}, rng = Math.random) {
  if (runIn.finished) throw new Error("The challenge is over.");
  if (race.rounds[runIn.round].kind === "lock") return playLockRound(race, runIn, runners, picks, edges, rng);
  const run = structuredClone(runIn);
  const round = race.rounds[run.round];
  for (const r of runners) {
    if (!round.skills.includes(picks[r.id])) throw new Error(`${r.name} has no skill picked for this round.`);
  }
  const rolls = runners.map((r) => {
    const skill = picks[r.id];
    const edge = edges[r.id] ?? "";
    const a = die(rng);
    const b = edge ? die(rng) : null;
    const nat = edge === "adv" ? Math.max(a, b) : edge === "dis" ? Math.min(a, b) : a;
    const mod = r.skills?.[skill] ?? 0;
    return { id: r.id, name: r.name, skill, edge, nat, mod, total: nat + mod, dc: round.dc, success: nat + mod >= round.dc };
  });

  const hits = rolls.filter((x) => x.success);
  const misses = rolls.filter((x) => !x.success);
  const need = needFor(round, runners.length);
  const passed = hits.length >= need;

  for (const x of misses) run.score[x.id] += 1;
  if (passed && !round.rescue) run.opened += 1;

  const spit = [];
  for (const x of misses) {
    const line = round.spit[run.spitAt % round.spit.length];
    run.spitAt += 1;
    spit.push({ who: round.voice, line: line.replaceAll("{name}", x.name) });
  }

  const top = hits.length ? Math.max(...hits.map((x) => x.total)) : null;
  const credit = hits.filter((x) => x.total === top).map((x) => x.name);
  const parts = [passed ? round.passText : round.forcedText];
  if (misses.length) parts.push(`${list(misses.map((x) => x.name))} ${misses.length > 1 ? "come" : "comes"} away slimed.`);
  if (passed && credit.length) parts.push(`${list(credit)} gets the credit.`);

  const played = run.round;
  run.finished = played === race.rounds.length - 1;
  if (!run.finished) run.round += 1;

  const speech = [...(passed ? round.passSpeech : round.forcedSpeech), ...spit];
  return { run, result: { played, power: null, rolls, need, successes: hits.length, passed, taunts: [], worry: null, loss: parts.join(" "), lossLine: "", speech } };
}

export function teamEnding(race, run) {
  if (!run.finished) return null;
  return { ...race.endings.final, won: true };
}


/** One round of the lock: one picker, everyone else assists (+1d4) or distracts (advantage). A miss never
    undoes a pin and nobody is swallowed. After the last lock round the wizard forces it open. */
function playLockRound(race, runIn, runners, picks, edges, rng) {
  const run = structuredClone(runIn);
  const lock = race.lock;
  const round = race.rounds[run.round];
  for (const r of runners) {
    if (!round.skills.includes(picks[r.id])) throw new Error(`${r.name} has no choice picked for this round.`);
  }
  if (pickerCount(Object.fromEntries(runners.map((r) => [r.id, picks[r.id]]))) !== 1) throw new Error("Exactly one player must pick the lock.");
  const voice = lock.voices[round.voiceIndex];

  const roll = (r, dc, extra = 0) => {
    const id = picks[r.id], skill = skillOf(id), edge = edges[r.id] ?? "";
    const a = die(rng), b = edge ? die(rng) : null;
    const nat = edge === "adv" ? Math.max(a, b) : edge === "dis" ? Math.min(a, b) : a;
    const mod = r.skills?.[skill] ?? 0;
    return { id: r.id, name: r.name, skill: id, role: roleOf(id), edge, nat, mod, extra, total: nat + mod + extra, dc, success: nat + mod + extra >= dc };
  };
  const helpers = runners.filter((r) => roleOf(picks[r.id]) !== "pick").map((r) => roll(r, roleOf(picks[r.id]) === "assist" ? lock.assistDc : lock.distractDc));
  const assisted = helpers.some((x) => x.role === "assist" && x.success);
  const distracted = helpers.some((x) => x.role === "distract" && x.success);

  const picker = runners.find((r) => roleOf(picks[r.id]) === "pick");
  const pinDc = lock.pinDcs[Math.min(run.opened, lock.pinDcs.length - 1)];
  const id = picks[picker.id], skill = skillOf(id), mod = picker.skills?.[skill] ?? 0;
  const edge = edges[picker.id] === "dis" ? (distracted ? "" : "dis") : edges[picker.id] === "adv" || distracted ? "adv" : "";
  const a = die(rng), b = edge ? die(rng) : null;
  const nat = edge === "adv" ? Math.max(a, b) : edge === "dis" ? Math.min(a, b) : a;
  const bonus = assisted ? 1 + Math.floor(rng() * 4) : 0;
  const total = nat + mod + bonus;
  const pickRoll = { id: picker.id, name: picker.name, skill: id, role: "pick", edge, nat, mod, extra: bonus, total, dc: pinDc, success: total >= pinDc };
  const rolls = [pickRoll, ...helpers];

  if (pickRoll.success) run.opened += 1;
  const open = run.opened >= lock.pins;
  const lastLock = run.round >= race.rounds.findIndex((r) => r.rescue) - 1;
  const forced = !open && lastLock;

  const parts = [`${picker.name} works at the lock.`];
  const names = (role, ok) => helpers.filter((x) => x.role === role && x.success === ok).map((x) => x.name);
  if (names("assist", true).length) parts.push(`${list(names("assist", true))} steadies the lock, and the pick goes in easier.`);
  if (names("distract", true).length) parts.push(`${list(names("distract", true))} keeps ${voice.name} busy, and the picker has a clear run at it.`);
  if (names("distract", false).length && !distracted) parts.push(`${voice.name} is watching the picker's hands the whole time.`);
  parts.push(pickRoll.success ? voice.pinText : voice.missText);
  let speech = pickRoll.success ? [...voice.pinSpeech] : voice.missSpeech.map((x) => ({ who: x.who, line: x.line.replaceAll("{name}", picker.name) }));
  if (open) { parts.push(lock.openText); speech = [...speech, ...lock.openSpeech]; }
  else if (forced) { parts.push(lock.forcedText); speech = [...speech, ...lock.forcedSpeech]; }
  else parts.push(`${run.opened} of ${lock.pins} pins are set.`);

  const played = run.round;
  if (open || forced) run.round = race.rounds.findIndex((r) => r.rescue);
  else run.round += 1;
  const hits = rolls.filter((x) => x.success);
  return { run, result: { played, power: null, rolls, need: 1, successes: hits.length, passed: pickRoll.success, taunts: [], worry: null, loss: parts.join(" "), lossLine: "", speech, lock: { pins: run.opened, open, forced, assisted, distracted } } };
}