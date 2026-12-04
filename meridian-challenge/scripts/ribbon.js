/** Pudding's Prize Ribbon: a one-use Misty Step item given to the winner of Catch the Boggle. */
export const RIBBON_FLAG = "prizeRibbon";
const MODULE = "meridian-challenge";

const DESCRIPTION = `<p>A greasy prize ribbon that slips away and puts you somewhere else.</p>
<p><strong>One use.</strong> As a Bonus Action, you teleport up to 30 feet to an unoccupied space you can see. The ribbon is used up.</p>`;

/** Pure: the item data. spellUuid is the Misty Step spell found in a compendium. */
export function ribbonData(spellUuid) {
  const activityId = "mistyStepRibbon0"; // 16 chars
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
