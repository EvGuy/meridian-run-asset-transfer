import { MODULE_ID, state } from "./state.js";
import * as store from "./store.js";
import * as C from "./controller.js";
import { pickSkill } from "./race.js";
import { ChallengeManager, ChallengeWindow, onSync } from "./ui.js";
import { SAMPLE_CHALLENGE } from "./sample-challenge.js";
import { TRESCOTT_CHALLENGE } from "./trescott-challenge.js";
import { giveRibbon, registerRibbonUse } from "./ribbon.js";
import * as L from "./library.js";
import { ChallengeStudio, registerContextMenu } from "./studio.js";

Hooks.once("init", () => {
  store.registerSettings();
});

Hooks.once("socketlib.ready", () => {
  state.socket = socketlib.registerModule(MODULE_ID);
  state.socket.register("sync", onSync);
  state.socket.register("castVote", C.castVote);
  state.socket.register("pickSkill", pickSkill);
});

Hooks.once("ready", () => {
  // Load the cover script font early so the first cover does not flash a fallback.
  document.fonts?.load('48px "MC Great Vibes"').catch(() => {});

  let manager = null;
  const openManager = () => {
    if (!game.user.isGM) return ui.notifications.warn("Only a GM can manage challenges.");
    manager ??= new ChallengeManager();
    manager.render({ force: true });
    return manager;
  };
  registerContextMenu();
  registerRibbonUse();
  L.seedBuiltIns().then((made) => { if (made.length) console.log(`${MODULE_ID} | stored built-in challenges:`, made.map((d) => d.name)); }).catch((e) => console.warn(`${MODULE_ID} | could not store built-ins`, e));
  game.modules.get(MODULE_ID).api = {
    openManager,
    start: (id, actors) => C.startChallenge(id, actors),
    startRace: (id, actors) => C.startRace(id, actors),
    giveRibbon,
    openStudio: (ref, opts) => ChallengeStudio.openFor(ref, opts),
    library: L,
    close: () => C.closeAll(),
    store,
    sample: SAMPLE_CHALLENGE,
    trescott: TRESCOTT_CHALLENGE,
    get view() { return state.view; },
    get ctl() { return state.ctl; }
  };
});

// A GM-only "Challenges" button in the Journal sidebar header.
Hooks.on("renderJournalDirectory", (app, html) => {
  if (!game.user.isGM) return;
  const root = html instanceof HTMLElement ? html : html?.[0];
  if (!root || root.querySelector(".mc-open-manager")) return;
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "mc-open-manager";
  btn.innerHTML = `<i class="fa-solid fa-route"></i> Challenges`;
  btn.addEventListener("click", () => game.modules.get(MODULE_ID).api.openManager());
  const host = root.querySelector(".directory-header .header-actions") ?? root.querySelector(".directory-header") ?? root;
  host.append(btn);
});

// Re-send the current view when someone connects mid-challenge.
Hooks.on("userConnected", (user, connected) => {
  if (connected && C.controllerActive()) C.broadcast();
});
