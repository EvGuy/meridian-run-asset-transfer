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
