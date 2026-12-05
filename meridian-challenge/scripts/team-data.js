/** Open Bertrude, the second wedding game. Table text mirrors Session 02-01.
    `text`, `passText`, `forcedText` and ending text are shown to everyone, so they hold no spoken lines.
    `speech` is read aloud by the GM and only ever goes on the GM panel. */
const img = (name) => `modules/meridian-challenge/assets/scenes/mimic-${name}.webp`;

export const OPEN_BERTRUDE = {
  id: "open-bertrude",
  type: "race",
  mode: "team",
  category: "skill",
  name: "Open Bertrude",
  target: 3,
  intro: {
    image: img("announce"),
    text: "The hedge wizard drags a barrel onto the lawn and thumps an ornate painted chest on top of it. A blue ribbon is pinned crooked to the lid. Behind the barrel, a handcart waits with its handles already pointing at the road. The lid lifts an inch to show pink gums and not one tooth.",
    speech: [
      { who: "Hedge wizard", line: "Game Two: Open Bertrude! The finest chest in the county, and the prize of the fair. Open him up and he's yours to keep. With my compliments. Please." },
      { who: "Berty", line: "DON'T JUST STAND THERE BREATHING ON ME!" }
    ]
  },
  rounds: [
    { title: "Latch 1: The Brass Clasp", image: img("latch1"), voice: "Berty", dc: 12, need: 2, small: 1,
      skills: ["thf", "slt", "prf", "inv"],
      actions: {
        thf: "Work a pick into the clasp while he thrashes.",
        slt: "Slip two fingers past his gums and flick the catch.",
        prf: "Out-yell him until he runs out of breath.",
        inv: "Find the hinge pin, which everyone else is tugging on the wrong side."
      },
      text: "The first latch is a brass clasp the size of a fist, shaped like a smug little face. The lid rattles up and down with every word. The crowd shuffles closer with pies in hand.",
      speech: [{ who: "Berty", line: "A LOCKPICK?! IS THAT A LOCKPICK?! MY GRANDMOTHER WAS A FIREPLACE POKER AND SHE HAD MORE FINESSE!" }],
      passText: "The clasp pops with a squeak. The wizard thumps the lid with a ladle.",
      forcedText: "The wizard gives the lid a hard thump with a ladle, and the clasp pops anyway.",
      passSpeech: [{ who: "Berty", line: "FINE! ONE! ENJOY YOUR ONE!" }],
      forcedSpeech: [{ who: "Berty", line: "FINE! BUT I'M TELLING EVERYONE YOU CHEATED!" }],
      spit: ["TOO SALTY! WHO RAISED YOU, {name}?!", "BLEAH! {name} TASTES LIKE A BOOT!"] },
    { title: "Latch 2: The Pearl Catch", image: img("latch2"), voice: "Lady Dowager", dc: 13, need: 2, small: 1,
      skills: ["per", "his", "dec", "ins"],
      actions: {
        per: "Compliment the pearls, and her excellent bloodline.",
        his: "Name-drop the kings she claims to have outlived.",
        dec: "Introduce yourself as visiting nobility.",
        ins: "Work out exactly how she wants to be addressed."
      },
      text: "The shouting stops. A plum hat sits on the lid, and a string of pearls drapes over the second latch, a pale catch that looks very expensive. The lid stays perfectly still.",
      speech: [{ who: "Lady Dowager", line: "You may approach. Not that closely. And do mind your elbows." }],
      passText: "The catch lifts. The wizard thumps the lid with a ladle.",
      forcedText: "The wizard thumps the lid with a ladle, and the catch lifts, unwillingly.",
      passSpeech: [{ who: "Lady Dowager", line: "Very well. Do try not to smudge it." }],
      forcedSpeech: [{ who: "Lady Dowager", line: "Oh, very well. But I am noting this." }],
      spit: ["Not a drop of breeding in that one, {name}.", "Dreadful. Notes of wet boot."] },
    { title: "Latch 3: The Butter-Knife Bolt", image: img("latch3"), voice: "The Hinge", dc: 15, need: 2, small: 1,
      skills: ["ins", "ste", "itm", "slt"],
      actions: {
        ins: "Work out which of three bolts he is bluffing about.",
        ste: "Creep around the chest while he pretends to sleep.",
        itm: "Stare down a chest.",
        slt: "Lift the butter knife out of the third bolt before he notices."
      },
      text: "The plum hat is gone. A sackcloth hood hangs over the lid and a butter knife stands upright in the third bolt. The chest does not move at all. The voice seems to come from nowhere.",
      speech: [{ who: "The Hinge", line: "Three bolts. Two are decoys. I'd tell you which, but then we'd both be disappointed." }],
      passText: "The bolt slides. For a moment nobody breathes.",
      forcedText: "The wizard whacks the lid with a ladle, and the bolt slides on its own, very slowly.",
      passSpeech: [{ who: "The Hinge", line: "Huh." }],
      forcedSpeech: [{ who: "The Hinge", line: "Lucky. Sleep lightly." }],
      spit: ["Sweet dreams, {name}. Leave your boots off. They're chewy.", "Mm. Slightly more polite now, {name}."] },
    { title: "Round 4: The Toast", image: img("toast"), voice: "Berty", dc: 14, need: 3, rescue: true,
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
