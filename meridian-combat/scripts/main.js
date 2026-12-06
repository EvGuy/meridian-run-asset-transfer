import { turnState, startTurn, pathCost, checkMove, budget, dashOptions, applyDash, applyUse, resetSlot, seal, undoable, standCheck } from "./logic.js";

const ID = "meridian-combat";
const asking = new Set();
let socket;

const enabled = () => game.settings.get(ID, "enabled");
const gmIds = () => new Set(game.users.filter((u) => u.isGM).map((u) => u.id));
const teleports = (action) => !!CONFIG.Token.movement.actions[action]?.teleport;
const isPC = (actor) => actor?.type === "character";
const stateFor = (combatant) => turnState(combatant.getFlag(ID, "turn"));
const historyOf = (combatant) => combatant.token?.movementHistory ?? [];
const speeds = (actor) => actor.system.attributes.movement;

function combatantFor(token) {
  const combat = game.combat;
  if (!combat?.started || !token) return null;
  return combat.combatants.find((c) => c.tokenId === token.id && c.sceneId === token.parent?.id) ?? null;
}
// Searches every combat, so a GM viewing another scene still finds the fight (FQ-47).
function combatantForActor(actor) {
  if (!actor) return null;
  for (const combat of [game.combat, ...game.combats]) {
    if (!combat?.started) continue;
    const found = combat.combatants.find((c) => c.actor?.uuid === actor.uuid);
    if (found) return found;
  }
  return null;
}
function findCombatant(id) {
  for (const combat of game.combats) {
    const found = combat.combatants.get(id);
    if (found) return found;
  }
  return null;
}
const isTurn = (combatant) => combatant.parent.combatant?.id === combatant.id;

/* ---------- writes, all on a GM client, one at a time ---------- */

let queue = Promise.resolve();
const serial = (fn) => { const run = queue.then(fn, fn); queue = run.catch(() => {}); return run; };

function write(combatantId, userId, change, { gmOnly = false } = {}) {
  return serial(async () => {
    const combatant = findCombatant(combatantId);
    const user = game.users.get(userId);
    if (!combatant || !user || !isPC(combatant.actor)) return false;
    if (gmOnly && !user.isGM) return false;
    if (!user.isGM && !combatant.actor.testUserPermission(user, "OWNER")) return false;
    const next = change(stateFor(combatant), combatant);
    if (!next) return false;
    await combatant.setFlag(ID, "turn", next);
    return true;
  });
}

const handlers = {
  use(id, userId, use) {
    return write(id, userId, (state, c) => {
      const next = applyUse(state, { ...use, myTurn: isTurn(c) });
      return seal(next ?? state, historyOf(c));
    });
  },
  dash(id, userId, option) {
    return write(id, userId, (state, c) => seal(applyDash(state, option), historyOf(c)));
  },
  extra(id, userId, feet) {
    const amount = Number(feet);
    if (!Number.isFinite(amount) || !amount) return false;
    return write(id, userId, (state) => ({ ...state, extra: state.extra + amount }));
  },
  reset(id, userId, slot) {
    return write(id, userId, (state) => resetSlot(state, slot), { gmOnly: true });
  }
};

async function send(name, combatant, ...args) {
  try {
    const ok = await socket.executeAsGM(name, combatant.id, game.user.id, ...args);
    if (!ok) ui.notifications.warn("The combat tracker did not update. Tell the GM.");
    return ok;
  } catch (e) {
    console.warn(ID, e);
    ui.notifications.warn("A GM must be connected to update the combat tracker.");
    return false;
  }
}

/* ---------- movement limit ---------- */

function ownItems(actor) {
  return actor.items.map((i) => ({
    id: i.id, name: i.name, grant: i.getFlag(ID, "grant"),
    uses: { max: i.system.uses?.max, spent: i.system.uses?.spent }
  }));
}

function replayWaypoints(path) {
  const keys = ["x", "y", "elevation", "width", "height", "shape", "level", "action", "snapped", "explicit", "checkpoint"];
  return path.filter((w) => !w.intermediate).map((w) => Object.fromEntries(keys.filter((k) => w[k] !== undefined).map((k) => [k, w[k]])));
}

// Offers the character's Dash options, then retries what was stopped.
async function offerMore(tokenId, combatant, { text, refusal }, replay) {
  if (asking.has(tokenId)) return;
  asking.add(tokenId);
  let held = true;
  // Release only our own hold: the replayed move may open a new window.
  const release = () => { if (held) { held = false; asking.delete(tokenId); } };
  try {
    const actor = combatant.actor;
    const options = dashOptions(ownItems(actor), stateFor(combatant));
    if (!options.length) {
      ui.notifications.warn(refusal);
      return;
    }
    const choice = await foundry.applications.api.DialogV2.wait({
      window: { title: "Out of movement" },
      classes: ["meridian-combat-dialog"],
      content: `<p>${text}</p><p>Use something to get more movement?</p>`,
      buttons: [...options.map((o) => ({ action: o.key, label: o.label })), { action: "stop", label: "Stay here", default: true }],
      rejectClose: false
    });
    const option = options.find((o) => o.key === choice);
    if (!option) return;
    // The turn may have changed while the window was open.
    if (!isTurn(combatant) || !dashOptions(ownItems(actor), stateFor(combatant)).some((o) => o.key === option.key)) return;
    if (!(await send("dash", combatant, { cost: option.cost }))) return;
    if (option.spendUse) {
      const item = actor.items.get(option.itemId);
      await item.update({ "system.uses.spent": Number(item.system.uses.spent || 0) + 1 });
    }
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<p><strong>${foundry.utils.escapeHTML(actor.name)}</strong> uses ${foundry.utils.escapeHTML(option.label)}.${option.note ? " " + option.note : ""}</p>` });
    // If there is still not enough movement, the limit check opens this window again.
    release();
    await replay();
  } finally {
    release();
  }
}

function onPreMove(token, movement) {
  if (!enabled() || game.user.isGM) return; // the GM can always move anyone
  if (movement.method === "undo" || movement.method === "config") return;
  const combatant = combatantFor(token);
  if (!combatant || !isPC(combatant.actor) || !isTurn(combatant)) return;
  if (asking.has(token.id)) return false;
  const path = [...(movement.passed?.waypoints ?? []), ...(movement.pending?.waypoints ?? [])];
  const free = gmIds();
  const result = checkMove({
    movement: speeds(combatant.actor), state: stateFor(combatant),
    spent: pathCost(token.movementHistory, free, teleports),
    waypoints: path, gmIds: free, teleports
  });
  if (result.ok) return;
  if (!Number.isFinite(result.over)) {
    ui.notifications.warn("You cannot move that way.");
    return false;
  }
  const replay = {
    waypoints: replayWaypoints(path),
    options: { method: movement.method, autoRotate: movement.autoRotate, showRuler: movement.showRuler, constrainOptions: { ...movement.constrainOptions } }
  };
  const left = Math.floor(result.remaining);
  const message = { text: `That move is ${Math.ceil(result.over)} ft more than you have left (${left} ft).`, refusal: `Not enough movement: ${left} ft left.` };
  offerMore(token.id, combatant, message, () => token.move(replay.waypoints, replay.options)).catch((e) => console.error(ID, e));
  return false;
}

/* ---------- standing from Prone ---------- */

const spentBy = (combatant) => pathCost(historyOf(combatant), gmIds(), teleports);

// Stops a player standing up without enough movement. Only a plain Prone condition is held,
// so an effect that also does something else can still end. Standing happens by deleting
// the effect (token menu, Conditions switch) or by disabling it (Passive Effects switch).
function holdStand(effect, retry) {
  if (!enabled() || game.user.isGM || !effect.statuses?.has("prone") || effect.statuses.size > 1) return;
  const combatant = combatantForActor(effect.parent);
  if (!combatant || !isPC(combatant.actor) || !isTurn(combatant)) return;
  // A blocked stand leaves the sheet's switch looking changed, and the sheet (Tidy5e) keeps its
  // own stale switch state through a re-render (FQ-80). Close and reopen it, once the prompt is done.
  const reopen = async () => {
    const sheet = effect.parent?.sheet;
    if (!sheet?.rendered) return;
    try { await sheet.close(); await sheet.render({ force: true }); } catch (e) { console.error(ID, e); }
  };
  const refresh = () => { setTimeout(reopen, 150); };
  if (asking.has(combatant.tokenId)) return false;
  const check = standCheck(speeds(combatant.actor), stateFor(combatant), spentBy(combatant));
  if (check.ok) return;
  if (!check.speed) {
    ui.notifications.warn("You cannot stand up while your speed is 0.");
    refresh();
    return false;
  }
  const left = Math.floor(check.remaining);
  const message = { text: `Standing up takes ${check.cost} ft and you have ${left} ft left.`, refusal: `Not enough movement to stand: ${check.cost} ft needed, ${left} ft left.` };
  offerMore(combatant.tokenId, combatant, message, retry).catch((e) => console.error(ID, e)).finally(refresh);
  return false;
}
const onPreDeleteEffect = (effect) => holdStand(effect, () => effect.delete());
const onPreUpdateEffect = (effect, changes) => {
  if (changes?.disabled !== true || effect.disabled) return;
  return holdStand(effect, () => effect.update({ disabled: true }));
};

/* ---------- undo and extra movement ---------- */

async function undoMove(combatant) {
  const token = combatant.token;
  const userId = game.user.isGM ? null : game.user.id;
  const movementId = undoable(stateFor(combatant), historyOf(combatant), userId);
  if (!movementId || (!game.user.isGM && !isTurn(combatant))) {
    ui.notifications.info("There is no move you can undo. A move cannot be undone after you do something else.");
    return;
  }
  const done = await token.revertRecordedMovement(movementId);
  if (done === false) ui.notifications.warn("That move could not be undone. Ask the GM.");
}

async function addMovement(combatant) {
  const speed = speeds(combatant.actor).walk || 0;
  const feet = await foundry.applications.api.DialogV2.prompt({
    window: { title: "Extra movement" },
    content: `<p>Feet of extra movement this turn, from an ability or effect:</p><input type="number" name="feet" value="${speed}" step="5">`,
    ok: { label: "Add", callback: (_event, button) => Number(button.form.elements.feet.value) },
    rejectClose: false
  });
  if (!feet) return;
  if (await send("extra", combatant, feet)) {
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: combatant.actor }), content: `<p>${Number(feet)} ft of extra movement added.</p>` });
  }
}

/* ---------- combat tracker icons ---------- */

function icon(cls, title, used, onClick) {
  const el = document.createElement(onClick ? "button" : "span");
  if (onClick) {
    el.type = "button";
    el.addEventListener("click", (event) => { event.preventDefault(); event.stopPropagation(); onClick(); });
    el.addEventListener("dblclick", (event) => event.stopPropagation());
  }
  el.className = "mc-icon" + (used ? " mc-used" : "");
  el.title = title;
  el.setAttribute("aria-label", title);
  el.innerHTML = `<i class="${cls}" inert></i>`;
  return el;
}

function decorate(_app, html) {
  if (!enabled() || !game.combat?.started) return;
  const root = html instanceof HTMLElement ? html : html[0];
  for (const row of root.querySelectorAll("[data-combatant-id]")) {
    const combatant = game.combat.combatants.get(row.dataset.combatantId);
    if (!combatant || !isPC(combatant.actor)) continue;
    row.querySelector(".mc-bar")?.remove();
    const state = stateFor(combatant);
    const bar = document.createElement("div");
    bar.className = "mc-bar";
    const slots = [
      ["action", state.attack ? "fa-solid fa-sword" : "fa-solid fa-circle", state.attack ? "Attack action taken" : "Action"],
      ["bonus", "fa-solid fa-play fa-rotate-270", "Bonus Action"],
      ["reaction", "fa-solid fa-reply", "Reaction"]
    ];
    for (const [slot, cls, label] of slots) {
      const used = state[slot];
      const title = `${label}: ${used ? "used" : "available"}${used && game.user.isGM ? " (click to reset)" : ""}`;
      bar.append(icon(cls, title, used, game.user.isGM && used ? () => send("reset", combatant, slot) : null));
    }
    if (combatant.actor.isOwner) {
      if (isTurn(combatant) && combatant.token) {
        const speed = speeds(combatant.actor);
        const left = Math.max(0, budget(speed, "walk", state) - pathCost(historyOf(combatant), gmIds(), teleports));
        const text = document.createElement("span");
        text.className = "mc-left";
        text.textContent = `${Math.floor(left)} ft`;
        text.title = "Walking movement left";
        bar.append(text);
      }
      bar.append(icon("fa-solid fa-rotate-left", "Undo last move", false, () => undoMove(combatant)));
      bar.append(icon("fa-solid fa-person-running", "Add extra movement", false, () => addMovement(combatant)));
    }
    (row.querySelector(".token-name") ?? row).append(bar);
  }
}

/* ---------- hooks ---------- */

Hooks.once("init", () => {
  game.settings.register(ID, "enabled", {
    name: "Limit player movement and track actions in combat",
    hint: "Player characters only. Turn off to disable the whole module.",
    scope: "world", config: true, type: Boolean, default: true,
    onChange: () => ui.combat?.render()
  });
});

Hooks.once("socketlib.ready", () => {
  socket = socketlib.registerModule(ID);
  for (const [name, fn] of Object.entries(handlers)) {
    // Trust the sender socketlib reports over the id passed in the call.
    socket.register(name, function (id, claimed, ...args) { return fn(id, this?.socketdata?.userId ?? claimed, ...args); });
  }
});

Hooks.on("preMoveToken", onPreMove);
Hooks.on("renderCombatTracker", decorate);

Hooks.on("dnd5e.postUseActivity", (activity) => {
  if (!enabled()) return;
  const combatant = combatantForActor(activity.actor);
  if (!combatant || !isPC(combatant.actor)) return;
  // Every use goes to the GM, because even a free one ends the chance to undo earlier moves.
  send("use", combatant, { activation: activity.activation?.type, isAttack: activity.type === "attack" });
});

// Redraw the feet left after a move, once the history has been written.
Hooks.on("moveToken", (token) => {
  if (combatantFor(token)) setTimeout(() => ui.combat?.render(), 250);
});

// Standing up from Prone on your own turn costs half your speed.
function chargeStand(effect) {
  if (!enabled() || !game.users.activeGM?.isSelf || !effect.statuses?.has("prone")) return;
  const combatant = combatantForActor(effect.parent);
  if (!combatant || !isPC(combatant.actor) || !isTurn(combatant)) return;
  // Speed is read after the effect is gone.
  // If a GM stands someone up who is short, charge only what is left.
  write(combatant.id, game.user.id, (state, c) => {
    const { cost, remaining } = standCheck(speeds(c.actor), state, spentBy(c));
    return { ...state, stood: state.stood + Math.min(cost, remaining) };
  });
}
Hooks.on("deleteActiveEffect", chargeStand);
Hooks.on("updateActiveEffect", (effect, changes) => { if (changes?.disabled === true) chargeStand(effect); });
Hooks.on("preDeleteActiveEffect", onPreDeleteEffect);
Hooks.on("preUpdateActiveEffect", onPreUpdateEffect);

// Clear a creature's marks when its own turn starts. Going back within a round keeps them.
Hooks.on("updateCombat", (combat, changes) => {
  if (!enabled() || !game.users.activeGM?.isSelf || !("turn" in changes || "round" in changes)) return;
  const combatant = combat.combatant;
  if (!combatant || !isPC(combatant.actor)) return;
  const round = combat.round;
  write(combatant.id, game.user.id, (_state, c) => startTurn(c.getFlag(ID, "turn"), round) ?? false);
});
