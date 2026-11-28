/** One voice is awake at a time. It changes when the GM calls a long rest. */
export const VOICES = {
  berty: {
    name: "Berty",
    greet: "WHAT?! WHAT DO YOU WANT NOW?!",
    store: "YOU PUT A WET SOCK IN ME! WHO RAISED YOU?!",
    hold: "OH, I KNOW WHAT THIS IS! AND NOW IT'S MINE!",
    refuse: "NO! AND ANOTHER THING! NO!",
    release: "FINE! TAKE IT! IT WAS GIVING ME GAS!",
    poke: "DO I POKE YOU?! IN THE FACE?! WHILE YOU'RE WORKING?!"
  },
  dowager: {
    name: "Lady Dowager",
    greet: "You may approach. Not that closely.",
    store: "I once held crown jewels. And now... is this cheese?",
    hold: "I know precisely what this is. It stays with me until you learn some manners.",
    refuse: "With posture like that? Certainly not.",
    release: "Very well. Do try not to smudge it.",
    poke: "I have outlived four owners, dear. Poke me again and I shall make it five."
  },
  hinge: {
    name: "The Hinge",
    greet: "Give it a try. It doesn't really matter, as I'll likely swallow you whole as you sleep...",
    store: "Sweet dreams. Leave your boots off. They're chewy.",
    hold: "I'll keep this. We should talk about what it's worth to you.",
    refuse: "No. Sleep lightly.",
    release: "Take it. I know where you keep it.",
    poke: "I have a butter knife and nothing but time."
  }
};

export const voiceId = (v) => (VOICES[v] ? v : "berty");

/** A long rest always brings a different voice. */
export function nextVoice(current, random = Math.random()) {
  const others = Object.keys(VOICES).filter((v) => v !== current);
  return others[Math.floor(random * others.length)];
}

export const line = (voice, kind) => ({ speaker: VOICES[voice].name, text: VOICES[voice][kind] });
