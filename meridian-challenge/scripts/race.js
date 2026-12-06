/** GM-side race controller. Same rule as the vote challenge: only the starting GM holds the run. */
import { state } from "./state.js";
import { createRace, playRound, activePower, dcFor, ending } from "./race-engine.js";
import { createTeam, playTeamRound, needFor, latchTotal, lockReady, pickerCount, skillOf, roleOf } from "./team-engine.js";
import { SKILL_NAMES } from "./race-data.js";
import { broadcast, controllerActive } from "./controller.js";
import { coverTitle } from "./cover.js";
import { awardRibbons } from "./ribbon.js";

const freshUi = () => ({ phase: "pick", picks: {}, edges: {}, result: null });

export function newRaceCtl(race, party) {
  return { kind: "race", race, party, run: (race.mode === "team" ? createTeam : createRace)(race, party), ui: { ...freshUi(), phase: "intro" }, controllerId: game.user.id, runId: foundry.utils.randomID() };
}

const live = () => controllerActive() && state.ctl.kind === "race";

export function racePublicView() {
  const { race, run, party, ui } = state.ctl;
  const phase = ui.phase;
  const playedIdx = ui.result ? ui.result.played : run.round;
  const round = race.rounds[playedIdx];
  const end = ending(race, run, party);
  // A catch before the last round shows the player-wins picture at once, so the missing clothes make sense.
  const early = race.mode !== "team" && phase === "result" && run.winners.length > 0 && playedIdx < race.rounds.length - 1;
  const image = phase === "intro" ? race.intro.image : phase === "ending" ? end.image : early ? race.endings.player.image : phase === "result" && ui.result?.passed && round.resultImage ? round.resultImage : round.image;
  const isLock = round.kind === "lock";
  const team = race.mode === "team" ? { opened: run.opened, total: latchTotal(race), need: needFor(round, party.length), label: race.lock ? "Pins" : "Latches", lock: isLock, pickers: isLock ? pickerCount(ui.picks) : 0, groups: isLock ? round.groups : null } : null;
  const res = ui.result;
  return {
    closed: false, kind: "race", controllerId: state.ctl.controllerId, name: race.name, scene: image,
    runId: state.ctl.runId, cover: coverTitle(race.category), atStart: phase === "intro",
    race: {
      phase, target: race.target, rounds: race.rounds.length, roundNo: playedIdx + 1, team,
      title: round.title,
      happening: phase === "intro" ? race.intro.happening : round.happening,
      text: phase === "intro" ? race.intro.text : round.text,
      skills: round.skills,
      actions: round.actions,
      power: phase === "pick" ? activePower(race, run) : null,
      finished: run.finished,
      runners: party.map((p) => ({ id: p.id, name: p.name, userId: p.userId, userName: p.userName, score: run.score[p.id], picked: !!ui.picks[p.id], skill: ui.picks[p.id] ?? "" })),
      // Totals and DCs stay on the GM client.
      result: res ? {
        rolls: res.rolls.map((x) => ({ name: x.name, skill: x.skill, role: x.role ?? "", success: x.success })),
        loss: res.loss, verdict: team ? "" : end?.title ?? ""
      } : null,
      ending: phase === "ending" ? { title: end.title, text: end.text } : null
    }
  };
}

/** The lines the GM reads for the current screen. Never part of the public view. */
function gmSpeech() {
  const { race, run, party, ui } = state.ctl;
  if (ui.phase === "intro") return [...(race.intro.happening && race.intro.text ? [{ who: "Read aloud", line: race.intro.text }] : []), ...race.intro.speech];
  if (ui.phase === "ending") return ending(race, run, party).speech;
  if (ui.phase === "pick") { const r0 = race.rounds[run.round]; return [...(r0.happening && r0.text ? [{ who: "Read aloud", line: r0.text }] : []), ...r0.speech]; }
  const res = ui.result;
  if (race.mode === "team") return res.speech;
  const q = race.quarry || "The quarry";
  const lines = res.taunts.map((t) => ({ who: `${q} to ${t.name}`, line: t.text }));
  if (res.worry) lines.push({ who: `${q} to ${res.worry.name}`, line: res.worry.text });
  if (res.lossLine) lines.push({ who: q, line: res.lossLine.replace(/^"|"$/g, "") });
  if (race.earlyWinNote && run.winners.length && res.played < race.rounds.length - 1) lines.push({ who: "GM note", line: race.earlyWinNote });
  return lines;
}

/** DC shown beside a player on the GM panel: the pin DC for the picker, the helper DC otherwise. */
function dcOf(race, run, p, picks) {
  const round = race.rounds[run.round];
  if (round.kind !== "lock") return round.dc;
  const role = roleOf(picks[p.id]);
  if (role === "pick") return race.lock.pinDcs[Math.min(run.opened, race.lock.pinDcs.length - 1)];
  return role === "assist" ? race.lock.assistDc : race.lock.distractDc;
}

export function raceGmView() {
  const { race, run, party, ui } = state.ctl;
  const round = race.rounds[ui.result ? ui.result.played : run.round];
  return {
    edges: ui.edges,
    speech: gmSpeech(),
    dcs: Object.fromEntries(party.map((p) => [p.id, race.mode === "team" ? dcOf(race, run, p, ui.picks) : dcFor(race, run.score[p.id])])),
    mods: Object.fromEntries(party.map((p) => [p.id, Object.fromEntries(round.skills.map((s) => [s, p.skills[skillOf(s)] ?? 0]))])),
    ready: race.mode === "team" ? lockReady(race.rounds[run.round], party, ui.picks) : party.every((p) => ui.picks[p.id]),
    detail: ui.result?.rolls ?? null
  };
}

function setPick(actorId, skill) {
  const { race, run, ui } = state.ctl;
  if (ui.phase !== "pick") return false;
  if (!skill) delete ui.picks[actorId];
  else if (race.rounds[run.round].skills.includes(skill)) ui.picks[actorId] = skill;
  else return false;
  return true;
}

/** Runs on the controller; players reach it through socketlib. */
export async function pickSkill(userId, skill) {
  if (!live()) return;
  const member = state.ctl.party.find((p) => p.userId && p.userId === userId);
  if (member && setPick(member.id, skill)) await broadcast();
}
export async function gmPick(actorId, skill) { if (live() && setPick(actorId, skill)) await broadcast(); }
export async function setEdge(actorId, edge) { if (live()) { state.ctl.ui.edges[actorId] = edge; await broadcast(); } }

export async function begin() {
  if (!live() || state.ctl.ui.phase !== "intro") return;
  state.ctl.ui = freshUi();
  await broadcast();
}

let rolling = false;
export async function roll() {
  if (!live() || rolling) return;
  const { race, run, party, ui } = state.ctl;
  if (ui.phase !== "pick" || (race.mode === "team" ? !lockReady(race.rounds[run.round], party, ui.picks) : !party.every((p) => ui.picks[p.id]))) return;
  rolling = true;
  try {
    const rng = () => (CONFIG.Dice?.randomUniform ? CONFIG.Dice.randomUniform() : Math.random());
    const out = (race.mode === "team" ? playTeamRound : playRound)(race, run, party, ui.picks, ui.edges, rng);
    state.ctl.run = out.run;
    state.ctl.ui = { ...freshUi(), phase: "result", result: out.result };
    await chatCards(race, party, out);
    if (race.prize === "ribbon" && out.run.finished && out.run.winners.length) await awardRibbons(out.run, party, state.ctl);
    await broadcast();
  } finally { rolling = false; }
}

export async function next() {
  if (!live() || state.ctl.ui.phase !== "result" || state.ctl.run.finished) return;
  state.ctl.ui = freshUi();
  await broadcast();
}

export async function showEnding() {
  if (!live() || state.ctl.ui.phase !== "result" || !state.ctl.run.finished) return;
  state.ctl.ui.phase = "ending";
  await broadcast();
}

async function chatCards(race, party, { run, result }) {
  const esc = foundry.utils.escapeHTML;
  const speaker = { alias: race.name };
  const end = ending(race, run, party);
  const pub = `<div class="mc-chat"><h3>${esc(race.rounds[result.played].title)}</h3>
    <ul>${result.rolls.map((x) => `<li>${esc(x.name)} (${esc(SKILL_NAMES[skillOf(x.skill)])}${x.role ? `, ${x.role === "pick" ? "picking" : x.role}` : ""}): <b>${x.success ? "Success" : "Miss"}</b></li>`).join("")}</ul>
    <p>${esc(result.loss)}</p>${end && race.mode !== "team" ? `<p><b>${esc(end.title)}</b></p>` : ""}</div>`;
  const gm = `<div class="mc-chat"><h3>GM notes: ${race.rounds[result.played].rescue ? "rescue round" : `round ${result.played + 1}`}</h3><table>${result.rolls.map((x) => `<tr><td>${esc(x.name)}</td><td>${x.nat}${x.mod >= 0 ? "+" : ""}${x.mod} = <b>${x.total}</b></td><td>DC ${x.dc}</td></tr>`).join("")}</table></div>`;
  await ChatMessage.create({ content: pub, speaker });
  await ChatMessage.create({ content: gm, speaker, whisper: ChatMessage.getWhisperRecipients("GM").map((u) => u.id) });
}
