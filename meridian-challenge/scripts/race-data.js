/** Catch the Boggle. Table text mirrors Session 02-01. Only player-safe text and rule numbers live here.
    `text` is shown to everyone. `speech` is read aloud by the GM and is only ever put on the GM panel. */
import { OPEN_BERTRUDE } from "./team-data.js";
const img = (name) => `modules/meridian-challenge/assets/scenes/boggle-${name}.webp`;

export const CATCH_THE_BOGGLE = {
  id: "catch-the-boggle",
  type: "race",
  category: "skill",
  name: "Catch the Boggle",
  target: 3, dc: 13, catchDc: 15,
  rival: "Granny Maud",
  quarry: "Pudding",
  prize: "ribbon",
  intro: {
    image: img("announce"),
    happening: "The hedge wizard is hosting a wedding game. Catch Pudding the boggle before Granny Maud does: first to 3 successes wins.",
    text: "The hedge wizard clambers onto a feast table, plants one boot squarely in a pie and announces the first of the wedding games: Catch the Boggle. He nods to his apprentice over by the cake, a wily little boggle named Pudding in a prize ribbon, who gives the crowd a lazy wave. The wizard warns that of all the folk in the world, none are more mischievous than boggles, and Pudding is the worst of the lot. Pudding won this game last year, and he looks very pleased about it.",
    speech: [{ who: "Hedge wizard", line: "Game One: Catch the Boggle!" }, { who: "Hedge wizard", line: "Don't let Pudding fool you. Of all the folk in the world, none are more mischievous than boggles, and he's the worst of the lot." }, { who: "Pudding", line: "Sssame winner asss lassst year. Me." }]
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
    { title: "Open Lawn", image: img("round1"), happening: "Pudding is running across the open lawn. Pick how you chase him.", skills: ["ath", "acr", "ste", "prc"],
      actions: {
        ath: "Put your head down and run him down across the open grass.",
        acr: "Dive, roll and come up right in his path.",
        ste: "Slip behind the garden gnomes and creep up while he's busy complaining.",
        prc: "Spot which way he favors his bad knee, then head him off."
      },
      text: "Pudding trots out across the open lawn, grumbling and clutching his knees as though every step might be his last. He is much quicker than he looks. Guests drag their chairs out of the way, and a few garden gnomes offer the only cover.",
      speech: [{ who: "Pudding", line: "I've ssseen sssoup move fasssster, sssssweet pea." }],
      loses: "his hat", lossLine: "\"That wasss my good hat, sssweet pea!\"" },
    { title: "Pie Tables", image: img("round2"), happening: "He is dodging between the pie tables. Pick how you corner him.", skills: ["acr", "slt", "per", "inv"],
      actions: {
        acr: "Hop across the tables without putting a foot in a pie.",
        slt: "Offer him a pie with one hand and snatch him with the other.",
        per: "Sweet-talk him closer by praising his excellent taste in pie.",
        inv: "Stand back and watch Pudding's movements, waiting for the perfect moment to cut him off."
      },
      text: "The chase spills over to the long tables, where what looks like every pie in the county has been set out. Pudding tiptoes between the dishes, sampling each one with the same finger. One wrong step and someone is going to be wearing dessert.",
      speech: [{ who: "Pudding", line: "Big talk for sssomeone with custard in their earsss, sssugarplum." }],
      loses: "his coat" },
    { title: "Dance Floor", image: img("round3"), happening: "He is cutting in on the dancers. Pick how you get hold of him.", skills: ["prf", "ath", "dec", "ins"],
      actions: {
        prf: "Dance so well that he can't resist cutting in on you.",
        ath: "Shoulder through the dancers and grab him mid-spin.",
        dec: "Act like you've given up, then spin your dance partner straight toward him.",
        ins: "Read his footwork and guess which way he'll twirl next."
      },
      text: "Pudding scampers onto the dance floor and starts cutting in on one couple after another. The enchanted fiddle notices and begins to play faster, and then faster still. Skirts swirl, boots stamp, and somewhere in the middle of it all is one very smug boggle.",
      speech: [{ who: "Pudding", line: "You dance like your bootsss are arguing, ssstring bean." }],
      loses: "his shirt and boots" },
    { title: "The Cake", image: img("round4"), happening: "He is up on top of the wedding cake. Pick how you get him down.", skills: ["ath", "slt", "ani", "itm"],
      actions: {
        ath: "Scramble up after him and pry him off the top tier.",
        slt: "Reach around the cake and pluck him off before he notices.",
        ani: "Coax him down like a nervous goat, with a calm voice and a snack.",
        itm: "Fix him with a hard stare and tell him exactly what happens next."
      },
      text: "Running out of places to go, Pudding scrambles up the wedding cake and wraps both arms around the top tier. The whole thing begins to lean and wobble. The bride's family holds its breath as one greasy foot sinks into the frosting.",
      speech: [{ who: "Pudding", line: "One more ssstep and the cake getsss it!" }, { who: "Pudding", line: "Take your time, sssnickerdoodle. I brought a ssspoon." }],
      loses: "his trousers" }
  ],
  finalLoss: "The catch takes everything he has left. Only the ribbon survives.",
  earlyWinNote: "Early win (caught before Round 4): Pudding tries to shake you off, wriggling out of his shirt and trousers as he twists to get free, but you hold fast. He ends up exactly as in the picture.",
  endings: {
    player: { image: img("win"), text: "The hedge wizard hauls Pudding's arm into the air like a prizefighter's while the crowd cheers. Pudding scowls, down to his ribbon, with the wizard's big floppy hat held firmly out in front.", speech: [{ who: "Pudding", line: "I had a cramp." }] },
    rival: { image: img("maud"), title: "Granny Maud wins!", text: "While everyone else is still catching their breath, Granny Maud strolls up and takes Pudding by one long ear. She leads him off across the fairground, bundled in her shawl with his ribbon pinned to it. He sighs, and doesn't even argue.", speech: [{ who: "Pudding", line: "Hello, Maud." }] }
  }
};

export const RACES = { [CATCH_THE_BOGGLE.id]: CATCH_THE_BOGGLE, [OPEN_BERTRUDE.id]: OPEN_BERTRUDE };
export const SKILL_NAMES = {
  acr: "Acrobatics", ani: "Animal Handling", arc: "Arcana", ath: "Athletics", dec: "Deception", his: "History", ins: "Insight",
  itm: "Intimidation", inv: "Investigation", med: "Medicine", nat: "Nature", per: "Persuasion", prc: "Perception",
  prf: "Performance", rel: "Religion", slt: "Sleight of Hand", ste: "Stealth", sur: "Survival", thf: "Thieves' Tools"
};
