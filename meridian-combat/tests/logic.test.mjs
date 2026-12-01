import { test } from "node:test";
import assert from "node:assert/strict";
import * as L from "../scripts/logic.js";

const move = { walk: 30, fly: 0, swim: 0, climb: 20 };
const w = (cost, extra = {}) => ({ cost, action: "walk", userId: "p", ...extra });
const check = (state, spent, waypoints, more = {}) => L.checkMove({ movement: move, state, spent, waypoints, gmIds: new Set(["gm"]), ...more });
const s = () => L.freshTurn(1);

test("move up to speed is allowed, one foot over is not", () => {
  assert.equal(check(s(), 0, [w(30)]).ok, true);
  assert.equal(check(s(), 25, [w(5)]).ok, true);
  const r = check(s(), 25, [w(10)]);
  assert.deepEqual([r.ok, r.over, r.remaining], [false, 5, 5]);
});
test("difficult terrain cost counts as measured", () => {
  assert.equal(check(s(), 0, [w(10), w(20), w(10)]).ok, false);
});
test("a dash adds the speed, extra and prone adjust it", () => {
  assert.equal(check({ ...s(), dashes: 1 }, 30, [w(30)]).ok, true);
  assert.equal(check({ ...s(), extra: 10 }, 30, [w(10)]).ok, true);
  assert.equal(check({ ...s(), stood: 15 }, 0, [w(20)]).ok, false);
});
test("teleports, forced movement and GM moves are free", () => {
  assert.equal(check(s(), 30, [w(40, { action: "blink" })]).ok, true);
  assert.equal(check(s(), 30, [w(40, { action: "displace" })]).ok, true);
  assert.equal(L.pathCost([w(10), w(40, { userId: "gm" }), w(5, { action: "displace" })], new Set(["gm"])), 10);
});
test("blocked terrain with infinite cost is rejected", () => {
  assert.equal(check(s(), 0, [w(Infinity)]).ok, false);
});
test("a spent token may still make a zero cost change", () => {
  assert.equal(check(s(), 35, [w(0)]).ok, true);
});
test("speed follows the movement type", () => {
  assert.equal(L.speedFor(move, "climb"), 20);
  assert.equal(L.speedFor(move, "swim"), 30);
  assert.equal(L.speedFor(move, "fly"), 0);
  assert.equal(L.speedFor(move, "crawl"), 30);
});
test("options show only what the character has and has not spent", () => {
  const items = [
    { id: "a", name: "Cunning Action" },
    { id: "b", name: "Action Surge", uses: { max: 1, spent: 0 } },
    { id: "c", name: "Adrenaline Rush", uses: { max: 2, spent: 2 } },
    { id: "d", name: "Longsword" }
  ];
  assert.deepEqual(L.dashOptions(items, s()).map((o) => o.key), ["dash", "item:a"]);
  assert.deepEqual(L.dashOptions(items, { ...s(), action: true }).map((o) => o.key), ["item:a", "item:b"]);
  assert.deepEqual(L.dashOptions(items, { ...s(), action: true, bonus: true }).map((o) => o.key), ["item:b"]);
  assert.deepEqual(L.dashOptions([], { ...s(), action: true }), []);
});
test("plain Dash spends the Action only", () => {
  const n = L.applyDash(s(), { cost: "action" });
  assert.deepEqual([n.action, n.bonus, n.dashes], [true, false, 1]);
});
test("attacks mark the Action, off turn they mark the Reaction", () => {
  const on = L.applyUse(s(), { activation: "action", isAttack: true, myTurn: true });
  assert.deepEqual([on.action, on.attack, on.reaction], [true, true, false]);
  const off = L.applyUse(s(), { activation: "action", isAttack: true, myTurn: false });
  assert.deepEqual([off.action, off.reaction], [false, true]);
  assert.equal(L.applyUse(s(), { activation: "minute", myTurn: true }), null);
  const cleared = L.resetSlot(on, "action");
  assert.deepEqual([cleared.action, cleared.attack], [false, false]);
});
test("marks last until the creature's own next turn", () => {
  const used = { ...s(), reaction: true };
  assert.equal(L.turnState(used).reaction, true);
  assert.equal(L.startTurn(used, 2).reaction, false);
  assert.equal(L.startTurn(used, 1), null);
});
test("a reaction used before the first turn clears when that turn starts", () => {
  const early = L.applyUse(L.turnState(undefined), { activation: "reaction", myTurn: false });
  assert.equal(L.startTurn(early, 1).reaction, false);
});
test("undo covers only your own moves made since the last deed", () => {
  const history = [{ movementId: "m1", userId: "p" }, { movementId: "m2", userId: "p" }];
  assert.equal(L.undoable(s(), history, "p"), "m2");
  const sealed = L.seal(s(), history);
  assert.equal(L.undoable(sealed, history, "p"), null);
  assert.equal(L.undoable(sealed, [...history, { movementId: "m3", userId: "p" }], "p"), "m3");
  assert.equal(L.undoable(s(), [{ movementId: "g", userId: "gm" }], "p"), null);
});

test("standing needs half of walking speed left and a speed above 0", async () => {
  const { standCheck, freshTurn } = await import("../scripts/logic.js");
  const move = { walk: 30 };
  assert.equal(standCheck(move, freshTurn(1), 15).ok, true);
  assert.deepEqual(standCheck(move, freshTurn(1), 20), { ok: false, speed: 30, cost: 15, remaining: 10 });
  assert.equal(standCheck({ walk: 25 }, freshTurn(1), 13).ok, true); // 12 needed, 12 left
  assert.equal(standCheck({ walk: 0 }, freshTurn(1), 0).ok, false);
  assert.equal(standCheck(move, { ...freshTurn(1), dashes: 1 }, 20).ok, true);
});
