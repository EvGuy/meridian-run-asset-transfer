/** The title page shown before the first screen of every challenge. Pure logic, so node can test it. */
export const COVER_MS = 5000;

/** Sequence types "social" and "caravan" have their own title; everything else is a skill challenge. */
export const coverTitle = (type) => ({ social: "Social Challenge", caravan: "Caravan Challenge" })[String(type ?? "").toLowerCase()] ?? "Skill Challenge";

/** True when a view is the opening screen of a run this client has not yet shown a cover for. */
export const needsCover = (view, seenRunId) => !!view?.runId && view.runId !== seenRunId && !!view.atStart;

/** Two lines, ending in an exclamation: "Skill" over "Challenge!". */
export const coverLines = (title) => { const words = String(title).split(" "); const last = words.pop(); return `<span>${words.join(" ")}</span><span>${last}!</span>`; };

export const coverHtml = (title) => `<div class="mc-frame mc-cover"><div class="mc-stone"><div class="mc-card"><div class="mc-card-in"><div class="mc-cover-title">${coverLines(title)}</div></div></div></div></div>`;
