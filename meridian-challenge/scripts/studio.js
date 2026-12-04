/** Challenge Studio: edit a race or team puzzle in Foundry, then press Play to run it with the existing GM controls.
    Data lives in a journal entry (library.js). The window scrolls; the action bar stays pinned at the bottom. */
import { MODULE_ID } from "./state.js";
import * as L from "./library.js";
import * as C from "./controller.js";
import { RACES } from "./race-data.js";
import { blankChallenge, blankRound, normalizeChallenge, validateChallenge } from "./challenge-data.js";
import { render, collect } from "./studio-form.js";

const { ApplicationV2, DialogV2 } = foundry.applications.api;
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
const FP = () => foundry.applications.apps?.FilePicker?.implementation ?? FilePicker;

export class ChallengeStudio extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "meridian-challenge-studio",
    tag: "div",
    classes: ["mc-studio"],
    window: { title: "Challenge Studio", icon: "fa-solid fa-route", resizable: true },
    position: { width: 820, height: 860 }
  };

  /** `ref` is a journal id, challenge id or name; `mode` makes a new blank one when there is no ref. */
  constructor(ref = null, { mode = "race", ...options } = {}) {
    super(options);
    const doc = ref ? L.findDoc(ref) : null;
    this.docId = doc?.id ?? null;
    this.data = doc ? L.dataOf(doc) : blankChallenge(mode);
    this.open = new Set(["basics", "intro", "round-0"]);
    this.notes = null;
    this.dirty = false;
  }

  static async openFor(ref, opts) {
    if (!game.user.isGM) return ui.notifications.warn("Only a GM can edit challenges.");
    const studio = foundry.applications.instances.get("meridian-challenge-studio");
    if (studio) { await studio.close({ force: true }); }
    const s = new ChallengeStudio(ref, opts);
    await s.render({ force: true });
    return s;
  }

  get title() { return this.dirty ? `Challenge Studio: ${this.data.name} *` : `Challenge Studio: ${this.data.name}`; }

  async _renderHTML() {
    const docs = L.allDocs().map((j) => ({ id: j.id, name: j.name }));
    const builtIn = !!(this.data.builtinId && RACES[this.data.builtinId]);
    return render(this.data, { docs, docId: this.docId, notes: this.notes, open: this.open, builtIn, esc });
  }

  _replaceHTML(result, content) {
    const top = content.querySelector(".ms")?.scrollTop ?? 0;
    content.innerHTML = result;
    const root = content.querySelector(".ms");
    if (root) root.scrollTop = top;
    this.#wire(root);
  }

  #wire(root) {
    root.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-action]");
      if (!b || b.disabled) return;
      ev.preventDefault();
      this.#action(b.dataset.action, Number(b.dataset.i ?? b.closest("[data-i]")?.dataset.i), b);
    });
    root.addEventListener("input", (ev) => {
      this.#markDirty();
      if (ev.target.matches(".ms-pic input")) ev.target.closest(".ms-pic").querySelector("img").src = ev.target.value;
    });
    root.addEventListener("change", (ev) => {
      if (ev.target.name === "pick") return this.#switchTo(ev.target.value || null);
      this.#markDirty();
      if (ev.target.matches("input[data-skill]")) { this.#read(); this.render(); }
    });
    root.addEventListener("toggle", (ev) => {
      const key = ev.target.dataset?.key;
      if (!key) return;
      if (ev.target.open) this.open.add(key); else this.open.delete(key);
    }, true);
  }

  #markDirty() {
    if (this.dirty) return;
    this.dirty = true;
    this.element?.querySelector(".window-title")?.replaceChildren(this.title);
  }

  #read() {
    const root = this.element?.querySelector(".ms");
    if (root) this.data = collect(root, this.data);
    return this.data;
  }

  async #confirmDiscard() {
    if (!this.dirty) return true;
    return DialogV2.confirm({ window: { title: "Unsaved changes" }, content: "<p>You have unsaved changes. Discard them?</p>", yes: { label: "Discard" }, no: { label: "Keep editing" }, rejectClose: false });
  }

  async #switchTo(id, mode) {
    if (!(await this.#confirmDiscard())) return this.render();
    const doc = id ? L.findDoc(id) : null;
    this.docId = doc?.id ?? null;
    this.data = doc ? L.dataOf(doc) : blankChallenge(mode);
    this.open = new Set(["basics", "intro", "round-0"]);
    this.notes = null; this.dirty = false;
    return this.render();
  }

  async #save() {
    const d = normalizeChallenge(this.#read());
    const check = validateChallenge(d);
    this.notes = check;
    if (check.errors.length) { await this.render(); return null; }
    const doc = await L.saveChallenge(this.docId, d);
    this.docId = doc.id;
    this.data = L.dataOf(doc);
    this.dirty = false;
    await this.render();
    return doc;
  }

  async #action(action, i, btn) {
    const d = this.#read();
    const redo = () => { this.#markDirty(); return this.render(); };
    switch (action) {
      case "browse": {
        const input = btn.closest(".ms-pic").querySelector("input[type=text]");
        return new (FP())({ type: "image", current: input.value, callback: (path) => { input.value = path; input.dispatchEvent(new Event("input", { bubbles: true })); } }).render(true);
      }
      case "clearPic": { const input = btn.closest(".ms-pic").querySelector("input[type=text]"); input.value = ""; input.dispatchEvent(new Event("input", { bubbles: true })); return; }
      case "roundAdd": d.rounds.push(blankRound(d.mode)); this.open.add(`round-${d.rounds.length - 1}`); return redo();
      case "roundDel": d.rounds.splice(i, 1); return redo();
      case "roundDup": d.rounds.splice(i + 1, 0, structuredClone(d.rounds[i])); this.open.add(`round-${i + 1}`); return redo();
      case "roundUp": if (i > 0) { [d.rounds[i - 1], d.rounds[i]] = [d.rounds[i], d.rounds[i - 1]]; this.open = new Set([`round-${i - 1}`]); return redo(); } return;
      case "roundDown": if (i < d.rounds.length - 1) { [d.rounds[i + 1], d.rounds[i]] = [d.rounds[i], d.rounds[i + 1]]; this.open = new Set([`round-${i + 1}`]); return redo(); } return;
      case "skillUp": case "skillDown": {
        const sk = d.rounds[i].skills, at = sk.indexOf(btn.dataset.skill), to = action === "skillUp" ? at - 1 : at + 1;
        if (at < 0 || to < 0 || to >= sk.length) return;
        [sk[at], sk[to]] = [sk[to], sk[at]];
        return redo();
      }
      case "powerAdd": d.powers.push({ leader: 1, name: "", text: "" }); return redo();
      case "powerDel": d.powers.splice(i, 1); return redo();
      case "newRace": return this.#switchTo(null, "race");
      case "newTeam": return this.#switchTo(null, "team");
      case "save": { const doc = await this.#save(); if (doc) ui.notifications.info(`Challenge saved: ${doc.name}`); return; }
      case "play": {
        const doc = await this.#save();
        if (!doc) return;
        if (C.controllerActive()) {
          const ok = await DialogV2.confirm({ window: { title: "Replace the running challenge?" }, content: "<p>A challenge is already running. Starting this one closes it for everyone.</p>", yes: { label: "Replace it" }, no: { label: "Cancel" }, rejectClose: false });
          if (!ok) return;
        }
        return C.startRace(doc.id);
      }
      case "dup": {
        if (!this.docId || !(await this.#confirmDiscard())) return;
        const copy = await L.duplicateChallenge(this.docId);
        this.docId = copy.id; this.data = L.dataOf(copy); this.dirty = false; this.notes = null;
        ui.notifications.info(`Duplicated as: ${copy.name}`);
        return this.render();
      }
      case "reset": {
        const ok = await DialogV2.confirm({ window: { title: "Reset to built-in" }, content: `<p>Put the shipped text back on "${esc(d.name)}"? Your edits to it are lost.</p>`, yes: { label: "Reset" }, no: { label: "Cancel" }, rejectClose: false });
        if (!ok) return;
        const doc = await L.resetBuiltIn(this.docId);
        if (!doc) return;
        this.data = L.dataOf(doc); this.dirty = false; this.notes = null;
        return this.render();
      }
      case "del": {
        const ok = await DialogV2.confirm({ window: { title: "Delete challenge" }, content: `<p>Delete "${esc(d.name)}"? This cannot be undone.</p>`, yes: { label: "Delete" }, no: { label: "Cancel" }, rejectClose: false });
        if (!ok) return;
        await L.removeChallenge(this.docId);
        this.docId = null; this.data = blankChallenge(d.mode); this.dirty = false; this.notes = null;
        return this.render();
      }
    }
  }

  async close(options = {}) {
    if (!options.force && this.dirty && !(await DialogV2.confirm({ window: { title: "Close without saving?" }, content: "<p>You have unsaved changes.</p>", yes: { label: "Close anyway" }, no: { label: "Keep editing" }, rejectClose: false }))) return this;
    return super.close(options);
  }
}

/** Journal directory right-click: Open in Challenge Studio. */
export function registerContextMenu() {
  const option = {
    name: "Open in Challenge Studio", icon: '<i class="fa-solid fa-route"></i>',
    condition: (li) => { const el = li instanceof HTMLElement ? li : li[0]; const id = el?.dataset?.entryId ?? el?.dataset?.documentId; return game.user.isGM && !!game.journal.get(id)?.getFlag(MODULE_ID, "challenge"); },
    callback: (li) => { const el = li instanceof HTMLElement ? li : li[0]; ChallengeStudio.openFor(el.dataset.entryId ?? el.dataset.documentId); }
  };
  for (const hook of ["getJournalEntryContextOptions", "getJournalDirectoryEntryContext"]) Hooks.on(hook, (app, options) => { options.push(option); });
}
