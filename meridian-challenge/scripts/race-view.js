/** Pure HTML for the race window. `v` is the public view; `g` is the GM-only view. */
const SIGN = (n) => (n >= 0 ? `+${n}` : `${n}`);
/** Lock-round choices are "role:skill"; plain skills pass through. */
const sk = (id) => (String(id).includes(":") ? String(id).split(":")[1] : id);
const ROLE = { pick: "Pick", assist: "Assist", distract: "Distract" };

export function raceBodyHtml(v, { me, isCtl, esc, names }) {
  const r = v.race;
  const parts = [];
  const skillHtml = (s) => `<span class="mc-skill-name">${esc(names[sk(s)])}</span><span class="mc-skill-action">${esc(r.actions?.[s] ?? "")}</span>`;
  const board = r.runners.map((p) => {
    const pips = Array.from({ length: r.target }, (_, i) => `<span class="mc-pip ${i < p.score ? "on" : ""}"></span>`).join("");
    const state = r.result || r.finished ? "" : p.picked ? "ready" : "";
    return `<span class="mc-runner ${state}"><span class="mc-runner-name">${esc(p.name)}</span><span class="mc-pips">${pips}</span></span>`;
  }).join("");
  const heading = r.phase === "intro" ? v.name : r.team ? esc(r.title) : `Round ${r.roundNo} of ${r.rounds}: ${esc(r.title)}`;
  parts.push(`<div class="mc-race-head">${heading}</div>`);
  if (r.phase !== "intro") parts.push(`<div class="mc-board">${r.team ? teamBoard(r, esc) : board}</div>`);

  if (r.phase === "intro") {
    parts.push(r.happening ? `<div class="mc-happening">${esc(r.happening)}</div>` : `<div class="mc-desc">${esc(r.text)}</div>`);
    if (isCtl) parts.push(`<div class="mc-actions"><button data-act="race-begin">Start Round 1</button></div>`);
  } else if (r.phase === "pick") {
    parts.push(r.happening ? `<div class="mc-happening">${esc(r.happening)}</div>` : `<div class="mc-desc">${esc(r.text)}</div>`);
    if (r.team?.lock) parts.push(`<div class="mc-power">One of you picks the lock. Everyone else assists or distracts. <b>${r.team.pickers}</b> of 1 picker chosen.</div>`);
    else if (r.team) parts.push(`<div class="mc-power">The party needs <b>${r.team.need}</b> ${r.team.need === 1 ? "success" : "successes"} to get through this.</div>`);
    if (r.power) parts.push(`<div class="mc-power"><b>${esc(r.power.name)}.</b> ${esc(r.power.text)}</div>`);
    const mine = r.runners.find((p) => p.id === me);
    if (mine) {
      const btn = (s) => `<button type="button" class="mc-skill ${mine.skill === s ? "mine" : ""}" data-act="race-pick" data-id="${s}">${skillHtml(s)}</button>`;
      const buttons = r.team?.groups ? r.team.groups.map((g) => `<p class="mc-group">${esc(g.label)}</p>${g.skills.map(btn).join("")}`).join("") : r.skills.map(btn).join("");
      parts.push(`<div class="mc-skills">${buttons}</div><div class="mc-wait">${mine.picked ? "Locked in. You can change it until the GM rolls." : "Pick your skill."}</div>`);
    } else {
      parts.push(`<div class="mc-skills-list">${r.skills.map((s) => `<div class="mc-skill-row">${skillHtml(s)}</div>`).join("")}</div>`);
      if (!isCtl) parts.push(`<div class="mc-wait">You are not in this race.</div>`);
    }
  } else {
    const res = r.result;
    const rows = res.rolls.map((x) => `<div class="mc-roll-line ${x.success ? "ok" : "bad"}"><span>${esc(x.name)} <em>${x.role ? `${esc(ROLE[x.role])} · ` : ""}${esc(names[sk(x.skill)])}</em></span><b>${x.success ? "Success" : "Miss"}</b></div>`).join("");
    if (res.verdict) parts.push(`<div class="mc-ending-title mc-ending">${esc(res.verdict)}</div>`);
    parts.push(`<div class="mc-roll-list">${rows}</div>`);
    parts.push(`<div class="mc-loss">${esc(res.loss)}</div>`);
    
    if (isCtl) {
      const next = !r.finished ? `<button data-act="race-next">Next round</button>`
        : r.phase === "result" ? `<button data-act="race-end">Show the ending</button>` : "";
      parts.push(`<div class="mc-actions">${next}${r.finished ? `<button data-act="restart">Run again</button><button data-act="close">Close for everyone</button>` : ""}</div>`);
    } else if (!r.finished) parts.push(`<div class="mc-wait">Waiting for the GM to continue…</div>`);
  }
  return parts.join("");
}

/** Team puzzles show the party's latches, then everyone's name. */
function teamBoard(r, esc) {
  const pips = Array.from({ length: r.team.total }, (_, i) => `<span class="mc-pip ${i < r.team.opened ? "on" : ""}"></span>`).join("");
  const names = r.runners.map((p) => `<span class="mc-runner ${!r.result && !r.finished && p.picked ? "ready" : ""}"><span class="mc-runner-name">${esc(p.name)}</span></span>`).join("");
  return `<span class="mc-runner"><span class="mc-runner-name">${esc(r.team.label ?? "Latches")}</span><span class="mc-pips">${pips}</span></span>${names}`;
}

/** The ending gets its own screen so its picture and text have room. */
export function raceEndingHtml(v, { isCtl, esc }) {
  const e = v.race.ending;
  return `<div class="mc-race-head">${esc(e.title)}</div><div class="mc-desc">${esc(e.text)}</div>
    ${isCtl ? `<div class="mc-actions"><button data-act="restart">Run again</button><button data-act="close">Close for everyone</button></div>` : ""}`;
}

export function raceGmHtml(v, g, { esc, names }) {
  const r = v.race;
  const parts = [];
  if (g.speech?.length) {
    const lines = g.speech.map((x) => `<div class="mc-say"><span>${esc(x.who)}</span>${x.who === "Read aloud" ? esc(x.line) : `"${esc(x.line)}"`}</div>`).join("");
    parts.push(`<div class="mc-gm-box mc-readaloud"><b>Read aloud</b>${lines}</div>`);
  }
  if (r.phase === "pick") {
    const rows = r.runners.map((p) => {
      const who = p.userId ? `${esc(p.name)} <span class="mc-hint">(${esc(p.userName)}) DC ${g.dcs[p.id]}</span>` : `${esc(p.name)} <span class="mc-hint">(GM picks) DC ${g.dcs[p.id]}</span>`;
      const skills = r.skills.map((s) => `<option value="${s}" ${p.skill === s ? "selected" : ""}>${String(s).includes(":") ? `${esc(ROLE[String(s).split(":")[0]])}: ` : ""}${esc(names[sk(s)])} ${SIGN(g.mods[p.id][s])}</option>`).join("");
      const edge = [["", "Normal"], ["adv", "Advantage"], ["dis", "Disadvantage"]].map(([k, l]) => `<option value="${k}" ${(g.edges[p.id] ?? "") === k ? "selected" : ""}>${l}</option>`).join("");
      return `<div class="mc-simrow"><span>${who}</span><select data-act="race-gmpick" data-actor="${p.id}"><option value="">No pick yet</option>${skills}</select><select data-act="race-edge" data-actor="${p.id}">${edge}</select></div>`;
    }).join("");
    parts.push(`<div class="mc-gm-box"><b>Picks</b>${rows}<button data-act="race-roll" ${g.ready ? "" : "disabled"}>${g.ready ? "Roll for everyone" : r.team?.lock ? "Waiting for picks and exactly one picker" : "Waiting for picks"}</button></div>`);
  }
  if (g.detail) {
    const rows = g.detail.map((x) => `<tr><td>${esc(x.name)}</td><td>${x.nat}${SIGN(x.mod)} = <b>${x.total}</b></td><td>DC ${x.dc}</td></tr>`).join("");
    parts.push(`<div class="mc-gm-box"><b>Rolls</b><table class="mc-rolls">${rows}</table></div>`);
  }
  return `<div class="mc-gm"><div class="mc-gm-title">GM panel</div>${parts.join("")}</div>`;
}
