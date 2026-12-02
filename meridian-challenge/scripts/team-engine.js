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

export const latchTotal = (race) => race.rounds.filter((r) => !r.rescue).length;

const die = (rng) => 1 + Math.floor(rng() * 20);
const list = (names) => (names.length < 3 ? names.join(" and ") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

export function playTeamRound(race, runIn, runners, picks, edges = {}, rng = Math.random) {
  if (runIn.finished) throw new Error("The challenge is over.");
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
  if (misses.length) parts.push(`${list(misses.map((x) => x.name))} ${misses.length > 1 ? "are" : "is"} swallowed to the waist and spat out slimed.`);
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
