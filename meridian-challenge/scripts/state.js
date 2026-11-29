export const MODULE_ID = "meridian-challenge";

/** Shared mutable module state. `ctl` exists only on the controlling GM client. */
export const state = {
  lastScene: null,
  cover: { runId: null, until: 0, timer: null }, // title page shown on this client
  socket: null,   // socketlib module socket
  ctl: null,      // { seq, run, party, ui, controllerId }
  view: null,     // last public view broadcast to everyone
  window: null    // the open ChallengeWindow on this client
};
