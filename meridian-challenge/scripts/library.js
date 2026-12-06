/** Where editable challenges live: one JournalEntry per challenge in the "Challenges" folder, data in
    flags.meridian-challenge.challenge (same pattern as the Recap Studio). Players cannot see them (ownership none). */
import { MODULE_ID } from "./state.js";
import { RACES } from "./race-data.js";
import { normalizeChallenge, freshId } from "./challenge-data.js";

const FLAG = "challenge";
const FOLDER_NAME = "Challenges";

export const allDocs = () => game.journal.filter((j) => j.getFlag(MODULE_ID, FLAG));
/** A stored copy with no "what is happening" lines gets the built-in ones when it is read, so it works even if the one-time store update has not run. Nothing the GM wrote is changed. */
export function withHappening(data) {
  const built = RACES[data.builtinId ?? data.id];
  return (built && addHappening(data, built)) || data;
}
export const dataOf = (doc) => withHappening(normalizeChallenge(doc.getFlag(MODULE_ID, FLAG)));

/** Find a stored challenge by journal id, challenge id or name. */
export function findDoc(ref) {
  if (!ref) return null;
  return game.journal.get(ref)?.getFlag(MODULE_ID, FLAG) ? game.journal.get(ref)
    : allDocs().find((j) => dataOf(j).id === ref) ?? allDocs().find((j) => j.name === ref) ?? null;
}

/** The challenge to play. A stored copy wins; the built-in is the fallback if none was seeded yet. */
export function getChallenge(ref) {
  const doc = findDoc(ref);
  if (doc) return dataOf(doc);
  const built = RACES[ref] ?? Object.values(RACES).find((r) => r.name === ref);
  return built ? normalizeChallenge(structuredClone(built)) : null;
}

let folderPromise = null;
const ensureFolder = () => (folderPromise ??= makeFolder().finally(() => { folderPromise = null; }));
async function makeFolder() {
  return game.folders.find((f) => f.type === "JournalEntry" && f.name === FOLDER_NAME) ?? Folder.create({ name: FOLDER_NAME, type: "JournalEntry" });
}

/** Create (docId null) or update a challenge. The flag is cleared first so removed keys really go away. */
export async function saveChallenge(docId, data) {
  const clean = normalizeChallenge(data);
  const doc = docId ? game.journal.get(docId) : null;
  if (!doc) {
    const taken = allDocs().map((j) => dataOf(j).id);
    if (!clean.id || taken.includes(clean.id)) clean.id = freshId(clean.name, taken);
    const folder = await ensureFolder();
    return JournalEntry.create({
      name: clean.name, folder: folder.id, ownership: { default: 0 },
      flags: { [MODULE_ID]: { [FLAG]: clean } },
      pages: [{ name: "Challenge", type: "text", text: { content: `<p>${foundry.utils.escapeHTML(clean.name)}: open this in the Challenge Studio (Journal sidebar, Challenges button).</p>`, format: 1 } }]
    });
  }
  await doc.unsetFlag(MODULE_ID, FLAG);
  await doc.update({ name: clean.name, [`flags.${MODULE_ID}.${FLAG}`]: clean });
  return doc;
}

export async function removeChallenge(docId) { await game.journal.get(docId)?.delete(); }

export async function duplicateChallenge(docId) {
  const doc = game.journal.get(docId);
  if (!doc) return null;
  const copy = dataOf(doc);
  delete copy.builtinId;
  copy.name = `${copy.name} (copy)`;
  copy.id = "";
  return saveChallenge(null, copy);
}

/** Put the shipped text back on a built-in challenge. */
export async function resetBuiltIn(docId) {
  const doc = game.journal.get(docId);
  const id = doc && (dataOf(doc).builtinId ?? dataOf(doc).id);
  const built = id && RACES[id];
  if (!built) return null;
  return saveChallenge(docId, { ...structuredClone(built), builtinId: id });
}

/** First run only: store the built-in challenges so they can be edited. Never overwrites an existing copy. */
export async function seedBuiltIns() {
  if (!game.user.isGM || game.users.activeGM?.id !== game.user.id) return [];
  const have = new Set(allDocs().map((j) => dataOf(j).builtinId ?? dataOf(j).id));
  const made = [];
  for (const built of Object.values(RACES)) {
    if (have.has(built.id)) {
      // A stored copy made before the built-in gained its lock rules (Open Bertrude 0.8.0) is brought up to date.
      const old = allDocs().find((j) => (dataOf(j).builtinId ?? dataOf(j).id) === built.id);
      if (old && built.lock && !dataOf(old).lock) { made.push(await saveChallenge(old.id, { ...structuredClone(built), builtinId: built.id })); continue; }
      // 0.9.1: add the short "what is happening" lines to a stored copy without touching any text the GM edited.
      const filled = addHappening(dataOf(old), built);
      if (filled) made.push(await saveChallenge(old.id, filled));
      continue;
    }
    made.push(await saveChallenge(null, { ...structuredClone(built), builtinId: built.id }));
  }
  return made;
}

/** Copy the built-in "what is happening" lines onto a stored copy that has none. Matches rounds by title. Returns null when nothing changed. */
export function addHappening(stored, built) {
  const out = structuredClone(stored);
  let changed = false;
  if (!out.intro.happening && built.intro?.happening) { out.intro.happening = built.intro.happening; changed = true; }
  out.rounds.forEach((r, i) => {
    const b = built.rounds?.find((x) => x.title === r.title) ?? null;
    if (!r.happening && b?.happening) { r.happening = b.happening; changed = true; }
  });
  return changed ? out : null;
}
