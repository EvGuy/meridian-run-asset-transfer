// Rules only. No Foundry globals, so this file is tested with node.
const FREE_ACTIONS = new Set(["displace", "blink"]); // forced movement and teleports

export function freshTurn(round) {
  return { round, action: false, bonus: false, reaction: false, attack: false, dashes: 0, extra: 0, stood: 0, sealed: [] };
}
// "round" is the round in which this creature's own turn last started (0 before its first turn).
// Marks, Reaction included, last until that creature's next turn starts, not until the round ends.
export function turnState(stored) {
  return { ...freshTurn(0), ...(stored ?? {}) };
}
export function startTurn(stored, round) {
  return stored?.round === round ? null : freshTurn(round);
}

export function isFree(waypoint, gmIds = new Set(), teleports = () => false) {
  return FREE_ACTIONS.has(waypoint.action) || teleports(waypoint.action) || gmIds.has(waypoint.userId);
}
export function pathCost(waypoints = [], gmIds, teleports) {
  return waypoints.reduce((sum, w) => sum + (isFree(w, gmIds, teleports) ? 0 : Number(w.cost) || 0), 0);
}

export function speedFor(movement = {}, action = "walk") {
  if (["fly", "swim", "climb", "burrow"].includes(action)) {
    if (movement[action]) return movement[action];
    // Swimming and climbing without that speed use walking speed (dnd5e adds the extra cost).
    return action === "swim" || action === "climb" ? movement.walk || 0 : 0;
  }
  return movement.walk || 0;
}
export function budget(movement, action, state) {
  return Math.max(0, speedFor(movement, action) * (1 + state.dashes) + state.extra - state.stood);
}

// Walks the new path in order, so each leg is held to the speed for its own movement type.
export function checkMove({ movement, state, spent, waypoints, gmIds, teleports }) {
  let total = spent;
  let over = null;
  let action = waypoints.at(-1)?.action ?? "walk";
  for (const w of waypoints) {
    if (isFree(w, gmIds, teleports)) continue;
    const cost = Number(w.cost);
    total += Number.isNaN(cost) ? 0 : cost;
    const limit = budget(movement, w.action, state);
    if ((Number(w.cost) || 0) > 0 && total > limit + 0.001) {
      over = Math.max(over ?? 0, total - limit);
      action = w.action;
    }
  }
  return { ok: over === null, over: over ?? 0, action, remaining: Math.max(0, budget(movement, action, state) - spent) };
}

// Abilities that grant a Dash or another action to Dash with, matched by feature name.
// Anything else uses the extra movement button, or flags.meridian-combat.grant on the item.
export const KNOWN_GRANTS = {
  "cunning action": { cost: "bonus", uses: false },
  "step of the wind": { cost: "bonus", uses: false, note: "This is the Dash that costs no Focus Point." },
  "adrenaline rush": { cost: "bonus", uses: true, note: "Also gain temporary hit points equal to your Proficiency Bonus." },
  "action surge": { cost: "surge", uses: true }
};

export function usesLeft(item) {
  const uses = item.uses;
  if (!uses || !Number(uses.max)) return null;
  return Number(uses.max) - Number(uses.spent || 0);
}

// items: [{ id, name, grant, uses: { max, spent } }]
export function dashOptions(items, state) {
  const options = [];
  if (!state.action) options.push({ key: "dash", label: "Dash (Action)", cost: "action" });
  for (const item of items) {
    const grant = item.grant ?? KNOWN_GRANTS[item.name.trim().toLowerCase()];
    if (!grant) continue;
    if (grant.cost === "bonus" && state.bonus) continue;
    if (grant.cost === "action" && state.action) continue;
    // Action Surge is only needed once the Action is gone; before that plain Dash covers it.
    if (grant.cost === "surge" && !state.action) continue;
    const left = usesLeft(item);
    if (grant.uses && !(left > 0)) continue;
    const price = { bonus: "Bonus Action", action: "Action", surge: "extra action", free: "free" }[grant.cost];
    const count = grant.uses ? `, ${left} left` : "";
    options.push({ key: "item:" + item.id, label: `${item.name}: Dash (${price}${count})`, cost: grant.cost, itemId: item.id, spendUse: !!grant.uses, note: grant.note });
  }
  return options;
}

export function applyDash(state, option) {
  const next = { ...state, dashes: state.dashes + 1 };
  if (option.cost === "action" || option.cost === "surge") next.action = true;
  if (option.cost === "bonus") next.bonus = true;
  return next;
}

// Standing from Prone costs half of walking speed. It needs that much movement left, and a speed above 0.
export function standCheck(movement, state, spent) {
  const speed = movement?.walk || 0;
  const cost = Math.floor(speed / 2);
  const remaining = Math.max(0, budget(movement, "walk", state) - spent);
  return { ok: speed > 0 && remaining >= cost, speed, cost, remaining };
}

// What using an activity marks. Returns null when it costs none of the three.
export function applyUse(state, { activation, isAttack, myTurn }) {
  let slot = activation;
  if (!["action", "bonus", "reaction"].includes(slot)) return null;
  // A weapon used off turn is an opportunity attack, which is a Reaction.
  if (slot === "action" && !myTurn) {
    if (!isAttack) return null;
    slot = "reaction";
  }
  const next = { ...state, [slot]: true };
  if (slot === "action" && isAttack) next.attack = true;
  return next;
}

export function resetSlot(state, slot) {
  const next = { ...state, [slot]: false };
  if (slot === "action") next.attack = false;
  return next;
}

// Moves made before any other deed are sealed and can no longer be undone.
export function seal(state, history) {
  return { ...state, sealed: [...new Set([...state.sealed, ...history.map((w) => w.movementId).filter(Boolean)])] };
}
export function undoable(state, history, userId) {
  const last = history.at(-1);
  if (!last?.movementId || state.sealed.includes(last.movementId)) return null;
  if (userId && last.userId !== userId) return null;
  return last.movementId;
}
