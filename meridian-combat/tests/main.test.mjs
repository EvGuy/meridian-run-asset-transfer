// Wiring test against a stand-in Foundry. It does not prove behaviour in real Foundry.
import { test } from "node:test";
import assert from "node:assert/strict";

const hooks = {}, registered = {}, warnings = [], moves = [];
let current, pick = null;
const users = [{ id: "gm", isGM: true }, { id: "p", isGM: false }];
const byId = (list) => Object.assign(list, { get: (id) => list.find((x) => x.id === id) });
globalThis.Hooks = { on: (n, f) => (hooks[n] = f), once: (n, f) => (hooks[n] = f) };
globalThis.CONFIG = { Token: { movement: { actions: { walk: {}, blink: { teleport: true } } } } };
globalThis.ui = { notifications: { warn: (m) => warnings.push(m), info: (m) => warnings.push(m) }, combat: { render() {} } };
globalThis.ChatMessage = { create: async () => {}, getSpeaker: () => ({}) };
globalThis.foundry = { utils: { escapeHTML: (x) => x }, applications: { api: { DialogV2: { wait: async () => pick, prompt: async () => 10 } } } };
const item = { id: "a", name: "Adrenaline Rush", getFlag: () => undefined, system: { uses: { max: 2, spent: 0 } }, update: async (u) => { item.system.uses.spent = u["system.uses.spent"]; } };
const actor = { type: "character", uuid: "A", name: "Dorf", isOwner: true, testUserPermission: (u) => u.id === "p",
  items: byId([item]), system: { attributes: { movement: { walk: 25 } } } };
const token = { id: "t", parent: { id: "s" }, movementHistory: [], move: async (w) => { moves.push(w); } };
const flags = {};
const combat = { started: true, round: 1 };
const combatant = { id: "c", tokenId: "t", sceneId: "s", actor, token, parent: combat, getFlag: () => flags.turn, setFlag: async (_i, _k, v) => { flags.turn = v; } };
combat.combatants = byId([combatant]);
Object.defineProperty(combat, "combatant", { get: () => current });
globalThis.game = {
  combat, users: Object.assign(byId(users), { activeGM: { isSelf: true } }), user: users[1],
  settings: { get: () => true, register() {} }
};
globalThis.socketlib = { registerModule: () => ({
  register: (n, f) => (registered[n] = f),
  executeAsGM: async (n, ...a) => registered[n].call({ socketdata: { userId: game.user.id } }, ...a)
}) };
game.combats = [combat];
await import("../scripts/main.js");
hooks.init(); hooks["socketlib.ready"]();

const tick = () => new Promise((r) => setTimeout(r, 20));
const move = (cost) => ({ method: "dragging", passed: { waypoints: [{ x: 1, y: 1, cost, action: "walk", userId: "p" }] }, pending: { waypoints: [] }, constrainOptions: {} });

test("moves within speed pass, off-turn moves are ignored", () => {
  current = combatant;
  assert.equal(hooks.preMoveToken(token, move(25)), undefined);
  current = null;
  assert.equal(hooks.preMoveToken(token, move(90)), undefined);
  current = combatant;
});
test("a long move is stopped, and staying put spends nothing", async () => {
  pick = "stop";
  assert.equal(hooks.preMoveToken(token, move(30)), false);
  await tick();
  assert.equal(flags.turn, undefined);
  assert.equal(moves.length, 0);
});
test("choosing Dash marks the Action only and replays the move", async () => {
  pick = "dash";
  assert.equal(hooks.preMoveToken(token, move(30)), false);
  await tick();
  assert.deepEqual([flags.turn.action, flags.turn.bonus, flags.turn.dashes], [true, false, 1]);
  assert.equal(moves.length, 1);
  assert.equal(hooks.preMoveToken(token, move(30)), undefined);
});
test("an item Dash spends a use and the Bonus Action", async () => {
  pick = "item:a";
  assert.equal(hooks.preMoveToken(token, move(60)), false);
  await tick();
  assert.equal(item.system.uses.spent, 1);
  assert.equal(flags.turn.bonus, true);
});
test("a player cannot reset, a GM can, and the GM is never blocked", async () => {
  assert.equal(await registered.reset.call({ socketdata: { userId: "p" } }, "c", "gm", "action"), false);
  assert.equal(await registered.reset.call({ socketdata: { userId: "gm" } }, "c", "gm", "action"), true);
  assert.equal(flags.turn.action, false);
  game.user = users[0];
  assert.equal(hooks.preMoveToken(token, move(500)), undefined);
  game.user = users[1];
});
test("an attack marks the Action; turn start in a new round clears it", async () => {
  hooks["dnd5e.postUseActivity"]({ actor, type: "attack", activation: { type: "action" } });
  await tick();
  assert.equal(flags.turn.attack, true);
  combat.round = 2;
  hooks.updateCombat(combat, { round: 2 });
  await tick();
  assert.deepEqual([flags.turn.attack, flags.turn.action, flags.turn.round], [false, false, 2]);
});
test("enemies are not limited", () => {
  actor.type = "npc";
  assert.equal(hooks.preMoveToken(token, move(500)), undefined);
  actor.type = "character";
});

const prone = (extra = []) => {
  const effect = { statuses: new Set(["prone", ...extra]), parent: actor, deleted: 0 };
  effect.delete = async () => { if (hooks.preDeleteActiveEffect(effect) !== false) effect.deleted++; };
  return effect;
};
const spend = (cost) => { token.movementHistory = [{ cost, action: "walk", userId: "p", movementId: "m1" }]; };
const fresh = () => { flags.turn = undefined; item.system.uses.spent = 0; current = combatant; game.user = users[1]; };

test("standing with enough movement is not stopped", () => {
  fresh(); spend(10);
  assert.equal(hooks.preDeleteActiveEffect(prone()), undefined);
});
test("standing while short is stopped; staying put spends nothing", async () => {
  fresh(); spend(15); pick = "stop";
  const effect = prone();
  assert.equal(hooks.preDeleteActiveEffect(effect), false);
  await tick();
  assert.deepEqual([flags.turn, effect.deleted, item.system.uses.spent], [undefined, 0, 0]);
});
test("choosing Dash while short stands the character up", async () => {
  fresh(); spend(15); pick = "dash";
  const effect = prone();
  assert.equal(hooks.preDeleteActiveEffect(effect), false);
  await tick();
  assert.deepEqual([flags.turn.action, flags.turn.dashes, effect.deleted], [true, 1, 1]);
});
test("with no option left, or speed 0, the character stays down with a warning", async () => {
  fresh(); spend(15); flags.turn = { action: true, bonus: true };
  const effect = prone();
  assert.equal(hooks.preDeleteActiveEffect(effect), false);
  await tick();
  assert.match(warnings.at(-1), /Not enough movement to stand: 12 ft needed, 10 ft left/);
  fresh(); spend(0); actor.system.attributes.movement.walk = 0;
  assert.equal(hooks.preDeleteActiveEffect(effect), false);
  assert.match(warnings.at(-1), /speed is 0/);
  actor.system.attributes.movement.walk = 25;
  assert.equal(effect.deleted, 0);
});
test("GM, off turn, enemies and combined effects are not stopped", () => {
  fresh(); spend(25);
  assert.equal(hooks.preDeleteActiveEffect(prone(["unconscious"])), undefined);
  game.user = users[0];
  assert.equal(hooks.preDeleteActiveEffect(prone()), undefined);
  game.user = users[1]; current = null;
  assert.equal(hooks.preDeleteActiveEffect(prone()), undefined);
  current = combatant; actor.type = "npc";
  assert.equal(hooks.preDeleteActiveEffect(prone()), undefined);
  actor.type = "character";
});
test("standing charges half speed, or only what is left after a GM override", async () => {
  fresh(); spend(0);
  hooks.deleteActiveEffect(prone());
  await tick();
  assert.equal(flags.turn.stood, 12);
  fresh(); spend(20);
  hooks.deleteActiveEffect(prone());
  await tick();
  assert.equal(flags.turn.stood, 5);
});

const proneUpd = () => {
  const effect = prone();
  effect.disabled = false; effect.disabledSet = 0;
  effect.update = async (c) => { if (hooks.preUpdateActiveEffect(effect, c) !== false) effect.disabledSet++; };
  return effect;
};
test("disabling Prone from the sheet is held like deleting it", async () => {
  fresh(); spend(15); pick = "stop";
  const effect = proneUpd();
  assert.equal(hooks.preUpdateActiveEffect(effect, { disabled: true }), false);
  assert.equal(hooks.preUpdateActiveEffect(effect, { name: "x" }), undefined);
  assert.equal(hooks.preUpdateActiveEffect(effect, { disabled: false }), undefined);
  await tick();
  assert.equal(effect.disabledSet, 0);
  fresh(); spend(15); pick = "dash";
  const second = proneUpd();
  assert.equal(hooks.preUpdateActiveEffect(second, { disabled: true }), false);
  await tick();
  assert.deepEqual([flags.turn.dashes, second.disabledSet], [1, 1]);
  fresh(); spend(0);
  assert.equal(hooks.preUpdateActiveEffect(proneUpd(), { disabled: true }), undefined);
});
test("a blocked stand closes and reopens the sheet so the switch is right", async () => {
  fresh(); spend(15); pick = "stop";
  let drawn = 0, closed = 0; actor.sheet = { rendered: true, close: async () => closed++, render: () => drawn++ };
  hooks.preDeleteActiveEffect(prone());
  await tick(); await new Promise((r) => setTimeout(r, 150));
  delete actor.sheet;
  assert.ok(drawn >= 1 && closed >= 1);
});
test("a closed sheet is not reopened after a blocked stand", async () => {
  fresh(); spend(15); pick = "stop";
  let drawn = 0; actor.sheet = { rendered: false, close: async () => {}, render: () => drawn++ };
  hooks.preDeleteActiveEffect(prone());
  await tick(); await new Promise((r) => setTimeout(r, 300));
  delete actor.sheet;
  assert.equal(drawn, 0);
});
test("Dash works while the GM views a different scene", async () => {
  fresh(); spend(15); pick = "dash";
  const viewed = game.combat; game.combat = { started: false, combatants: byId([]) };
  const effect = prone();
  assert.equal(hooks.preDeleteActiveEffect(effect), false);
  await tick();
  game.combat = viewed;
  assert.deepEqual([flags.turn.dashes, effect.deleted], [1, 1]);
});
test("a GM disabling Prone is charged only what is left", async () => {
  fresh(); spend(20);
  hooks.updateActiveEffect(prone(), { disabled: true });
  await tick();
  assert.equal(flags.turn.stood, 5);
});
