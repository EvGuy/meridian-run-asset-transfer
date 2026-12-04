/** Pure race rules: no Foundry calls, so node can test them. Team puzzles live in team-engine.js. */
import { teamEnding } from "./team-engine.js";

export function createRace(race, runners) {
  return {
    round: 0,                                   // index of the round about to be played
    score: Object.fromEntries(runners.map((r) => [r.id, 0])),
    pets: {},                                   // runner id -> pet name, given on their first miss
    tauntAt: 0,
    finished: false,
    winners: [],                                // runner ids; empty with finished=true means the rival won
  };
}

export const leaderScore = (run) => Math.max(0, ...Object.values(run.score));
export const dcFor = (race, score) => (score >= race.target - 1 ? race.catchDc : race.dc);
/** Powers come from the score at the START of a round, so they begin the round after it is reached. */
export const activePower = (race, run) => (race.powers ?? []).find((p) => p.leader === leaderScore(run)) ?? null;
const die = (rng) => 1 + Math.floor(rng() * 20);

export function playRound(race, runIn, runners, picks, edges = {}, rng = Math.random) {
  if (runIn.finished) throw new Error("The race is over.");
  const run = structuredClone(runIn);
  const round = race.rounds[run.round];
  for (const r of runners) {
    if (!round.skills.includes(picks[r.id])) throw new Error(`${r.name} has no skill picked for this round.`);
  }
  const power = activePower(race, run);
  const rolls = runners.map((r) => {
    const skill = picks[r.id];
    const edge = edges[r.id] ?? "";
    const a = die(rng);
    const b = edge ? die(rng) : null;
    const nat = edge === "adv" ? Math.max(a, b) : edge === "dis" ? Math.min(a, b) : a;
    const mod = r.skills?.[skill] ?? 0;
    const dc = dcFor(race, run.score[r.id]);
    return { id: r.id, name: r.name, skill, edge, nat, mod, total: nat + mod, dc, success: nat + mod >= dc };
  });

  const hits = rolls.filter((x) => x.success);
  for (const x of hits) run.score[x.id] += 1;

  const catchers = hits.filter((x) => run.score[x.id] >= race.target);
  const best = Math.max(0, ...catchers.map((x) => x.total));
  run.winners = catchers.filter((x) => x.total === best).map((x) => x.id);

  const taunts = [];
  for (const x of rolls.filter((y) => !y.success)) {
    if (!run.pets[x.id]) {
      const used = new Set(Object.values(run.pets));
      run.pets[x.id] = race.pets.find((p) => !used.has(p)) ?? race.pets[Object.keys(run.pets).length % race.pets.length];
    }
    const line = race.taunts[run.tauntAt % race.taunts.length];
    run.tauntAt += 1;
    taunts.push({ id: x.id, name: x.name, text: line.replaceAll("{pet}", run.pets[x.id]) });
  }
  // A player who has just reached "one away" gets a worried line.
  const oneAway = run.winners.length ? [] : hits.filter((x) => run.score[x.id] === race.target - 1);
  const worry = oneAway.length
    ? { name: oneAway[0].name, text: race.worries[run.round % race.worries.length] }
    : null;

  const last = run.round === race.rounds.length - 1;
  run.finished = run.winners.length > 0 || last;
  const top = hits.length ? Math.max(...hits.map((x) => x.total)) : null;
  const credit = hits.filter((x) => x.total === top).map((x) => x.name);
  let loss;
  if (run.winners.length) loss = race.finalLoss;
  else if (credit.length) loss = `${credit.join(" and ")} ${credit.length > 1 ? "come" : "comes"} away with ${round.loses}!`;
  else loss = `He snags ${round.loses} on something and leaves it behind.`;

  const played = run.round;
  if (!run.finished) run.round += 1;
  return { run, result: { played, power, rolls, taunts, worry, loss, lossLine: run.winners.length ? "" : round.lossLine ?? "" } };
}

export function ending(race, run, runners) {
  if (!run.finished) return null;
  if (race.mode === "team") return teamEnding(race, run);
  if (!run.winners.length) return { ...race.endings.rival, won: false };
  const names = runners.filter((r) => run.winners.includes(r.id)).map((r) => r.name);
  const head = names.length > 1 ? `${names.join(" and ")} catch him together!` : `${names[0]} catches him!`;
  return { ...race.endings.player, title: head, won: true };
}
