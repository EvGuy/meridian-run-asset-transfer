// Lord Trescott social challenge (Session 01-07, Part 2). Text approved by Evan 2026-12-04.
// Shape (never shown to players): Leverage 2 and Trust 1. Status is the wrong currency.
import { ROLL_MODES } from "./engine.js";

const img = (name) => `modules/meridian-challenge/assets/scenes/${name}.webp`;

export const TRESCOTT_CHALLENGE = {
  schemaVersion: 1,
  id: "trescott-deed-on-the-table",
  name: "Lord Trescott: The Deed on the Table",
  type: "social",
  rounds: 3,
  track: { lanes: [{ key: "T", name: "Trust" }, { key: "S", name: "Status" }, { key: "L", name: "Leverage" }], start: { T: 0, S: 0, L: 1 }, threshold: 3 },
  hiddenShape: { L: 2, T: 1 },
  // Final round: shape met is 3 easier, each missing point is 1 harder (both lanes missing is +3).
  rules: { finalDcMetBonus: -3, finalDcPerShortfall: 1 },
  shapeHints: {
    L: "He looks at the crowd every time the paper is named. The paper frightens him, and the town seeing it frightens him more.",
    T: "He fears the paper in a court, not in the road. Make him say it where Walker's pen can hear."
  },
  gmNotes: "Declare to players: 3 rounds, total 3, start T0 / S0 / L1 (the Millstone Deed is on the table). A different PC leads each round; offer Round 3 to Will's player first. Writ offer (once, before Round 3 resolves): handing over the true Trescott Oath-Roll gives Leverage +1 at once; cost is Flag Set 'Trescott Toll'. Insight (free, once per PC): DC 12 and DC 15 give the shape hints. Raise DC here is +2 (the text says +3).",
  outcomeText: {
    full: "The handkerchief comes down from his face and stays down. \"Walker,\" he says. \"Strike the fire-geld from your book. And write that the Millstone is Millcross's.\" Her pen moves slowly enough for the crowd to watch it. He climbs toward the carriage without the stool. It takes him two tries. Cowl studies the sky.",
    partial: "\"The fire-geld is struck,\" he says, and Walker's pen moves. \"The mill, however, will grind Trescott's grain first, until a Crownspire court says otherwise.\" Nobody in the crowd answers. A child holding Cowl's halberd looks up at Cowl.",
    failure: "He doesn't raise his voice. \"Mayor. Your guests are leaving, and Millcross will keep paying what it has always paid.\" The footmen walk to either side of you and touch no one. A footman sets the strongbox on the road. It takes him two tries. Cowl takes his hat off and does not put it back on.",
    crisis: "He turns the handkerchief toward Cowl. \"Mayor. The star.\" Cowl looks at the pin for a long moment, unpins it and hands it up. \"Elected twice,\" he says to no one."
  },
  intro: {
    image: img("trescott-r1-deed"),
    happening: "Lord Trescott has come to Millcross for the writ case you went into the crypt to find. You are carrying the old Millstone Deed instead. In three rounds, use it to settle the Fire-Debt and the Millstone claim.",
    text: "The lord's carriage waits by the church, the horses blanketed. A footman opens the door and Lord Trescott steps down, scented handkerchief at his nose. The whole of Millcross has gathered at the crossroads: Mayor Cowl, and Walker Ysolde with her ledger open. The lord holds out a gloved hand for the case. What you have is a tube with the Millcross star on it.",
    speech: [
      { who: "Lord Trescott", line: "Well? What of the crypt? Where is my writ case?" },
      { who: "Lord Trescott", line: "Hand it to my footman. Walker, you may write that down." }
    ]
  },
  startNodeId: "r1",
  nodes: {
    r1: {
      id: "r1", rollMode: ROLL_MODES.INDIVIDUAL, image: img("trescott-r1-deed"),
      title: "Is it real?",
      happening: "Lord Trescott doubts the Millstone Deed. One of you proves it is real: read the seal and signature, or ask Walker Ysolde to vouch for it.",
      description: "The tube comes out with the Millcross star turned toward him. For a moment nothing happens. Then his hand lowers, and he looks at the seal instead of the case.",
      options: [
        { id: "r1-read", label: "Read the seal and the signature", requiresRoll: true, skill: "his", lane: "L", dc: 12, successNodeId: "r2", failureNodeId: "r2",
          successLine: "You lay out the seal and the signature, and they hold up. Trescott stops calling the deed a rumour, but one proof will not move a lord on its own.", failureLine: "You read the seal, but he waves it off: \"A town clerk's fancy.\" The deed does not move him, and the next try is harder.", critSuccessLine: "You read the earlier lord's signature aloud, line by line. Trescott's eyes leave the paper and go to the crowd, who heard every word.", critFailureLine: "You fumble the reading and a footman slides the tube out of your hands. Cowl \"trips\" over him and it comes back, but you are rattled and worn out.",
          successText: "The seal and the signature hold up.", failureText: "\"A town clerk's fancy.\" The deed does not move him.",
          critSuccessText: "Walker reads the earlier lord's signature aloud for the whole crossroads. His eyes go to the crowd, not the paper.",
          critFailureText: "A footman has the tube until Cowl \"trips\" over him and it comes back.",
          failureTags: ["Raise DC"], critFailureTags: ["Gain Exhaustion (the reader)"], revealsShape: false },
        { id: "r1-walker", label: "Ask Walker Ysolde to vouch for it", requiresRoll: true, skill: "per", lane: "L", dc: 12, successNodeId: "r2", failureNodeId: "r2",
          successLine: "Walker looks at the seal, then at the lord, and nods once. He cannot dismiss her, because she records facts. The doubt is cracked, not gone.", failureLine: "Walker vouches, but he cuts her off: \"You record facts. That is a rumour with a seal.\" The deed stays in doubt, and the next try is harder.", critSuccessLine: "Walker stands and reads the earlier lord's signature aloud for the whole crossroads. His eyes go to the crowd, not the paper.", critFailureLine: "He mocks Walker's word in front of the town, and a footman takes the tube until Cowl \"trips\" over him and it comes back. You are shaken and worn out.",
          successText: "Walker looks at the seal, then at the lord, and nods once.", failureText: "\"You record facts. That is a rumour with a seal.\"",
          critSuccessText: "Walker reads the earlier lord's signature aloud for the whole crossroads. His eyes go to the crowd, not the paper.",
          critFailureText: "A footman has the tube until Cowl \"trips\" over him and it comes back.",
          failureTags: ["Raise DC"], critFailureTags: ["Gain Exhaustion (the reader)"] }
      ]
    },
    r2: {
      id: "r2", rollMode: ROLL_MODES.RALLY, image: img("trescott-r2-crowd"),
      title: "Who stands with you?",
      happening: "The town of Millcross is watching. One of you speaks for the party while his men stare the crowd down: appeal to what the town stands to lose, or flash the Crown charter.",
      description: "The party presents one position behind a lead speaker while his men stare the town down.",
      options: [
        { id: "r2-town", label: "An honest appeal to what the town stands to lose", requiresRoll: true, skill: "per", lane: "T", dc: 13, successNodeId: "r3", failureNodeId: "r3",
          successLine: "You speak plainly about what Millcross stands to lose. The crowd listens and some of it nods. That is a start, and the town needs to hear more of it.", failureLine: "You appeal to the town, but few meet your eye. A few people look at their boots, and Trescott sees it. The next try is harder.", critSuccessLine: "You name every lost mill and empty cart. Cowl takes the star pin off his cloak: \"Elected twice, my lord. Nobody else ran.\" The whole crowd stands with him.", critFailureLine: "Halfway through your appeal, a footman with a stool treads on your foot, and the crowd laughs. It hurts, and the appeal is lost.",
          successText: "The crowd listens, and some of it nods.", failureText: "A few people look at their boots.",
          critSuccessText: "Cowl takes the star pin off his cloak. \"Elected twice, my lord. Nobody else ran.\" The Mayor's seal opens as a Round 3 option.",
          critFailureText: "A footman with a stool treads on the speaker's foot.",
          failureTags: ["Raise DC"], critFailureTags: ["Take Damage 1d4"] },
        { id: "r2-perform", label: "Speak for them as one voice", requiresRoll: true, skill: "prf", lane: "T", dc: 13, successNodeId: "r3", failureNodeId: "r3",
          successLine: "You speak for them as one voice, and the crowd listens and some of it nods. They are with you for now, and more wins will keep them there.", failureLine: "You speak for them, but nobody joins in. A few people look at their boots, and Trescott sees it. The next try is harder.", critSuccessLine: "You give the crowd one voice. Cowl takes the star pin off his cloak: \"Elected twice, my lord. Nobody else ran.\" The whole crossroads stands with him.", critFailureLine: "Halfway through, a footman with a stool treads on your foot, and the crowd laughs. It hurts, and the speech falls apart.",
          successText: "The crowd listens, and some of it nods.", failureText: "A few people look at their boots.",
          critSuccessText: "Cowl takes the star pin off his cloak. \"Elected twice, my lord. Nobody else ran.\" The Mayor's seal opens as a Round 3 option.",
          critFailureText: "A footman with a stool treads on the speaker's foot.",
          failureTags: ["Raise DC"], critFailureTags: ["Take Damage 1d4"] },
        { id: "r2-charter", label: "Flash the Crown charter", requiresRoll: true, skill: "itm", lane: "S", dc: 13, successNodeId: "r3", failureNodeId: "r3",
          successLine: "You hold up the Crown charter and the crowd shifts. He outranks every one of you, and he knows it, but now they are watching him. It helps, and it is not enough alone.", failureLine: "You flash the charter, but he outranks every one of you and says so. The crowd looks at their boots. The next try is harder.", critSuccessLine: "The Crown charter catches the light and the crowd draws breath. Cowl takes the star pin off his cloak: \"Elected twice, my lord. Nobody else ran.\"", critFailureLine: "As you raise the charter, a footman with a stool treads on your foot, and the crowd laughs. It hurts, and the charter looks like a prop.",
          successText: "The crowd shifts. He outranks every one of you, and he knows it.", failureText: "A few people look at their boots.",
          critSuccessText: "Cowl takes the star pin off his cloak. \"Elected twice, my lord. Nobody else ran.\"",
          critFailureText: "A footman with a stool treads on the speaker's foot.",
          failureTags: ["Raise DC"], critFailureTags: ["Take Damage 1d4"] }
      ]
    },
    r3: {
      id: "r3", rollMode: ROLL_MODES.INDIVIDUAL, finalStage: true, image: img("trescott-r3-terms"),
      title: "Terms",
      happening: "Make him say it out loud, in front of the town and Walker's ledger. One of you faces him: hold him to his word, or threaten to report him to Crownspire.",
      description: "One voice against his, in front of the town, until he says it out loud before Walker's ledger.",
      options: [
        { id: "r3-word", label: "Make him keep his word, in front of the town", requiresRoll: true, skill: "per", lane: "T", dc: 14, successNodeId: "end", failureNodeId: "end",
          successLine: "You make him say it where the whole crossroads can hear. It lands, but he is not beaten yet, and more successes will settle it.", failureLine: "You press him, but he says it so quietly that Walker has to lean in. The crowd hears nothing, and it weighs on the next check.", critSuccessLine: "You hold him to his word. He signs in Walker's ledger where everyone can see, the pen moving slowly enough for the crowd to watch.", critFailureLine: "You start your demand and he corrects your grammar mid-sentence, and he is right. The crowd titters, and you are wrung out.",
          successText: "He says it where the whole crossroads can hear.", failureText: "He says it so quietly that Walker has to lean in.",
          critSuccessText: "He signs in Walker's ledger with the pen where everyone can see it.",
          critFailureText: "He corrects the speaker's grammar mid-sentence, and he is right.",
          failureTags: ["Gain Disadvantage (carries into Holt's check)"], critFailureTags: ["Gain Exhaustion"] },
        { id: "r3-report", label: "Threaten to report him to Crownspire", requiresRoll: true, skill: "itm", lane: "L", dc: 15, successNodeId: "end", failureNodeId: "end",
          successLine: "You name Crownspire's courts, and he says it aloud where the whole crossroads can hear. He has given ground, and more successes will finish it.", failureLine: "Your threat lands flat. He says it so quietly that Walker has to lean in, and it weighs on the next check.", critSuccessLine: "You name Crownspire and his eyes go to the ledger and the crowd. He signs where everyone can see, the pen moving slowly.", critFailureLine: "You start your threat and he corrects your grammar mid-sentence, and he is right. The crowd titters, and you are wrung out.",
          successText: "He says it where the whole crossroads can hear. Any Intimidation success is a Reputation Drop in Trescott.", failureText: "He says it so quietly that Walker has to lean in.",
          critSuccessText: "He signs in Walker's ledger with the pen where everyone can see it.",
          critFailureText: "He corrects the speaker's grammar mid-sentence, and he is right.",
          failureTags: ["Gain Disadvantage (carries into Holt's check)"], critFailureTags: ["Gain Exhaustion"] }
      ]
    },
    end: { id: "end", image: img("trescott-r3-terms"), description: "Walker's pen stops. Every result: the party gets the caravan strongbox back, and Will is banished.", options: [] }
  }
};
