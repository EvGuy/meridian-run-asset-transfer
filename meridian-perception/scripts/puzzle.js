/**
 * Meridian glyph puzzle: a point of interest that can be investigated (also in combat, with no countdown), traced,
 * targeted and damaged.
 *
 * poi.puzzle = { dc, needed, words: [..], help, solvedText, brokenText,
 *                targetActor: "<actor name>", traceItem: "<world item name>", alwaysVisible: true }
 * poi.unlockOnDamage = "<actor name>"   // item stays hidden from players until that actor is damaged
 * poi.unlockText     = "<read aloud to the table when it comes loose>"
 *
 * Region flags (written by the GM client): puzzle = { found, solved, broken, tried, traced }, unlocked
 */
const ID = "meridian-perception";
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
const gmIds = () => game.users.filter((u) => u.isGM).map((u) => u.id);

export const stateOf = (region) => ({ found: 0, solved: false, broken: false, tried: {}, traced: [], ...(region.getFlag(ID, "puzzle") ?? {}) });
export const isLocked = (region, poi) => !!poi?.unlockOnDamage && !region.getFlag(ID, "unlocked");

export function combatInfo(actor, combat = game.combat) {
  const inCombat = !!combat && combat.combatants.some((c) => c.actor?.id === actor.id); // in the encounter, even before Begin Combat
  if (!inCombat) return { inCombat: false, myTurn: false, turnKey: null };
  if (!combat.started) return { inCombat, myTurn: true, turnKey: `${combat.id}:not-started` };
  return { inCombat, myTurn: combat.combatant?.actor?.id === actor.id, turnKey: `${combat.id}:${combat.round}:${combat.turn}` };
}

// One GM-side write at a time, so two players cannot overwrite each other's progress.
let queue = Promise.resolve();
const serial = (fn) => { const run = queue.then(fn, fn); queue = run.catch(() => {}); return run; };

const say = (content, whisper) => ChatMessage.create({ speaker: { alias: "The Stone Disc" }, content, ...(whisper ? { whisper } : {}) });

export function gmSearch(regionUuid, actorUuid, total) {
  return serial(async () => {
    const region = await fromUuid(regionUuid), actor = await fromUuid(actorUuid);
    const cfg = region?.getFlag(ID, "poi")?.puzzle;
    if (!cfg || !actor) return { error: "missing" };
    const st = stateOf(region);
    if (st.solved || st.broken) return { error: "done" };
    const c = combatInfo(actor);
    if (c.inCombat && !c.myTurn) return { error: "turn" };
    if (c.inCombat && st.tried[actor.id] === c.turnKey) return { error: "tried" };
    if (c.inCombat) st.tried = { ...st.tried, [actor.id]: c.turnKey };
    const needed = Number(cfg.needed ?? 2);
    const ok = total >= Number(cfg.dc ?? 12);
    let word = null;
    if (ok) { word = cfg.words?.[st.found] ?? null; st.found += 1; st.solved = st.found >= needed; }
    await region.setFlag(ID, "puzzle", st);
    await say(`<p><strong>${esc(actor.name)}</strong> investigated the glyph: <strong>${Number(total)}</strong> vs DC ${Number(cfg.dc ?? 12)}. ${ok ? `Word ${st.found} of ${needed}.` : "No word."}${ok && c.inCombat && game.combat?.started ? " Their turn ends." : ""}</p>`, gmIds());
    if (st.solved) {
      await say(`<div class="meridian-perception"><p><strong>${(cfg.words ?? []).map(esc).join(" ")}</strong></p><p>${cfg.solvedText ?? "The glyph goes dark."}</p></div>`);
      await say("<p>The glyph is off. Stop any effect that depends on it.</p>", gmIds());
    }
    let endedTurn = false;
    if (ok && c.inCombat && game.combat?.started) { await game.combat.nextTurn(); endedTurn = true; }
    return { ok, word, found: st.found, needed, solved: st.solved, endedTurn };
  });
}

export function gmTrace(regionUuid, actorUuid) {
  return serial(async () => {
    const region = await fromUuid(regionUuid), actor = await fromUuid(actorUuid);
    const cfg = region?.getFlag(ID, "poi")?.puzzle;
    if (!cfg?.traceItem || !actor) return { error: "missing" };
    if (combatInfo(actor).inCombat) return { error: "combat" };
    const st = stateOf(region);
    if (st.traced.includes(actor.id)) return { error: "already" };
    const item = game.items.getName(cfg.traceItem);
    if (!item) return { error: "noitem" };
    await actor.createEmbeddedDocuments("Item", [item.toObject()]);
    st.traced = [...st.traced, actor.id];
    await region.setFlag(ID, "puzzle", st);
    await say(`<p><strong>${esc(actor.name)}</strong> traced the glyph and has <strong>${esc(item.name)}</strong>.</p>`, gmIds());
    return { ok: true, name: item.name };
  });
}

/** Active GM: damaging the target loosens locked items; destroying it ends the puzzle. */
export function gmDamaged(actor) {
  return serial(async () => {
    const hp = actor?.system?.attributes?.hp;
    if (!hp || !(hp.value < hp.max)) return;
    for (const scene of game.scenes) {
      for (const region of scene.regions) {
        const poi = region.getFlag(ID, "poi");
        if (!poi || !scene.tokens.some((t) => t.actor?.name === actor.name)) continue;
        if (poi.unlockOnDamage === actor.name && !region.getFlag(ID, "unlocked")) {
          await region.setFlag(ID, "unlocked", true);
          const key = `${scene.id}_${poi.id}`;
          for (const t of scene.tokens) {
            const a = t.actor;
            if (a?.type !== "character" || !a.hasPlayerOwner) continue;
            await a.setFlag(ID, "revealed", { ...(a.getFlag(ID, "revealed") ?? {}), [key]: true });
          }
          if (poi.unlockText) await say(`<div class="meridian-perception"><p>${poi.unlockText}</p></div>`);
        }
        if (poi.puzzle?.targetActor === actor.name && hp.value <= 0) {
          const st = stateOf(region);
          if (st.broken || st.solved) continue;
          st.broken = true;
          await region.setFlag(ID, "puzzle", st);
          await say(`<div class="meridian-perception"><p>${poi.puzzle.brokenText ?? "The glyph cracks and goes dark."}</p></div>`);
        }
      }
    }
  });
}

const ERRORS = {
  missing: "That could not be done. Tell the GM.", done: "The glyph is already off.", turn: "You can only investigate on your own turn.",
  tried: "You already investigated this turn.", combat: "You cannot trace the design during a fight.",
  already: "You already have a tracing.", noitem: "The tracing item is missing. Tell the GM.", nogm: "The GM needs to be connected."
};
const warn = (code) => ui.notifications.warn(ERRORS[code] ?? ERRORS.missing);

/** The popup. h = helpers from main.js. */
export async function openPuzzle(region, actor, h) {
  const poi = region.getFlag(ID, "poi"), cfg = poi.puzzle, DV = foundry.applications.api.DialogV2;
  const tk = h.tokenFor(actor);
  const near = game.user.isGM || (!!tk && h.squaresAway(tk, h.bounds(region)) <= 2);
  const st = stateOf(region), off = st.solved || st.broken, c = combatInfo(actor);
  const target = cfg.targetActor ? canvas.tokens.placeables.find((t) => t.actor?.name === cfg.targetActor) : null;
  const known = (cfg.words ?? []).slice(0, st.found).map(esc).join(", ");
  const best = (actor.getFlag(ID, "done") ?? {})[h.key];
  const buttons = [];
  if (near && !off) buttons.push({ action: "search", label: c.inCombat ? "Investigate (your turn)" : "Investigate" });
  if (near && !c.inCombat && cfg.traceItem && !st.traced.includes(actor.id)) buttons.push({ action: "trace", label: "Trace the design" });
  if (target && !st.broken) buttons.push({ action: "target", label: "Target to attack" });
  buttons.push({ action: "close", label: "Close" });
  const content = `<div>${h.image}<p style="margin-top:.6em">${poi.basic ?? ""}</p>${off ? "<p><em>The glyph is off.</em></p>" : (cfg.help ?? "")}<p><strong>Words deciphered: ${st.found} of ${Number(cfg.needed ?? 2)}</strong>${known ? `: ${known}` : ""}</p>${best !== undefined ? `<hr>${h.tierHtml(best)}` : ""}${near ? "" : "<p><em>Get within 2 squares to investigate or trace.</em></p>"}</div>`;
  const choice = await DV.wait({ window: { title: poi.name, icon: "fa-solid fa-magnifying-glass" }, position: { width: 520 }, content, buttons, rejectClose: false });

  if (choice === "target") {
    target.setTarget(true, { releaseOthers: true });
    ui.notifications.info(`${poi.name} targeted. Now use your attack or spell.`);
    return;
  }
  const asGM = async (name, local, ...args) => {
    try { return game.user.isGM ? await local(...args) : await h.socket.executeAsGM(name, ...args); }
    catch (e) { console.warn(ID, e); return { error: "nogm" }; }
  };
  if (choice === "trace") {
    const res = await asGM("puzzleTrace", gmTrace, region.uuid, actor.uuid);
    if (res?.error) return warn(res.error);
    ui.notifications.info(`${res.name} added to your inventory.`);
    return;
  }
  if (choice !== "search") return;
  const now = combatInfo(actor);
  if (now.inCombat && !now.myTurn) return warn("turn");
  if (now.inCombat && stateOf(region).tried[actor.id] === now.turnKey) return warn("tried");
  if (!now.inCombat && !(await h.countdown())) return;
  const total = await h.roll();
  const res = await asGM("puzzleSearch", gmSearch, region.uuid, actor.uuid, total);
  if (res?.error) return warn(res.error);
  const improved = best === undefined || total > best;
  if (improved) await actor.setFlag(ID, "done", { ...(actor.getFlag(ID, "done") ?? {}), [h.key]: total });
  const result = res.ok
    ? `<p>You decipher a word: <strong>${esc(res.word)}</strong>.</p>${res.solved ? `<p>${cfg.solvedText ?? ""}</p>` : "<p>One more to find.</p>"}${res.endedTurn ? "<p><em>Your turn is over.</em></p>" : ""}`
    : "<p>The lines will not resolve into a word.</p>";
  const text = `${result}<hr>${h.tierHtml(Math.max(total, best ?? total))}`;
  await ChatMessage.create({ speaker: { alias: `You investigate: ${poi.name}` }, whisper: [...new Set([game.user.id, ...gmIds()])], content: `<div class="meridian-perception">${text}</div>` });
  await DV.prompt({ window: { title: poi.name }, position: { width: 520 }, content: `<div>${text}</div>`, ok: { label: "Close" }, rejectClose: false });
}

export function registerPuzzleSocket(socket) {
  socket.register("puzzleSearch", gmSearch);
  socket.register("puzzleTrace", gmTrace);
}

for (const hook of ["updateActor", "updateActorDelta"]) {
  Hooks.on(hook, (doc, changes) => {
    if (!game.user.isActiveGM || !foundry.utils.hasProperty(changes, "system.attributes.hp.value")) return;
    const actor = hook === "updateActor" ? doc : doc.syntheticActor;
    gmDamaged(actor).catch((e) => console.error(ID, e));
  });
}
