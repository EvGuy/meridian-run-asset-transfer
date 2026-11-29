/**
 * Meridian map pins: on a flagged scene, turn on Foundry's "Toggle Notes Display" for this
 * browser, so map pins show without selecting Journal Notes.
 * Opt in per scene: flags.meridian-perception.showPins = true.
 * Which pins a player may see is unchanged (Foundry's own permissions still apply).
 */
const MOD = "meridian-perception";

async function showPins() {
  if (!canvas?.scene?.flags?.[MOD]?.showPins) return;
  const key = foundry.canvas?.layers?.NotesLayer?.TOGGLE_SETTING ?? "notesDisplayToggle";
  if (!game.settings.get("core", key)) await game.settings.set("core", key, true);
  if (!canvas.notes?.objects) return;
  canvas.notes.objects.visible = true;
  for (const note of canvas.notes.placeables) note.renderFlags?.set({ refresh: true });
  if (ui.controls?.rendered) ui.controls.render();
}

Hooks.on("canvasReady", () => { showPins().catch((e) => console.warn(MOD, "could not show map pins", e)); });
