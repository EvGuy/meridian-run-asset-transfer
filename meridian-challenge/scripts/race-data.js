/** Catch the Boggle. Table text mirrors Session 02-01. Only player-safe text and rule numbers live here. */
const img = (name) => `modules/meridian-challenge/assets/scenes/boggle-${name}.png`;

export const CATCH_THE_BOGGLE = {
  id: "catch-the-boggle",
  type: "race",
  name: "Catch the Boggle",
  target: 3, dc: 13, catchDc: 15,
  rival: "Granny Maud",
  intro: {
    image: img("announce"),
    text: "The hedge wizard climbs onto a table, one boot in a pie. \"Game One: Catch the Boggle!\" A greasy little man in a prize ribbon waves from the cake. \"Sssame winner asss lassst year. Me.\""
  },
  pets: ["sssprout", "dumpling", "buttercup", "muffin", "sssausage", "sssunshine"],
  taunts: [
    "Big sssword, ssslow feet, {pet}.",
    "My dead granny'd have caught me, {pet}, and ssshe had one leg.",
    "I let you win that one, {pet}. My hip'sss acting up.",
    "Ohhh, ssso ssslow. Need a sssnack and a lie-down, {pet}?",
    "Missssed me, {pet}!",
    "Ssso clossse, {pet}. Not really."
  ],
  worries: [
    "Now, now, sssweet pea. Let'sss not do anything hasssty.",
    "Easssy, pumpkin. I'm very old and sssslightly buttered."
  ],
  powers: [
    { leader: 1, name: "Greased Up", text: "He's slicker now. A miss might send you under a table or into the cider tub." },
    { leader: 2, name: "Rift Hopping", text: "He's blinking about. Grab for him and your hand may come out of a stranger's hat." }
  ],
  rounds: [
    { title: "Open Lawn", image: img("round1"), skills: ["ath", "acr", "ste", "prc"],
      text: "Pudding trots across the lawn, loudly complaining about his knees. \"I've ssseen sssoup move fasssster, sssssweet pea.\"",
      loses: "his hat", lossLine: "\"That wasss my good hat, sssweet pea!\"" },
    { title: "Pie Tables", image: img("round2"), skills: ["acr", "slt", "per", "inv"],
      text: "He tiptoes among the pies, sampling each one with the same finger. \"Big talk for sssomeone with custard in their earsss, sssugarplum.\"",
      loses: "his coat" },
    { title: "Dance Floor", image: img("round3"), skills: ["prf", "ath", "dec", "ins"],
      text: "Pudding cuts in on the dancers as an enchanted fiddle speeds up. \"You dance like your bootsss are arguing, ssstring bean.\"",
      loses: "his shirt and boots" },
    { title: "The Cake", image: img("round4"), skills: ["ath", "slt", "ani", "itm"],
      text: "He hugs the top tier. \"One more ssstep and the cake getsss it!\" \"Take your time, sssnickerdoodle. I brought a ssspoon.\"",
      loses: "his trousers" }
  ],
  finalLoss: "The catch takes everything he has left. Only the ribbon survives.",
  endings: {
    player: { image: img("win"), text: "Pudding is held high with only his ribbon and a well-placed pie, still complaining. \"I had a cramp.\"" },
    rival: { image: img("maud"), title: "Granny Maud wins!", text: "Granny holds out her jar. Pudding, down to his ribbon, sighs and climbs in. \"Hello, Maud.\"" }
  }
};

export const RACES = { [CATCH_THE_BOGGLE.id]: CATCH_THE_BOGGLE };
export const SKILL_NAMES = {
  acr: "Acrobatics", ani: "Animal Handling", ath: "Athletics", dec: "Deception", ins: "Insight", itm: "Intimidation",
  inv: "Investigation", per: "Persuasion", prc: "Perception", prf: "Performance", slt: "Sleight of Hand", ste: "Stealth"
};
