import { test } from "node:test";
import assert from "node:assert/strict";

globalThis.Hooks = { once() {}, on() {} };
const get = (o, p) => p.split(".").reduce((a, k) => a?.[k], o);
const set = (o, p, v) => { const k = p.split("."); const last = k.pop(); k.reduce((a, x) => (a[x] ??= {}), o)[last] = v; };
globalThis.foundry = { utils: { getProperty: get } };
const { unlockAsGM } = await import("../scripts/main.js");

// drawn: Item Piles updates the token copy itself, as it does when the GM views the chest's scene.
function chest({ drawn, linked = false, repairWorks = true, image = "" }) {
  const make = () => ({ flags: { "item-piles": { data: { enabled: true, locked: true, closed: true, openedImage: image } } } });
  const updates = [];
  const actor = make();
  if (!linked) {
    actor.token = { ...make(), update: async (u) => { updates.push(u); if (repairWorks) for (const [k, v] of Object.entries(u)) set(actor.token, k, v); } };
  }
  const write = async (key) => {
    const target = linked ? actor : drawn ? actor.token : null;
    if (target) { target.flags["item-piles"].data.locked = false; if (key === "open") target.flags["item-piles"].data.closed = false; }
  };
  globalThis.fromUuid = async () => actor;
  globalThis.game = { itempiles: { API: { unlockItemPile: () => write("unlock"), openItemPile: () => write("open") } } };
  return { actor, updates };
}
const run = () => unlockAsGM("x", { settle: 0 });

test("GM viewing the chest scene: opens with no repair", async () => {
  const c = chest({ drawn: true });
  assert.equal(await run(), true);
  assert.equal(c.updates.length, 0);
});
test("GM on another scene: token copy is repaired", async () => {
  const c = chest({ drawn: false, image: "open.webp" });
  assert.equal(await run(), true);
  assert.equal(c.updates.length, 1);
  assert.equal(c.updates[0]["delta.flags.item-piles.data.locked"], false);
  assert.equal(c.updates[0]["texture.src"], "open.webp");
});
test("linked chest needs no repair", async () => {
  chest({ drawn: false, linked: true });
  assert.equal(await run(), true);
});
test("repair that does not stick reports failure", async () => {
  chest({ drawn: false, repairWorks: false });
  assert.equal(await run(), false);
});
test("Item Piles throwing still repairs", async () => {
  chest({ drawn: false });
  game.itempiles.API.unlockItemPile = async () => { throw new Error("boom"); };
  assert.equal(await run(), true);
});
test("missing pile reports failure", async () => {
  globalThis.fromUuid = async () => null;
  assert.equal(await run(), false);
});
