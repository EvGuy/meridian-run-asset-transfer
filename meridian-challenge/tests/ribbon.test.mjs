import test from "node:test";
import assert from "node:assert/strict";
import { ribbonData, ribbonRecipients, RIBBON_FLAG, landingCheck, isRefundButton, isRibbonCast, RIBBON_ACTIVITY_ID, pickCastMessage } from "../scripts/ribbon.js";

test("ribbon is a one-use consumable that casts the given spell", () => {
  const d = ribbonData("Compendium.dnd5e.spells.Item.abc");
  assert.equal(d.type, "consumable");
  assert.equal(d.system.uses.max, "1");
  assert.equal(d.system.uses.autoDestroy, true);
  const [a] = Object.values(d.system.activities);
  assert.equal(a.type, "cast");
  assert.equal(a._id.length, 16);
  assert.equal(a.spell.uuid, "Compendium.dnd5e.spells.Item.abc");
  assert.equal(a.activation.type, "bonus");
  assert.equal(a.consumption.targets[0].type, "itemUses");
  assert.equal(d.flags["meridian-challenge"][RIBBON_FLAG], true);
});

test("only winners get one; a rival win gives nothing", () => {
  assert.deepEqual(ribbonRecipients({ winners: ["a"] }, () => false), ["a"]);
  assert.deepEqual(ribbonRecipients({ winners: [] }, () => false), []);
});

test("a tie shares it; holders and already-awarded are skipped", () => {
  assert.deepEqual(ribbonRecipients({ winners: ["a", "b"] }, () => false), ["a", "b"]);
  assert.deepEqual(ribbonRecipients({ winners: ["a", "b"] }, (id) => id === "a"), ["b"]);
  assert.deepEqual(ribbonRecipients({ winners: ["a", "b"] }, () => false, new Set(["b"])), ["a"]);
});

test("landing must be empty and within 30 ft", () => {
  assert.equal(landingCheck({ distanceFeet: 30, occupied: false }).ok, true);
  assert.equal(landingCheck({ distanceFeet: 35, occupied: false }).ok, false);
  assert.equal(landingCheck({ distanceFeet: 10, occupied: true }).ok, false);
});

test("Consume and Refund buttons are recognised, others are not", () => {
  assert.equal(isRefundButton("refundResource", ""), true);
  assert.equal(isRefundButton("", "Consume Resource"), true);
  assert.equal(isRefundButton("rollAttack", "Attack"), false);
});

test("the temporary Misty Step copy is recognised by its cachedFor link", () => {
  assert.equal(isRibbonCast({ flags: { dnd5e: { cachedFor: `.Item.abc123.Activity.${RIBBON_ACTIVITY_ID}` } } }), true);
  assert.equal(isRibbonCast({ flags: { dnd5e: { cachedFor: ".Item.abc123.Activity.otherActivity0000" } } }), false);
  assert.equal(isRibbonCast({ flags: {} }), false);
  assert.equal(isRibbonCast(null), false);
  assert.equal(isRibbonCast({ getFlag: () => true }), true);
});

test("the cast message comes from the hook result or the newest matching message", () => {
  const m = { id: "m1" };
  assert.equal(pickCastMessage(m, [], "x", "u"), m);
  assert.equal(pickCastMessage([m], [], "x", "u"), m);
  const old = { id: "a", author: { id: "u" }, flags: { dnd5e: { activity: { id: "x" } } } };
  const other = { id: "b", author: { id: "z" }, flags: { dnd5e: { activity: { id: "x" } } } };
  assert.equal(pickCastMessage(undefined, [old, other], "x", "u"), old);
  assert.equal(pickCastMessage(undefined, [other], "x", "u"), null);
});
