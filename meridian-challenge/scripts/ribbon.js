/** Pudding's Prize Ribbon: a one-use Misty Step item given to the winner of Catch the Boggle. */
export const RIBBON_FLAG = "prizeRibbon";
const MODULE = "meridian-challenge";
export const RIBBON_ACTIVITY_ID = "mistyStepRibbon0";

const DESCRIPTION = `<p>A greasy prize ribbon that slips away and puts you somewhere else.</p>
<p><strong>One use.</strong> As a Bonus Action, you teleport up to 30 feet to an unoccupied space you can see. The ribbon is used up.</p>`;

/** Pure: the item data. spellUuid is the Misty Step spell found in a compendium. */
export function ribbonData(spellUuid) {
  const activityId = RIBBON_ACTIVITY_ID; // 16 chars
  return {
    name: "Pudding's Prize Ribbon",
    type: "consumable",
    img: "icons/svg/item-bag.svg",
    system: {
      description: { value: DESCRIPTION },
      type: { value: "trinket" },
      quantity: 1,
      uses: { max: "1", spent: 0, recovery: [], autoDestroy: true },
      activities: {
        [activityId]: {
          _id: activityId,
          type: "cast",
          name: "Misty Step",
          activation: { type: "bonus", value: 1, override: false },
          consumption: { targets: [{ type: "itemUses", target: "", value: "1", scaling: {} }], scaling: { allowed: false }, spellSlot: false },
          spell: { uuid: spellUuid, level: null, properties: [] }
        }
      }
    },
    flags: { [MODULE]: { [RIBBON_FLAG]: true } }
  };
}

/** Pure: which winner ids should get a ribbon, given a lookup of who already holds one. */
export function ribbonRecipients(run, alreadyHolds, awarded = new Set()) {
  return run.winners.filter((id) => !awarded.has(id) && !alreadyHolds(id));
}

async function findMistyStep() {
  // Prefer the 2024 spell list, then any dnd5e spell pack.
  const packs = game.packs.filter((p) => p.documentName === "Item" && p.metadata.system === "dnd5e");
  const order = [...packs.filter((p) => /spells24/.test(p.collection)), ...packs.filter((p) => !/spells24/.test(p.collection))];
  for (const pack of order) {
    const index = await pack.getIndex({ fields: ["type"] });
    const hit = index.find((e) => e.type === "spell" && e.name === "Misty Step");
    if (hit) return hit.uuid;
  }
  return null;
}

const holdsRibbon = (actor) => actor.items.some((i) => i.getFlag(MODULE, RIBBON_FLAG));

/** Runs on the GM client that controls the race. Returns the names that received it. */
export async function awardRibbons(run, party, ctl) {
  ctl.awarded ??= new Set();
  const ids = ribbonRecipients(run, (id) => { const a = game.actors.get(id); return !a || holdsRibbon(a); }, ctl.awarded);
  if (!ids.length) return [];
  const uuid = await findMistyStep();
  const gm = ChatMessage.getWhisperRecipients("GM").map((u) => u.id);
  if (!uuid) {
    await ChatMessage.create({ content: `<p>Meridian Challenge: could not find the Misty Step spell in a dnd5e compendium, so no ribbon was given. Give it with <code>game.modules.get("meridian-challenge").api.giveRibbon(actor)</code> once it is fixed.</p>`, whisper: gm });
    return [];
  }
  const given = [];
  for (const id of ids) {
    const actor = game.actors.get(id);
    ctl.awarded.add(id);
    await actor.createEmbeddedDocuments("Item", [ribbonData(uuid)]);
    given.push(actor.name);
  }
  const esc = foundry.utils.escapeHTML;
  await ChatMessage.create({ content: `<div class="mc-chat"><p><b>${esc(given.join(" and "))}</b> ${given.length > 1 ? "take" : "takes"} Pudding's Prize Ribbon.</p></div>`, speaker: { alias: ctl.race?.name ?? "Catch the Boggle" } });
  return given;
}

/** GM tool: give a ribbon by hand (for example when no compendium was found at the time). */
export async function giveRibbon(actor) {
  if (!game.user.isGM) return ui.notifications.warn("Only a GM can give the ribbon.");
  if (holdsRibbon(actor)) return ui.notifications.info(`${actor.name} already holds a ribbon.`);
  const uuid = await findMistyStep();
  if (!uuid) return ui.notifications.error("Misty Step was not found in a dnd5e compendium.");
  return actor.createEmbeddedDocuments("Item", [ribbonData(uuid)]);
}

/* ---------- using the ribbon (FQ-69) ---------- */

export const CARD_FLAG = "ribbonCard";
export const LAND_FEET = 30;

/** Pure: is a landing point allowed? from/to are {x,y} centres; distanceFeet is the measured path length. */
export function landingCheck({ distanceFeet, occupied }, maxFeet = LAND_FEET) {
  if (occupied) return { ok: false, reason: "That space is taken." };
  if (distanceFeet > maxFeet + 0.01) return { ok: false, reason: `That is ${Math.round(distanceFeet)} ft away; the most is ${maxFeet} ft.` };
  return { ok: true };
}

/** Pure: does this button belong to dnd5e's Consume/Refund pair? */
export function isRefundButton(action = "", label = "") {
  return /consume|refund/i.test(action) || /^\s*(consume|refund) resource\s*$/i.test(label);
}

/** Hide the buttons on a ribbon's chat card, so the one use cannot be handed back. */
export function stripRefundButtons(root) {
  for (const b of root.querySelectorAll("button, a[data-action]")) {
    if (isRefundButton(b.dataset?.action, b.textContent)) b.remove();
  }
}

/** Click-to-land prompt for the player who used the ribbon. Updates their own token only. */
export async function promptLanding(token) {
  if (!token || !canvas?.ready) return null;
  ui.notifications.info(`Click where you land (up to ${LAND_FEET} ft, an empty space you can see). Press Escape to place it by hand.`);
  return new Promise((resolve) => {
    const done = (value) => {
      canvas.stage.off("pointerdown", onClick);
      window.removeEventListener("keydown", onKey, true);
      resolve(value);
    };
    const onKey = (event) => { if (event.key === "Escape") done(null); };
    const onClick = async (event) => {
      const point = canvas.grid.getSnappedPoint(event.getLocalPosition(canvas.stage), { mode: CONST.GRID_SNAPPING_MODES.CENTER });
      const from = token.center;
      const distanceFeet = canvas.grid.measurePath([from, point]).distance;
      const occupied = canvas.tokens.placeables.some((t) => t.id !== token.id && t.bounds.contains(point.x, point.y));
      const check = landingCheck({ distanceFeet, occupied });
      if (!check.ok) { ui.notifications.warn(check.reason); return; }
      try {
        const x = point.x - token.w / 2;
        const y = point.y - token.h / 2;
        // Misty Step is a teleport, so ask for one; a plain update can be turned into a walked move that gets stopped.
        await token.document.update({ x, y }, { teleport: true, animate: false });
        if (Math.abs(token.document.x - x) > 1 || Math.abs(token.document.y - y) > 1) {
          console.warn(`${MODULE} | ribbon landing did not take`, { wanted: { x, y }, now: { x: token.document.x, y: token.document.y } });
          ui.notifications.warn("Your token did not move (something blocked it). Move it by hand.");
        }
      } catch (error) {
        console.error(`${MODULE} | ribbon landing failed`, error);
        ui.notifications.error(`Could not move your token: ${error.message}. Move it by hand.`);
      }
      done(point);
    };
    canvas.stage.on("pointerdown", onClick);
    window.addEventListener("keydown", onKey, true);
  });
}

/** Pure: the cast is the ribbon's when the item is the ribbon or the temporary Misty Step copy dnd5e made for it. */
export function isRibbonCast(item) {
  if (!item) return false;
  if (item.getFlag?.(MODULE, RIBBON_FLAG)) return true;
  const link = item.flags?.dnd5e?.cachedFor;
  return typeof link === "string" && link.includes(`Activity.${RIBBON_ACTIVITY_ID}`);
}

/** Pure: pick the chat message a cast produced (the hook result may be a message, a list, or nothing). */
export function pickCastMessage(resultMessage, recent, activityId, userId) {
  const direct = Array.isArray(resultMessage) ? resultMessage[0] : resultMessage;
  if (direct) return direct;
  return [...recent].reverse().find((m) => m.author?.id === userId && m.flags?.dnd5e?.activity?.id === activityId) ?? null;
}

/** Wire up the use of the ribbon: mark its card, strip its buttons now, then offer the landing prompt. */
export function registerRibbonUse() {
  Hooks.on("dnd5e.postUseActivity", async (activity, _config, results) => {
    if (!isRibbonCast(activity?.item)) return;
    const message = pickCastMessage(results?.message, game.messages.contents.slice(-10), activity.id, game.user.id);
    if (message) {
      try {
        await message.setFlag(MODULE, CARD_FLAG, true);
      } catch (error) {
        console.warn(`${MODULE} | could not mark the ribbon card`, error);
      }
      const el = document.querySelector(`[data-message-id="${message.id}"]`);
      if (el) stripRefundButtons(el);
    } else {
      console.warn(`${MODULE} | ribbon cast found no chat message to clean`);
    }
    const token = activity.actor?.getActiveTokens?.(true)?.[0];
    if (token && token.isOwner) await promptLanding(token);
  });
  const strip = (message, html) => {
    if (!message.getFlag(MODULE, CARD_FLAG)) return;
    stripRefundButtons(html instanceof HTMLElement ? html : html?.[0]);
  };
  Hooks.on("renderChatMessageHTML", strip);
  Hooks.on("renderChatMessage", strip);
}
