// The clerk notices — contextual help copy, in his voice, per game moment.
//
// Design rules (see devlog; do not violate when editing):
//   - diegetic always: he speaks of the blank, the seal, the envelopes —
//     never of buttons, clicks, or screens
//   - `ask` is the deep answer, surfaced when the player explicitly asks the
//     clerk; 2-4 lines, the full explanation for that moment
//   - `idle` lines escalate: the first orients, the second teaches. Shown in
//     order, each at most once per evening, never again once the player acts
//   - the knife is never explained. Discovery is the design; the clerk is
//     complicit-blind, and his refusal is itself the orientation
//   - text only. The voice pipeline stays for greetings; nudges whisper, they
//     do not speak — a hint you can hear is an interruption, a hint you read
//     is a hospitality
//
// Moments map to dock states; `ask` must be answerable in every state the
// player can occupy. Keep lines under ~160 chars where possible — the clerk
// charges by the word, or behaves as if he does.

export const CLERK_NUDGES = {
  entry: {
    ask: 'Two doors, signore. The paper table is for learning the room — no coin, no chain, and the clerk may open every envelope at the close, so you can see what secrecy costs. When the evening ends, the patrons offer the real table, where losing seals never open at all.',
    idle: [
      'The practice table costs nothing. The room does not bite — only the players do.',
    ],
  },

  bid: {
    ask: 'Three numbers live in this room, and men ruin themselves confusing them. The commission is what your patron pays you for winning the lot. The appraisal is my guess at its worth — a guess, nothing more. Your bid is what you write in the dark; and here is the whole secret of the house: the winner pays not his own figure, but the second highest. Write what the object is truly worth to you. The arithmetic rewards exactly that.',
    idle: [
      'The blank awaits a number, signore. Any number — the seal hides it from every eye in this room.',
      'Write what it is worth to you, no more. Overwrite and you overpay; underwrite and the room takes it cheap. Honesty is not a virtue here — it is arithmetic.',
    ],
  },

  prepared: {
    ask: 'Your number is already inside the cipher — written, encrypted, unreadable, and it has not left your hand. Nothing is sent yet. What remains is only to press the seal onto the chain, which cannot be undone. Until that moment you may still tear it up and no one will ever know it existed.',
    idle: [
      'Nothing has been sent. The cipher is yours until you press it into the chain — or tear it up.',
    ],
  },

  sealed: {
    ask: 'Your cipher rests on the table. Now the others write, and the waiting is the game. When four seals lie still — or the time runs out — the lot may be closed, and any hand may call it. To verify your bid is a small ceremony: it proves to you alone that your cipher carries your number. It costs nothing, and it opens nothing for anyone else.',
    idle: [
      'The waiting is the game, signore. When the table is full — or the hourglass dies — the close may be called.',
    ],
  },

  interlude: {
    ask: 'Paper is honest in only one way: it shows everything to whoever dares look. Watch the masks — stillness, hunger, worry — their habits leak what their envelopes hide. When you have seen what you dare see, call the close. As for what else you might dare — the house does not discuss it, signore. And neither do I.',
    idle: [
      'Watch the room before you act. The masks leak what the envelopes hide.',
      'You may call the close whenever you wish. What you do before that is between you and the candles.',
    ],
    knifeRefusal: 'I am the clerk of this house. Some questions I cannot hear.',
  },

  reveal: {
    ask: 'Read it slowly. The winner is the highest seal; the price is the second. What you see is all that exists — the losing numbers are not hidden, they are nowhere. On paper you watched every envelope opened. Here you see the difference between a promise and a proof.',
    idle: [],
  },

  evening: {
    ask: 'The purse is your evening. For each lot: what the patron paid you, less what the lot cost you — and sitting out costs nothing, which is its own lesson. Finish above zero and the patrons renew your commissions. The stairs remember everything, signore. Including what the paper never proved.',
    idle: [],
  },

  spectator: {
    ask: 'Four chairs, all taken — you watch this one. Watching the close teaches what the room is. Or the practice table always keeps a chair for you.',
    idle: [],
  },
};

// moments where a stuck player costs themselves the game — the only places
// idle nudges may fire. reveal/evening/spectator are reading moments; the
// reader sets the pace and the clerk does not hurry a reader.
export const IDLE_NUDGE_MOMENTS = ['entry', 'bid', 'prepared', 'sealed', 'interlude'];
