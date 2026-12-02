// Meridian Perception 1.5.0 (Points of Interest: items are taken, details are investigated)
// Region behavior "Room Perception": first entry by a player character -> secret skill roll -> whisper tiered text.
import "./exits.js";
import "./map-pins.js";
import { openPuzzle, isLocked, registerPuzzleSocket } from "./puzzle.js";
const ID = "meridian-perception";
const pending = new Set();

function parseTiers(raw) {
  let t = raw;
  if (typeof t === "string") { try { t = JSON.parse(t); } catch (e) { t = []; } }
  if (!Array.isArray(t)) t = [];
  return t.map(x => ({ min: Number(x?.min ?? 0), text: String(x?.text ?? "").trim() }))
    .filter(x => x.text && Number.isFinite(x.min))
    .sort((a, b) => a.min - b.min);
}

async function secretRoll(actor, skill) {
  try {
    if (typeof actor.rollSkill === "function") {
      const rolls = await actor.rollSkill({ skill }, { configure: false }, { create: false });
      const total = Array.isArray(rolls) ? rolls[0]?.total : rolls?.total;
      if (Number.isFinite(total)) return total;
    }
  } catch (e) { console.warn(ID, "rollSkill failed, using fallback", e); }
  const mod = actor.system?.skills?.[skill]?.total ?? 0;
  return (await new Roll("1d20 + @m", { m: mod }).evaluate()).total;
}

function recipients(actor) {
  return game.users.filter(u => !u.isGM && actor.testUserPermission(u, "OWNER")).map(u => u.id);
}

/** Runs one behavior for one token. GM client only. Returns a summary object or null. */
async function run(behavior, tokenDoc, { force = false } = {}) {
  const actor = tokenDoc?.actor;
  if (!actor || actor.type !== "character" || !actor.hasPlayerOwner) return null;
  if (tokenDoc.hidden && !force) return null;
  const cfg = behavior.system;
  const tiers = parseTiers(cfg.tiers);
  if (!tiers.length) return null;
  const key = `${behavior.uuid}:${actor.id}`;
  if (pending.has(key)) return null;
  const seen = behavior.getFlag(ID, "seen") ?? [];
  if (cfg.once && !force && seen.includes(actor.id)) return null;
  pending.add(key);
  try {
    if (cfg.once) await behavior.setFlag(ID, "seen", [...new Set([...seen, actor.id])]);
    const skill = cfg.skill || "prc";
    const total = await secretRoll(actor, skill);
    const matched = tiers.filter(t => total >= t.min);
    const lines = cfg.stack ? matched : matched.slice(-1);
    let found = 0;
    try { found = await revealPois(actor, tokenDoc.parent, cfg.roomCode, total); } catch (e) { console.warn(ID, "poi reveal failed", e); }
    const region = behavior.parent;
    const label = cfg.roomCode ? `${cfg.roomCode} ${region?.name ?? ""}`.trim() : (region?.name ?? "Room");
    if (lines.length || found) {
      const to = recipients(actor);
      const whisper = to.length ? to : game.users.filter(u => u.isGM).map(u => u.id);
      await ChatMessage.create({
        speaker: { alias: "You notice" },
        whisper,
        content: `<div class="meridian-perception">${lines.map(l => `<p>${l.text}</p>`).join("")}${found ? `<p><em>Something here is worth a closer look. Look for the green outline.</em></p>` : ""}</div>`,
        flags: { [ID]: { actorId: actor.id, region: region?.uuid } }
      });
    }
    if (cfg.showGM) {
      await ChatMessage.create({
        speaker: { alias: "Room Perception" },
        whisper: game.users.filter(u => u.isGM).map(u => u.id),
        content: `<p><strong>${foundry.utils.escapeHTML(actor.name)}</strong> entered <em>${foundry.utils.escapeHTML(label)}</em>. ${skill.toUpperCase()} <strong>${total}</strong>. ${lines.length ? `Whispered ${lines.length} of ${tiers.length} tiers.${found ? ` Revealed ${found} point(s) of interest.` : ""}` : "Noticed nothing; nothing whispered."}</p>`
      });
    }
    return { actor: actor.name, total, delivered: lines.length, tiers: tiers.length };
  } finally { pending.delete(key); }
}

const fields = foundry.data.fields;
class RoomPerceptionBehavior extends foundry.data.regionBehaviors.RegionBehaviorType {
  static LOCALIZATION_PREFIXES = ["BEHAVIOR.TYPES.meridian-perception.room"];
  static defineSchema() {
    return {
      roomCode: new fields.StringField({ required: false, blank: true, initial: "", label: "Room code", hint: "For your own reference, e.g. 2A." }),
      skill: new fields.StringField({ required: true, blank: false, initial: "prc", label: "Skill", hint: "dnd5e skill key. prc = Perception, inv = Investigation, sur = Survival." }),
      stack: new fields.BooleanField({ initial: true, label: "Stack tiers", hint: "A roll receives every tier at or below its total. Off: only the highest tier." }),
      once: new fields.BooleanField({ initial: true, label: "Once per character", hint: "Each character is whispered only the first time they enter." }),
      showGM: new fields.BooleanField({ initial: true, label: "GM summary", hint: "Whisper the GM who rolled what." }),
      tiers: new fields.JSONField({ initial: [{ min: 1, text: "" }], label: "Tiers", hint: "JSON list: [{\"min\": 12, \"text\": \"What a careful character notices.\"}]. Higher min = harder to notice." })
    };
  }
  static events = { [CONST.REGION_EVENTS.TOKEN_MOVE_IN]: this.#onMoveIn };
  static async #onMoveIn(event) {
    if (!game.user.isActiveGM) return;
    const tokenDoc = event.data?.token;
    if (!tokenDoc) return;
    try { await run(this.parent, tokenDoc); } catch (e) { console.error(ID, e); }
  }
}

Hooks.once("init", () => {
  CONFIG.RegionBehavior.dataModels[`${ID}.room`] = RoomPerceptionBehavior;
  CONFIG.RegionBehavior.typeIcons ??= {};
  CONFIG.RegionBehavior.typeIcons[`${ID}.room`] = "fa-solid fa-eye";
});

function behaviorsOf(region) {
  return region.behaviors.filter(b => b.type === `${ID}.room`);
}


// ---------------------------------------------------------------------------
// Points of Interest. A Region carrying flags.meridian-perception.poi:
// { id, room, name, kind: "detail"|"item", reveal, image, basic, tiers:[{min,text}], seconds, skill }
// Perception total >= reveal (in the room whose roomCode == poi.room) reveals it to that character
// (actor flag "revealed"). The owner sees a red outline, clicks it, reads the basic text, may investigate:
// timer, secret roll, stacked tiers. Result recorded in actor flag "done".
// ---------------------------------------------------------------------------
const poiOf = (region) => region.getFlag(ID, "poi");
const pkey = (scene, poi) => `${scene.id}_${poi.id}`;
const tkey = (scene, region) => `${scene.id}_trap_${region.id}`;

// Eyesight + reach. Players only see an outline when their token has line of sight to it,
// and can only use it from within 2 squares.
function tokenFor(actor) {
  return canvas.tokens.controlled.find(t => t.actor?.id === actor.id) ?? canvas.tokens.placeables.find(t => t.actor?.id === actor.id);
}
function canSee(token, b) {
  if (!token) return false;
  const o = token.center, backend = CONFIG.Canvas.polygonBackends?.sight;
  if (!backend) return true;
  const pts = [[b.x + b.w / 2, b.y + b.h / 2], [b.x + 4, b.y + 4], [b.x + b.w - 4, b.y + 4], [b.x + 4, b.y + b.h - 4], [b.x + b.w - 4, b.y + b.h - 4]];
  return pts.some(([x, y]) => !backend.testCollision(o, { x, y }, { type: "sight", mode: "any" }));
}
function squaresAway(token, b) {
  const g = canvas.grid.size, t = token.bounds ?? { x: token.x, y: token.y, width: token.w, height: token.h };
  const gx = Math.max(0, b.x - (t.x + t.width), t.x - (b.x + b.w)), gy = Math.max(0, b.y - (t.y + t.height), t.y - (b.y + b.h));
  return Math.hypot(gx, gy) / g;
}
const TOO_FAR = "You're too far away. Get within 2 squares of it first.";

async function revealPois(actor, scene, roomCode, total) {
  if (!roomCode || !scene) return 0;
  const cur = actor.getFlag(ID, "revealed") ?? {};
  const add = {}; let n = 0;
  for (const r of scene.regions) {
    const p = poiOf(r), tr = r.getFlag(ID, "trap");
    const src = p ?? (tr?.room ? tr : null);
    if (!src || src.room !== roomCode || total < Number(src.reveal ?? 0)) continue;
    const k = p ? pkey(scene, p) : tkey(scene, r);
    if (cur[k]) continue;
    add[k] = true; n++;
  }
  if (n) await actor.setFlag(ID, "revealed", { ...cur, ...add });
  return n;
}

function regionBounds(region) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const sh of region.shapes) {
    if (sh.type === "rectangle") { x0 = Math.min(x0, sh.x); y0 = Math.min(y0, sh.y); x1 = Math.max(x1, sh.x + sh.width); y1 = Math.max(y1, sh.y + sh.height); }
    else if (sh.type === "polygon") { for (let i = 0; i < sh.points.length; i += 2) { x0 = Math.min(x0, sh.points[i]); x1 = Math.max(x1, sh.points[i]); y0 = Math.min(y0, sh.points[i + 1]); y1 = Math.max(y1, sh.points[i + 1]); } }
    else if (sh.type === "circle" || sh.type === "ellipse") { const rx = sh.radius ?? sh.radiusX, ry = sh.radius ?? sh.radiusY; x0 = Math.min(x0, sh.x - rx); x1 = Math.max(x1, sh.x + rx); y0 = Math.min(y0, sh.y - ry); y1 = Math.max(y1, sh.y + ry); }
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

function myActors() {
  return canvas.tokens.placeables.filter(t => t.isOwner && t.actor?.type === "character").map(t => t.actor)
    .filter((a, i, arr) => arr.indexOf(a) === i);
}

function imageHtml(region, poi) {
  if (poi.image) return `<img src="${poi.image}" style="display:block;margin:0 auto;width:60%;max-height:38vh;object-fit:contain;border:1px solid #555;border-radius:4px">`;
  const sc = region.parent, bg = sc?.background?.src, b = regionBounds(region);
  if (!bg || !(b.w > 0)) return "";
  const pad = Math.max(b.w, b.h) * 0.6, rx = b.x - pad, ry = b.y - pad, rw = b.w + 2 * pad, rh = b.h + 2 * pad;
  const R = sc.dimensions.sceneRect, W = R.width, H = R.height;
  const px = Math.min(Math.max(rx - R.x, 0), W - rw), py = Math.min(Math.max(ry - R.y, 0), H - rh);
  return `<div style="width:60%;aspect-ratio:${rw}/${rh};max-height:38vh;margin:0 auto;border:1px solid #555;border-radius:4px;background-image:url('${bg}');background-repeat:no-repeat;background-size:${(W / rw) * 100}% ${(H / rh) * 100}%;background-position:${(px / Math.max(W - rw, 1)) * 100}% ${(py / Math.max(H - rh, 1)) * 100}%"></div>`;
}

async function countdownPoi(poi, img, seconds) {
  let state = "run";
  const dlg = new foundry.applications.api.DialogV2({
    window: { title: poi.name, icon: "fa-solid fa-magnifying-glass" },
    position: { width: 520 },
    content: `<div style="text-align:center">${img}<p class="mpoi-count" style="font-size:2.6em;margin:0.2em 0">${seconds}</p><progress class="mpoi-bar" max="${seconds}" value="0" style="width:100%"></progress><p style="opacity:.7">You study it closely.</p></div>`,
    buttons: [{ action: "done", label: "Done early", default: true, callback: () => { state = "early"; } }],
    rejectClose: false
  });
  await dlg.render({ force: true });
  let left = seconds;
  await new Promise((resolve) => {
    const iv = setInterval(() => {
      if (!dlg.rendered) { if (state === "run") state = "cancel"; clearInterval(iv); resolve(); return; }
      if (state === "early") { clearInterval(iv); resolve(); return; }
      left -= 1;
      const el = dlg.element;
      const c = el?.querySelector(".mpoi-count"); if (c) c.textContent = String(Math.max(left, 0));
      const bar = el?.querySelector(".mpoi-bar"); if (bar) bar.value = seconds - Math.max(left, 0);
      if (left <= 0) { clearInterval(iv); resolve(); }
    }, 1000);
  });
  if (dlg.rendered) await dlg.close();
  return state !== "cancel";
}


// GM-only notes must be authored by a GM: Foundry shows every message to its author.
async function postGmNote(alias, content) {
  const gms = game.users.filter(u => u.isGM).map(u => u.id);
  await ChatMessage.create({ speaker: { alias }, whisper: gms, content });
  return true;
}
async function sendGmNote(alias, content) {
  if (game.user.isGM) return postGmNote(alias, content);
  try { return await socket.executeAsGM("gmNote", alias, content); }
  catch (e) { console.warn(ID, "GM note not delivered (is a GM connected?)", e); return false; }
}

let socket;
function setupSocket() {
  if (socket || typeof socketlib === "undefined") return;
  socket = socketlib.registerModule(ID);
  socket.register("gmNote", postGmNote);
  registerPuzzleSocket(socket);
  socket.register("trapResolve", async (regionUuid, ok) => {
    const region = await fromUuid(regionUuid); if (!region) return false;
    await region.setFlag(ID, "trapState", ok ? "safe" : "sprung");
    if (ok) for (const b of region.behaviors) await b.update({ disabled: true });
    return true;
  });
  socket.register("takeItem", async (actorUuid, regionUuid, names) => {
    const actor = await fromUuid(actorUuid), region = await fromUuid(regionUuid);
    if (!actor || !region) return { ok: false, reason: "missing" };
    if (region.getFlag(ID, "taken")) return { ok: false, reason: "taken" };
    const docs = [];
    for (const n of names) {
      const it = game.items.getName(n);
      if (it) docs.push(it.toObject()); else console.warn(ID, "world item not found", n);
    }
    if (!docs.length) return { ok: false, reason: "noitem" };
    await region.setFlag(ID, "taken", actor.id);
    await actor.createEmbeddedDocuments("Item", docs);
    return { ok: true, names: docs.map(d => d.name) };
  });
}
Hooks.once("socketlib.ready", setupSocket);
Hooks.once("init", setupSocket);
Hooks.once("setup", setupSocket);

const busyPoi = new Set();
async function openPoi(region) {
  const poi = poiOf(region), scene = region.parent;
  if (!poi) return;
  const sel = canvas.tokens.controlled.map(t => t.actor).find(a => a && a.isOwner && a.type === "character");
  const mine = myActors();
  const actor = sel ?? mine.find(a => (a.getFlag(ID, "revealed") ?? {})[pkey(scene, poi)]) ?? mine[0];
  if (!actor) { ui.notifications.warn("Select your character first."); return; }
  const key = pkey(scene, poi), lock = `${actor.id}${key}`;
  if (!game.user.isGM && isLocked(region, poi)) return;
  if (poi.puzzle) {
    if (busyPoi.has(lock)) return;
    busyPoi.add(lock);
    try {
      const img = imageHtml(region, poi), tiers = parseTiers(poi.tiers);
      await openPuzzle(region, actor, {
        key, image: img, socket, tokenFor, squaresAway, bounds: regionBounds,
        tierHtml: (n) => tiers.filter(t => n >= t.min).map(t => `<p>${t.text}</p>`).join(""),
        countdown: () => countdownPoi(poi, img, Number(poi.seconds ?? 20)),
        roll: () => secretRoll(actor, poi.skill || "inv")
      });
      refreshPois();
    } finally { busyPoi.delete(lock); }
    return;
  }
  if (!game.user.isGM) { const tk = tokenFor(actor); if (!tk || squaresAway(tk, regionBounds(region)) > 2) { ui.notifications.warn(TOO_FAR); return; } }
  if (busyPoi.has(lock)) return;
  busyPoi.add(lock);
  try {
    const img = imageHtml(region, poi);
    if (poi.kind === "item") {
      if (region.getFlag(ID, "taken")) { refreshPois(); return; }
      const first = parseTiers(poi.tiers).find(t => t.min <= 1);
      const names = poi.items?.length ? poi.items : [poi.item].filter(Boolean);
      const take = await foundry.applications.api.DialogV2.confirm({
        window: { title: poi.name, icon: "fa-solid fa-hand" }, position: { width: 520 },
        content: `<div>${img}<p style="margin-top:.6em">${poi.basic ?? ""}</p>${first ? `<p>${first.text}</p>` : ""}</div>`,
        yes: { label: "Take it" }, no: { label: "Leave it" }, rejectClose: false
      });
      if (!take) return;
      let res;
      if (game.user.isGM) {
        const docs = names.map(n => game.items.getName(n)?.toObject()).filter(Boolean);
        if (region.getFlag(ID, "taken")) res = { ok: false, reason: "taken" };
        else if (!docs.length) res = { ok: false, reason: "noitem" };
        else { await region.setFlag(ID, "taken", actor.id); await actor.createEmbeddedDocuments("Item", docs); res = { ok: true, names: docs.map(d => d.name) }; }
      } else { try { res = await socket.executeAsGM("takeItem", actor.uuid, region.uuid, names); } catch (e) { console.warn(ID, e); res = { ok: false, reason: "nogm" }; } }
      if (res?.ok) {
        const to = [...new Set([game.user.id, ...game.users.filter(u => u.isGM).map(u => u.id)])];
        await ChatMessage.create({ speaker: { alias: "You take" }, whisper: to, content: `<div class="meridian-perception"><p>${res.names.join(", ")} added to ${foundry.utils.escapeHTML(actor.name)}'s inventory.</p></div>` });
      } else ui.notifications.warn(res?.reason === "taken" ? "Someone already took it." : res?.reason === "nogm" ? "The GM needs to be connected to hand that over." : "That item could not be added.");
      refreshPois();
      return;
    }
    const best = (actor.getFlag(ID, "done") ?? {})[key];
    const secs = Number(poi.seconds ?? 20), all = parseTiers(poi.tiers);
    const asText = (n) => { const m = all.filter(t => n >= t.min); return m.length ? m.map(t => `<p>${t.text}</p>`).join("") : `<p>You found nothing more.</p>`; };
    const DV = foundry.applications.api.DialogV2;
    let go;
    if (best !== undefined) {
      go = await DV.confirm({
        window: { title: poi.name, icon: "fa-solid fa-magnifying-glass" }, position: { width: 520 },
        content: `${img}<p style="margin-top:.6em">${poi.basic ?? ""}</p><hr><p><em>What you found:</em></p>${asText(best)}<p>Look again? Takes about ${secs} seconds. You only keep a new result if it beats your last.</p>`,
        yes: { label: "Investigate again" }, no: { label: "Close" }, rejectClose: false
      });
    } else {
      go = await DV.confirm({
        window: { title: poi.name, icon: "fa-solid fa-magnifying-glass" }, position: { width: 520 },
        content: `<div>${img}<p style="margin-top:.6em">${poi.basic ?? ""}</p></div><p>Investigate it? Takes about ${secs} seconds.</p>`,
        yes: { label: "Investigate" }, no: { label: "Leave it" }, rejectClose: false
      });
    }
    if (!go) return;
    const ok = await countdownPoi(poi, img, secs);
    if (!ok) return;
    const total = await secretRoll(actor, poi.skill || "inv");
    const gms = game.users.filter(u => u.isGM).map(u => u.id);
    const improved = best === undefined || total > best;
    if (improved) {
      await actor.setFlag(ID, "done", { ...(actor.getFlag(ID, "done") ?? {}), [key]: total });
      const text = asText(total);
      const to = [...new Set([game.user.id, ...gms])];
      await ChatMessage.create({ speaker: { alias: `You investigate: ${poi.name}` }, whisper: to, content: `<div class="meridian-perception">${text}</div>` });
      await DV.prompt({ window: { title: poi.name }, position: { width: 520 }, content: `${img}<div style="margin-top:.6em">${text}</div>`, ok: { label: "Close" }, rejectClose: false });
    } else {
      await DV.prompt({ window: { title: poi.name }, position: { width: 520 }, content: `${img}<p style="margin-top:.6em"><em>You look again and notice nothing new. Your earlier findings stand.</em></p>${asText(best)}`, ok: { label: "Close" }, rejectClose: false });
    }
    await sendGmNote("Point of Interest", `<p><strong>${foundry.utils.escapeHTML(actor.name)}</strong> investigated <em>${foundry.utils.escapeHTML(poi.name)}</em>${best !== undefined ? " again" : ""}. Investigation <strong>${total}</strong>${best !== undefined ? ` (best ${Math.max(best, total)})` : ""}. ${all.filter(t => Math.max(best ?? 0, total) >= t.min).length} of ${all.length} tiers.</p>`);
    refreshPois();
  } finally { busyPoi.delete(lock); }
}

async function openTrap(region) {
  const trap = region.getFlag(ID, "trap"), DV = foundry.applications.api.DialogV2;
  if (!trap || region.getFlag(ID, "trapState")) return;
  if (game.user.isGM) {
    await DV.prompt({ window: { title: trap.title ?? region.name, icon: "fa-solid fa-skull" }, position: { width: 520 }, content: `<div>${trap.gm ?? trap.text ?? ""}</div>`, ok: { label: "Close" }, rejectClose: false });
    return;
  }
  const mine = myActors(), scene = region.parent;
  const actor = canvas.tokens.controlled.map(t => t.actor).find(a => a?.isOwner && a.type === "character") ?? mine.find(a => (a.getFlag(ID, "revealed") ?? {})[tkey(scene, region)]) ?? mine[0];
  if (!actor) { ui.notifications.warn("Select your character first."); return; }
  const tk = tokenFor(actor);
  if (!tk || squaresAway(tk, regionBounds(region)) > 2) { ui.notifications.warn(TOO_FAR); return; }
  const lock = `${actor.id}trap${region.id}`; if (busyPoi.has(lock)) return; busyPoi.add(lock);
  try {
    const go = await DV.confirm({ window: { title: trap.name ?? "Something here", icon: "fa-solid fa-triangle-exclamation" }, position: { width: 480 }, content: `<div>${trap.notice ?? ""}</div><p>Try to set it off safely?</p>`, yes: { label: "Set it off safely" }, no: { label: "Leave it" }, rejectClose: false });
    if (!go) return;
    const total = await secretRoll(actor, trap.skill || "slt");
    const ok = total >= Number(trap.dc ?? 13);
    await socket?.executeAsGM("trapResolve", region.uuid, ok);
    await DV.prompt({ window: { title: trap.name ?? "Something here" }, position: { width: 480 }, content: `<div>${ok ? trap.success : trap.failure}</div>`, ok: { label: "Close" }, rejectClose: false });
    await sendGmNote("Trap", `<p><strong>${foundry.utils.escapeHTML(actor.name)}</strong> tried to set off <em>${foundry.utils.escapeHTML(trap.title ?? region.name)}</em> safely: <strong>${total}</strong> vs DC ${trap.dc}. ${ok ? "Safe. Trap disabled." : "FAILED. It goes off; run the trap macro / resolve it."}</p>`);
    refreshPois();
  } finally { busyPoi.delete(lock); }
}

let poiLayer = null, poiTick = null;
function clearPois() {
  if (poiTick) { canvas.app.ticker.remove(poiTick); poiTick = null; }
  if (poiLayer) { poiLayer.destroy({ children: true }); poiLayer = null; }
}
/** Players: a small label on an outline whose character is too far to use it. Same character choice as the click. */
function farLabel(g, b, text) {
  const gs = canvas.grid.size;
  const t = new foundry.canvas.containers.PreciseText(text, new PIXI.TextStyle({
    fontFamily: "Signika", fontSize: Math.round(gs * 0.26), fill: 0xffffff, stroke: 0x000000, strokeThickness: 5, align: "center" }));
  t.anchor.set(0.5, 1);
  t.position.set(b.x + b.w / 2, b.y - 6);
  t.eventMode = "none";
  g.addChild(t);
}
function tooFarFor(actor, b) {
  if (game.user.isGM) return false;
  const tk = actor && tokenFor(actor);
  return !tk || squaresAway(tk, b) > 2;
}

function refreshPois() {
  clearPois();
  const scene = canvas.scene; if (!scene || !canvas.ready) return;
  const isGM = game.user.isGM, actors = myActors(), gfxs = [];
  const sel = canvas.tokens.controlled.map(t => t.actor);
  const area = (r) => { const b = regionBounds(r); return (b.w > 0 ? b.w * b.h : 0); };
  // Largest first so the smallest outline is drawn last, on top, and wins the click.
  const ordered = [...scene.regions].filter(r => poiOf(r)).sort((a, b) => area(b) - area(a));
  for (const region of ordered) {
    const poi = poiOf(region); if (!poi) continue;
    const key = pkey(scene, poi);
    if (region.getFlag(ID, "taken")) continue;
    if (!isGM && isLocked(region, poi)) continue;
    const seen = !!poi.puzzle?.alwaysVisible || actors.some(a => (a.getFlag(ID, "revealed") ?? {})[key]);
    if (!seen && !isGM) continue;
    const b = regionBounds(region); if (!(b.w > 0)) continue;
    if (!isGM && !actors.some(ac => canSee(tokenFor(ac), b))) continue;
    const done = actors.some(a => (a.getFlag(ID, "done") ?? {})[key] !== undefined);
    const g = new PIXI.Graphics();
    const pickPoi = sel.find(x => x && x.isOwner && x.type === "character") ?? actors.find(x => (x.getFlag(ID, "revealed") ?? {})[key]) ?? actors[0];
    const col = done ? 0xd9b84a : 0x3ddc5a, a = (!seen && isGM) ? 0.3 : (done ? 0.6 : 1);
    g.lineStyle(done ? 3 : 5, col, a).beginFill(col, (done ? 0.05 : 0.08) * a).drawRoundedRect(b.x, b.y, b.w, b.h, 10).endFill();
    g.eventMode = "static"; g.cursor = "pointer"; g.hitArea = new PIXI.Rectangle(b.x, b.y, b.w, b.h);
    g.mpoiOpen = () => openPoi(region).catch(e => console.error(ID, e));
    g.on("pointerdown", (ev) => {
      ev.stopPropagation();
      // An exit symbol sitting inside this outline wins the click (the outline would otherwise cover it).
      const exitRegion = globalThis.MeridianExits?.exitAtPoint?.(ev.global);
      if (exitRegion) return globalThis.MeridianExits.openExit(exitRegion);
      g.mpoiOpen();
    });
    if (tooFarFor(pickPoi, b)) farLabel(g, b, "Too far. Move within 2 squares to investigate");
    (poiLayer ??= new PIXI.Container()).addChild(g);
    if (done) g.alpha = a; else gfxs.push([g, a]);
  }
  for (const region of scene.regions) {
    const trap = region.getFlag(ID, "trap"); if (!trap || region.getFlag(ID, "trapState")) continue;
    const b = regionBounds(region); if (!(b.w > 0)) continue;
    const seen = actors.some(a => (a.getFlag(ID, "revealed") ?? {})[tkey(scene, region)]);
    if (!seen && !isGM) continue;
    if (!isGM && !actors.some(ac => canSee(tokenFor(ac), b))) continue;
    const a = (!seen && isGM) ? 0.3 : 1;
    const g = new PIXI.Graphics();
    const pickTrap = sel.find(x => x && x.isOwner && x.type === "character") ?? actors.find(x => (x.getFlag(ID, "revealed") ?? {})[tkey(scene, region)]) ?? actors[0];
    g.lineStyle(5, 0xff2222, a).beginFill(0xff2222, 0.1 * a).drawRoundedRect(b.x, b.y, b.w, b.h, 10).endFill();
    g.eventMode = "static"; g.cursor = "pointer"; g.hitArea = new PIXI.Rectangle(b.x, b.y, b.w, b.h);
    g.mpoiOpen = () => openTrap(region).catch(e => console.error(ID, e));
    g.on("pointerdown", (ev) => {
      ev.stopPropagation();
      const exitRegion = globalThis.MeridianExits?.exitAtPoint?.(ev.global);
      if (exitRegion) return globalThis.MeridianExits.openExit(exitRegion);
      g.mpoiOpen();
    });
    if (tooFarFor(pickTrap, b)) farLabel(g, b, "Too far. Move within 2 squares");
    (poiLayer ??= new PIXI.Container()).addChild(g); gfxs.push([g, a]);
  }
  if (!poiLayer) return;
  poiLayer.eventMode = "passive";
  canvas.interface.addChild(poiLayer);
  let t = 0;
  poiTick = (dt) => { t += dt.deltaTime ?? dt; const pulse = 0.65 + 0.35 * Math.sin(t / 12); for (const [g, a] of gfxs) g.alpha = pulse * a; };
  canvas.app.ticker.add(poiTick);
}
/* A token sitting on an outline (for example the disc) can take the click before the outline does.
 * This stage listener catches a left click the outline never saw and opens the outline under it,
 * smallest outline first. Players only; the GM keeps normal token clicks. */
function stageFallback(ev) {
  if (game.user.isGM || ev.button !== 0 || !poiLayer || poiLayer.destroyed) return;
  const p = poiLayer.toLocal(ev.global);
  const hits = poiLayer.children.filter(g => g.visible && g.hitArea?.contains(p.x, p.y));
  if (!hits.length) return;
  const exitRegion = globalThis.MeridianExits?.exitAtPoint?.(ev.global);
  if (exitRegion) return globalThis.MeridianExits.openExit(exitRegion);
  hits.sort((a, b) => a.hitArea.width * a.hitArea.height - b.hitArea.width * b.hitArea.height);
  hits[0].mpoiOpen?.();
}
Hooks.on("canvasReady", () => { try { canvas.stage.off("pointerdown", stageFallback); canvas.stage.on("pointerdown", stageFallback); } catch (e) { console.warn(ID, e); } });
for (const h of ["canvasReady", "updateActor", "controlToken", "updateRegion", "createRegion", "deleteRegion", "updateToken"]) Hooks.on(h, () => { try { refreshPois(); } catch (e) { console.warn(ID, e); } });
Hooks.on("canvasTearDown", clearPois);

Hooks.once("ready", () => {
  setupSocket();
  game.modules.get(ID).api = {
    /** GM: trigger a region's perception for tokens already inside it. Defaults to controlled tokens. */
    async trigger(region, tokens, { force = true } = {}) {
      const docs = (tokens ?? canvas.tokens.controlled).map(t => t.document ?? t);
      const out = [];
      for (const b of behaviorsOf(region)) for (const t of docs) out.push(await run(b, t, { force }));
      return out;
    },
    /** GM: forget who has been through a region so everyone gets it again. */
    async reset(region) { for (const b of behaviorsOf(region)) await b.unsetFlag(ID, "seen"); return true; },
    async resetScene(scene = canvas.scene) { for (const r of scene.regions) await this.reset(r); return scene.regions.size; },
    parseTiers,
    /** GM: add/replace a point of interest on a region. */
    async setPoi(region, poi) { await region.setFlag(ID, "poi", poi); return poi; },
    /** GM: forget reveals/investigations for every character. */
    async resetPois(scene = canvas.scene) { for (const a of game.actors) { await a.unsetFlag(ID, "revealed"); await a.unsetFlag(ID, "done"); } for (const r of scene?.regions ?? []) await r.unsetFlag(ID, "taken"); await r.unsetFlag(ID, "puzzle"); await r.unsetFlag(ID, "unlocked"); return true; },
    refreshPois
  };
});
