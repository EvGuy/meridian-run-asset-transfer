/** Open Bertrude, the second wedding game. Table text mirrors Session 02-01.
    `text`, `passText`, `forcedText` and ending text are shown to everyone, so they hold no spoken lines.
    `speech` is read aloud by the GM and only ever goes on the GM panel. */
const img = (name) => `modules/meridian-challenge/assets/scenes/mimic-${name}.webp`;

const PICK = { thf: "Work a pick into the lock, one pin at a time.", slt: "Feel for the pins with bare fingers and no tools." };
const ASSIST = { inv: "Spot which pin is binding and call it out.", slt: "Hold the lock plate steady with nimble fingers.", ath: "Brace the lid so it stops shifting under the picker." };

/** The three voices. The lock rounds cycle through them in order. */
const VOICES = [
  { name: "Berty", image: img("latch1"),
    distract: { prf: "Out-yell him until he runs out of breath.", ani: "Hush him like a startled goose.", ath: "Sit on the lid and let him rant at the barrel.", ins: "Work out what he is really angry about (the draft from the barrel) and sympathize." },
    happening: "Berty is awake and shouting. One of you picks the lock; the rest assist, or keep him busy.",
    text: "The lid rattles up and down with every word, and the brass lock waggles like a loose tooth. The crowd shuffles closer with pies in hand.",
    speech: [{ who: "Berty", line: "A LOCKPICK?! IS THAT A LOCKPICK?! MY GRANDMOTHER WAS A FIREPLACE POKER AND SHE HAD MORE FINESSE!" }],
    againSpeech: [{ who: "Berty", line: "BACK AGAIN?! DO YOU PEOPLE EVER STOP?!" }],
    pinText: "The pin clicks with a squeak.", pinSpeech: [{ who: "Berty", line: "FINE! ONE! ENJOY YOUR ONE!" }],
    missText: "The lid claps shut on the pick and spits it back, slimed.", missSpeech: [{ who: "Berty", line: "TOO SALTY! WHO RAISED YOU, {name}?!" }] },
  { name: "Lady Dowager", image: img("latch2"),
    distract: { per: "Compliment the pearls, and her excellent bloodline.", his: "Name-drop the kings she claims to have outlived.", dec: "Introduce yourself as visiting nobility.", ins: "Work out exactly how she wants to be addressed." },
    happening: "Lady Dowager is awake and wants to be addressed properly. One of you picks; the rest assist, or flatter her.",
    text: "The shouting stops. A plum hat sits on the lid, and a string of pearls drapes over the brass lock. The lid stays perfectly still.",
    speech: [{ who: "Lady Dowager", line: "You may approach. Not that closely. And do mind your elbows." }],
    againSpeech: [{ who: "Lady Dowager", line: "Still here? Persistence is so common." }],
    pinText: "The pin lifts, delicately.", pinSpeech: [{ who: "Lady Dowager", line: "Very well. Do try not to smudge it." }],
    missText: "The pick scrapes, and the lid sniffs it right out of the lock and drops it, slimed.", missSpeech: [{ who: "Lady Dowager", line: "Not a drop of breeding in that one, {name}." }] },
  { name: "The Hinge", image: img("latch3"),
    distract: { ins: "Work out whether he is really asleep, and say so out loud.", ste: "Creep around the chest while he pretends to sleep.", itm: "Stare down a chest.", slt: "Palm the butter knife standing in the lid so he has nothing to point at." },
    happening: "The Hinge is pretending to sleep. One of you picks; the rest assist, or keep him from lunging.",
    text: "The plum hat is gone. A sackcloth hood hangs over the lid and a butter knife stands upright in the wood beside the lock. The chest does not move at all. The voice seems to come from nowhere.",
    speech: [{ who: "The Hinge", line: "Three pins, and I'm only pretending to sleep. Do carry on." }],
    againSpeech: [{ who: "The Hinge", line: "Still pretending. Still watching." }],
    pinText: "The pin slides. For a moment nobody breathes.", pinSpeech: [{ who: "The Hinge", line: "Huh." }],
    missText: "The lid closes over the pick with a soft click and opens a moment later, spitting it out slightly more polite.", missSpeech: [{ who: "The Hinge", line: "Sweet dreams, {name}. Leave your boots off. They're chewy." }] }
];

const TITLES = ["Berty Wakes", "Lady Dowager Wakes", "The Hinge Wakes", "Berty Wakes Again", "Lady Dowager Wakes Again"];
const enc = (role, o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [`${role}:${k}`, v]));

/** One lock round per voice turn: one picker, everyone else assists or distracts. */
const lockRound = (i) => {
  const v = VOICES[i % VOICES.length], again = i >= VOICES.length;
  const actions = { ...enc("pick", PICK), ...enc("assist", ASSIST), ...enc("distract", v.distract) };
  return {
    kind: "lock", voiceIndex: i % VOICES.length, title: TITLES[i], image: v.image, voice: v.name, dc: 13, need: 1,
    skills: Object.keys(actions), actions,
    groups: [
      { role: "pick", label: "Pick the lock (only one of you)", skills: Object.keys(enc("pick", PICK)) },
      { role: "assist", label: "Assist the picker (+1d4 if it works)", skills: Object.keys(enc("assist", ASSIST)) },
      { role: "distract", label: `Distract ${v.name} (advantage if it works)`, skills: Object.keys(enc("distract", v.distract)) }
    ],
    happening: v.happening, text: v.text, speech: again ? v.againSpeech : v.speech
  };
};

export const OPEN_BERTRUDE = {
  id: "open-bertrude",
  type: "race",
  mode: "team",
  category: "skill",
  name: "Open Bertrude",
  target: 3,
  intro: {
    image: img("announce"),
    happening: "The hedge wizard wants rid of Bertrude, a chest that talks. Open his lock together and you keep him.",
    text: "The hedge wizard drags a barrel onto the lawn and thumps an ornate painted chest on top of it. A blue ribbon is pinned crooked to the lid. Behind the barrel, a handcart waits with its handles already pointing at the road. The lid lifts an inch to show pink gums and not one tooth.",
    speech: [
      { who: "Hedge wizard", line: "Game Two: Open Bertrude! The finest chest in the county, and the prize of the fair. Open him up and he's yours to keep. With my compliments. Please." },
      { who: "Hedge wizard", line: "One lock, three pins, one of you with the picks. Fair warning: Bertrude has company. Three voices in the one chest, and whichever is awake minds the picking. Keep them busy and the pick goes easy." },
      { who: "Berty", line: "DON'T JUST STAND THERE BREATHING ON ME!" }
    ]
  },
  lock: {
    pins: 3, pinDcs: [12, 13, 15], assistDc: 13, distractDc: 13, voices: VOICES,
    openText: "The last pin sets, and the lock springs open with a very small, very smug click.",
    openSpeech: [{ who: "Hedge wizard", line: "Ah! Open! Marvelous. Now, nobody lean in." }],
    forcedText: "The wizard thumps the lid with a ladle, and the lock pops on its own, very slowly.",
    forcedSpeech: [{ who: "Hedge wizard", line: "That's the trick. Always the ladle." }]
  },
  rounds: [
    ...[0, 1, 2, 3, 4].map(lockRound),
    { title: "The Toast", image: img("toast"), resultImage: img("rescue"), voice: "Berty", dc: 14, need: 3, rescue: true,
      happening: "Berty has swallowed the groom. Get him out: the party needs 3 successes.",
      skills: ["ath", "thf", "per", "ani"],
      actions: {
        ath: "Haul on the boots like a rope in a tug-of-war.",
        thf: "Pop the inner latch from the outside.",
        per: "Ask Berty nicely, the way he has never once been asked.",
        ani: "Settle his stomach like a bloated cow."
      },
      text: "The lid swings wide on a velvet cushion and one small silver bell. The groom steps up in his good jacket with a glass of cider and a speech, and leans in to take the bell. The lid claps shut. The music stops on a wrong note. Then the chest burps. Two boots stick out of its open mouth, kicking.",
      speech: [
        { who: "Groom (muffled)", line: "Dearly beloved..." },
        { who: "Hedge wizard", line: "Ah. Berty. Not the groom. We talked about the groom." }
      ],
      passText: "The groom pops out like a cork, glass still in hand. Cider drips from his hair. The bride is laughing so hard she has to sit on a pie table.",
      forcedText: "The wizard's ladle lands. The groom shoots out of the chest and across the lawn, and skids to a stop at the feet of the bride's mother. The glass is empty. His jacket is not.",
      passSpeech: [{ who: "Groom", line: "...to have and to hold." }],
      forcedSpeech: [{ who: "Groom", line: "Thank you all for coming." }],
      spit: ["TOO CHEWY, {name}! DO YOU PEOPLE EVER WASH?!", "AND STAY OUT, {name}!"] }
  ],
  endings: {
    final: {
      image: img("out"),
      title: "Berty is thrown out!",
      text: "The bride's mother lifts one finger and points at the road. Every guest turns to look at the chest. The hedge wizard is already behind it with both hands on the lid, pushing the barrel toward the handcart and pressing a rolled paper into the nearest hand.",
      speech: [
        { who: "Hedge wizard", line: "A gift of the house! Priceless! Rare! A certificate of authenticity. No returns. Oh, you've earned him. Mind the handcart, it's loaded." },
        { who: "Berty", line: "NO! AND ANOTHER THING! NO!" }
      ]
    }
  }
};
