/** The Challenge Studio form. render() builds the HTML string; collect() reads it back into a challenge object.
    Both use only plain DOM calls, so node + jsdom can test the round trip. No Foundry calls here. */
import { SKILL_NAMES } from "./race-data.js";
import { CATEGORIES, PRIZES, SKILL_ORDER, speechToText, textToSpeech, linesToText, textToLines } from "./challenge-data.js";

const escDefault = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function render(d, { docs = [], docId = null, notes = null, open = new Set(), builtIn = false, esc = escDefault } = {}) {
  const team = d.mode === "team";
  const field = (label, inner, hint = "") => `<label class="ms-f"><span class="ms-l">${label}</span>${inner}${hint ? `<small class="ms-hint">${hint}</small>` : ""}</label>`;
  const text = (name, v, extra = "") => `<input type="text" name="${name}" value="${esc(v)}" ${extra}>`;
  const num = (name, v, min, max) => `<input type="number" name="${name}" value="${esc(v)}" min="${min}" max="${max}" step="1">`;
  const area = (name, v, rows = 3, ph = "") => `<textarea name="${name}" rows="${rows}" placeholder="${esc(ph)}">${esc(v)}</textarea>`;
  const select = (name, pairs, cur) => `<select name="${name}">${pairs.map(([k, l]) => `<option value="${esc(k)}" ${k === cur ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>`;
  const picture = (name, v) => `<div class="ms-pic"><img src="${esc(v)}" alt=""><input type="text" name="${name}" value="${esc(v)}" placeholder="picture file"><button type="button" data-action="browse">Browse</button><button type="button" data-action="clearPic">Clear</button></div>`;
  const speech = (name, list, ph = "Speaker: what they say (one line each)") => area(name, speechToText(list), 3, ph);
  const section = (key, title, body, hint = "") => `<details class="ms-sec" data-key="${key}" ${open.has(key) ? "open" : ""}><summary>${title}</summary><div class="ms-body">${hint ? `<p class="ms-hint">${hint}</p>` : ""}${body}</div></details>`;

  const pick = `<div class="ms-top"><label class="ms-l" for="ms-pick">Challenge</label>
    <select id="ms-pick" name="pick"><option value="">New (unsaved)</option>${docs.map((x) => `<option value="${esc(x.id)}" ${x.id === docId ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select>
    <button type="button" data-action="newRace">New race</button><button type="button" data-action="newTeam">New team puzzle</button></div>`;

  const checks = notes ? `<div class="ms-checks ${notes.errors.length ? "bad" : ""}">${notes.errors.length ? `<b>Not saved:</b><ul>${notes.errors.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "<b>Saved.</b>"}${notes.warnings.length ? `<p>Worth a look:</p><ul>${notes.warnings.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}</div>` : "";

  const basics = section("basics", "Basics", `
    ${field("Name", text("name", d.name))}
    ${field("Cover page", select("category", CATEGORIES, d.category), "The title shown on the five-second cover page.")}
    ${field("Kind", `<input type="text" value="${team ? "Team puzzle" : "Race"}" disabled>`, team ? "The whole party works together: each round has one DC and needs a number of successes." : "Each player scores; the first to the target wins.")}
    ${field("Id", `<input type="text" name="id" value="${esc(d.id)}" disabled>`, "Used by api.startRace. Set when first saved.")}`);

  const rules = team ? "" : section("rules", "Race rules", `
    <div class="ms-grid">
      ${field("Successes to win", num("target", d.target, 1, 12))}
      ${field("DC", num("dc", d.dc, 1, 40))}
      ${field("Final-push DC", num("catchDc", d.catchDc, 1, 40), "DC for a runner one success from winning.")}
    </div>
    ${field("Rival", text("rival", d.rival), "Who wins if no player does. The rival ending below uses it.")}
    ${field("Quarry", text("quarry", d.quarry), "Who is chased. Names the speaker on the GM read-aloud lines.")}
    ${field("Prize", select("prize", PRIZES, d.prize))}
    ${field("Line when the catch is made", text("finalLoss", d.finalLoss))}
    ${field("GM note for an early win", area("earlyWinNote", d.earlyWinNote, 2), "Shown on the GM panel when someone wins before the last round.")}`);

  const intro = section("intro", "Introduction", `
    ${field("Picture", picture("image", d.intro.image))}
    ${field("What is happening (one short line)", area("happening", d.intro.happening, 2), "What the game is and why the party is in it. When filled in, players see only this line; the longer text below goes to the GM read-aloud.")}
    ${field("Text everyone sees", area("text", d.intro.text, 5))}
    ${field("GM read-aloud", speech("speech", d.intro.speech), "Only the GM sees these.")}`);

  const skillRow = (r, s, on, idx = 0, last = 0) => `<div class="ms-skill ${on ? "on" : ""}"><div class="ms-skill-head"><label><input type="checkbox" data-skill="${s}" ${on ? "checked" : ""}> ${esc(SKILL_NAMES[s])}</label>${on ? `<span class="ms-mv"><button type="button" data-action="skillUp" data-skill="${s}" title="Show earlier" ${idx === 0 ? "disabled" : ""}>Up</button><button type="button" data-action="skillDown" data-skill="${s}" title="Show later" ${idx === last ? "disabled" : ""}>Down</button></span>` : ""}</div><textarea class="ms-act" rows="2" data-act-for="${s}" placeholder="What the player does with ${esc(SKILL_NAMES[s])}">${esc(r.actions?.[s] ?? "")}</textarea></div>`;
  const skillGrid = (r) => {
    const chosen = r.skills.filter((s) => SKILL_NAMES[s]);
    const rest = SKILL_ORDER.filter((s) => !chosen.includes(s));
    return `<div class="ms-skills ms-chosen">${chosen.map((s, i) => skillRow(r, s, true, i, chosen.length - 1)).join("") || `<p class="ms-hint">No skills yet. Tick some below.</p>`}</div>
      <p class="ms-hint">Players see their choices in this order. Tick another skill below to add it.</p>
      <div class="ms-skills ms-rest">${rest.map((s) => skillRow(r, s, false)).join("")}</div>`;
  };

  const rounds = d.rounds.map((r, i) => section(`round-${i}`, `Round ${i + 1}${r.title ? `: ${esc(r.title)}` : ""}`, `
    <div class="ms-rowbtns"><button type="button" data-action="roundUp" data-i="${i}">Move up</button><button type="button" data-action="roundDown" data-i="${i}">Move down</button><button type="button" data-action="roundDup" data-i="${i}">Duplicate</button><button type="button" data-action="roundDel" data-i="${i}">Delete</button></div>
    <div class="ms-round" data-i="${i}">
      ${field("Title", text("title", r.title))}
      ${field("Picture", picture("image", r.image))}
      ${field("What is happening (one short line)", area("happening", r.happening, 2), "What is going on this round and what to do. When filled in, players see only this line; the longer text below goes to the GM read-aloud.")}
      ${field("Text everyone sees", area("text", r.text, 4))}
      ${field("GM read-aloud", speech("speech", r.speech))}
      <p class="ms-l">Skills players can pick</p>${skillGrid(r)}
      ${team ? `
        <div class="ms-grid">
          ${field("DC", num("dc", r.dc, 1, 40))}
          ${field("Successes needed", num("need", r.need, 1, 12))}
          ${field("Needed for 3 or fewer players", `<input type="number" name="small" value="${r.small ?? ""}" min="1" max="12" step="1" placeholder="same">`)}
        </div>
        ${field("Voice", text("voice", r.voice), "Who speaks on the spit-out lines.")}
        <label class="ms-check"><input type="checkbox" name="rescue" ${r.rescue ? "checked" : ""}> Rescue round (passing it does not count as a latch)</label>
        ${field("Picture when the party passes", picture("resultImage", r.resultImage || ""), "Optional. Shown once the rolls are in and the party passes.")}
        ${field("Text when the party passes", area("passText", r.passText, 2))}
        ${field("Text when the party is forced through", area("forcedText", r.forcedText, 2))}
        ${field("GM read-aloud on a pass", speech("passSpeech", r.passSpeech))}
        ${field("GM read-aloud when forced through", speech("forcedSpeech", r.forcedSpeech))}
        ${field("Lines for each player who misses", area("spit", linesToText(r.spit), 3, "One per line. {name} is the player."))}
      ` : `
        ${field("What the quarry loses this round", text("loses", r.loses), "For example: his hat. Used as 'comes away with ___'.")}
        ${field("GM read-aloud when the quarry loses it", text("lossLine", r.lossLine))}
      `}
    </div>`, "")).join("");

  const roundsSec = `<section class="ms-rounds"><h3>Rounds</h3>${rounds}<button type="button" data-action="roundAdd">Add a round</button></section>`;

  const extras = team ? "" : section("extras", "Taunts, worries and powers", `
    ${field("Pet names", area("pets", linesToText(d.pets), 3, "One per line"), "The quarry gives a missed runner one of these.")}
    ${field("Taunts", area("taunts", linesToText(d.taunts), 5, "One per line. {pet} is the pet name."), "One is read for each miss.")}
    ${field("Worried lines", area("worries", linesToText(d.worries), 3, "One per line"), "Read when a runner is one success from winning.")}
    <p class="ms-l">Powers</p><p class="ms-hint">A power starts the round after the leader reaches that score.</p>
    <div class="ms-powers">${d.powers.map((p, i) => `<div class="ms-power" data-i="${i}">${num("leader", p.leader, 1, 12)}${text("name", p.name, 'placeholder="Name"')}${text("text", p.text, 'placeholder="What it does"')}<button type="button" data-action="powerDel" data-i="${i}">Delete</button></div>`).join("")}</div>
    <button type="button" data-action="powerAdd">Add a power</button>`);

  const endings = section("endings", "Endings", team ? `
    <div class="ms-end" data-end="final">
      ${field("Title", text("title", d.endings.final.title))}
      ${field("Picture", picture("image", d.endings.final.image))}
      ${field("Text everyone sees", area("text", d.endings.final.text, 4))}
      ${field("GM read-aloud", speech("speech", d.endings.final.speech))}
    </div>` : `
    <p class="ms-l">A player wins</p>
    <div class="ms-end" data-end="player">
      ${field("Picture", picture("image", d.endings.player.image))}
      ${field("Text everyone sees", area("text", d.endings.player.text, 4), "The title is built from the winners' names.")}
      ${field("GM read-aloud", speech("speech", d.endings.player.speech))}
    </div>
    <p class="ms-l">The rival wins</p>
    <div class="ms-end" data-end="rival">
      ${field("Title", text("title", d.endings.rival.title))}
      ${field("Picture", picture("image", d.endings.rival.image))}
      ${field("Text everyone sees", area("text", d.endings.rival.text, 4))}
      ${field("GM read-aloud", speech("speech", d.endings.rival.speech))}
    </div>`);

  const actions = `<div class="ms-actions">
    <button type="button" data-action="save">Save</button><button type="button" data-action="play">Save and play</button>
    <button type="button" data-action="dup" ${docId ? "" : "disabled"}>Duplicate</button>
    ${builtIn ? `<button type="button" data-action="reset" ${docId ? "" : "disabled"}>Reset to built-in</button>` : ""}
    <button type="button" data-action="del" ${docId ? "" : "disabled"}>Delete</button></div>`;

  return `<div class="ms">${pick}${checks}${basics}${rules}${intro}${roundsSec}${extras}${endings}${actions}</div>`;
}

const val = (el, n) => el?.querySelector(`[name="${n}"]`)?.value ?? "";
const nval = (el, n) => { const x = el?.querySelector(`[name="${n}"]`)?.value; return x === "" || x == null ? "" : Number(x); };

function collectScene(el, extra = {}) {
  return { image: val(el, "image").trim(), happening: val(el, "happening"), text: val(el, "text"), speech: textToSpeech(val(el, "speech")), ...extra };
}

function collectSkills(el) {
  const skills = [], actions = {};
  for (const box of el.querySelectorAll("input[data-skill]")) {
    if (!box.checked) continue;
    const s = box.dataset.skill;
    skills.push(s);
    actions[s] = el.querySelector(`[data-act-for="${s}"]`)?.value ?? "";
  }
  // Text typed for a skill that is now unticked stays in memory (so ticking it again brings it back); normalize drops it on save.
  for (const inp of el.querySelectorAll("[data-act-for]")) {
    const s = inp.dataset.actFor;
    if (!(s in actions) && inp.value.trim()) actions[s] = inp.value;
  }
  return { skills, actions };
}

/** Read the form into a copy of `prev`. The result is not normalized; save/play do that. */
export function collect(root, prev) {
  const d = structuredClone(prev);
  const team = d.mode === "team";
  d.name = val(root, "name").trim() || "Untitled challenge";
  d.category = val(root, "category") || "skill";
  if (!team) {
    for (const k of ["target", "dc", "catchDc"]) d[k] = nval(root, k);
    d.rival = val(root, "rival"); d.quarry = val(root, "quarry"); d.prize = val(root, "prize");
    d.finalLoss = val(root, "finalLoss"); d.earlyWinNote = val(root, "earlyWinNote");
    d.pets = textToLines(val(root, "pets")); d.taunts = textToLines(val(root, "taunts")); d.worries = textToLines(val(root, "worries"));
    d.powers = [...root.querySelectorAll(".ms-power")].map((p) => ({ leader: nval(p, "leader"), name: val(p, "name"), text: val(p, "text") }));
  }
  const intro = root.querySelector('[data-key="intro"]');
  d.intro = collectScene(intro);
  d.rounds = [...root.querySelectorAll(".ms-round")].map((el, i) => {
    if (prev.rounds?.[i]?.kind === "lock") return structuredClone(prev.rounds[i]);   // lock rounds are not editable here
    const r = { title: val(el, "title"), image: val(el, "image").trim(), happening: val(el, "happening"), text: val(el, "text"), speech: textToSpeech(val(el, "speech")), ...collectSkills(el) };
    if (team) {
      Object.assign(r, {
        dc: nval(el, "dc"), need: nval(el, "need"), small: nval(el, "small"), voice: val(el, "voice"),
        rescue: !!el.querySelector('[name="rescue"]')?.checked, resultImage: val(el, "resultImage").trim(),
        passText: val(el, "passText"), forcedText: val(el, "forcedText"),
        passSpeech: textToSpeech(val(el, "passSpeech")), forcedSpeech: textToSpeech(val(el, "forcedSpeech")), spit: textToLines(val(el, "spit"))
      });
    } else Object.assign(r, { loses: val(el, "loses"), lossLine: val(el, "lossLine") });
    return r;
  });
  const end = (k) => root.querySelector(`[data-end="${k}"]`);
  if (team) d.endings = { ...d.endings, final: collectScene(end("final"), { title: val(end("final"), "title") }) };
  else d.endings = { ...d.endings, player: collectScene(end("player")), rival: collectScene(end("rival"), { title: val(end("rival"), "title") }) };
  return d;
}
