// The career book — the compulsion loop's investment step. The patrons
// remember: name, purse, streaks, every cheat that ever stood against you.
// Pure state + text, no DOM. Persisted in localStorage.

const KEY = 'vickrey-career-v1';

export function loadCareer() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...freshCareer(), ...JSON.parse(raw) };
  } catch (_) { /* corrupted books are rewritten */ }
  return freshCareer();
}

export function saveCareer(career) {
  try { localStorage.setItem(KEY, JSON.stringify(career)); } catch (_) { /* private mode */ }
}

function freshCareer() {
  return {
    name: null,
    purse: 0,
    evenings: 0,
    lotsPlayed: 0,
    lotsWon: 0,
    bestProfit: 0,
    worstLoss: 0,
    cheatsStoodAgainstYou: 0,
    knifeWorked: 0,
    caughtRedHanded: 0,
    accusationsRight: 0,
    accusationsWrong: 0,
    profitableStreak: 0,
    bestStreak: 0,
    sealWins: 0,        // perfect-table wins
    sealLots: 0,
    firstEvening: null,
    lastEvening: null,
  };
}

// Reputation tiers — the stairwells talk in stages. Derived, never stored,
// so the ladder can be retuned without breaking saved books.
export function reputationTier(career) {
  const score = career.evenings * 2 + career.lotsWon + career.sealWins * 2 + career.bestStreak;
  if (career.name == null) return { rank: 0, title: 'an unsigned hand', line: 'The patrons do not know what to call you.' };
  if (score >= 24) return { rank: 4, title: 'a name the house seats by the candle', line: 'The clerk keeps your chair. The rivals ask what you have been playing.' };
  if (score >= 12) return { rank: 3, title: 'a name the patrons ask for', line: 'In the stairwells they argue about your methods. That is what wanting sounds like.' };
  if (score >= 5) return { rank: 2, title: 'a whisper in the stairwells', line: 'One patron mentioned your name twice this week. Attention compounds.' };
  return { rank: 1, title: 'a new hand at the table', line: 'The patrons are watching the way creditors watch: patiently, and entirely.' };
}

// Fold one finished practice evening into the book.
export function recordPracticeEvening(career, series) {
  const next = { ...career };
  const purse = series.purse || 0;
  next.purse += purse;
  next.evenings += 1;
  const won = series.history.filter((e) => e.winnerIndex === 3).length;
  next.lotsPlayed += series.history.length;
  next.lotsWon += won;
  series.history.forEach((e) => {
    if (e.delta > next.bestProfit) next.bestProfit = e.delta;
    if (e.delta < next.worstLoss) next.worstLoss = e.delta;
    (e.unverifiedCheats || []).forEach((cheat) => {
      if (cheat.player) next.knifeWorked += 1;
      else next.cheatsStoodAgainstYou += 1;
    });
    if (e.caughtRedHanded) next.caughtRedHanded += 1;
    if (e.accusationCorrect) next.accusationsRight += 1;
    if (e.accusationWrong) next.accusationsWrong += 1;
  });
  if (purse > 0) {
    next.profitableStreak += 1;
    if (next.profitableStreak > next.bestStreak) next.bestStreak = next.profitableStreak;
  } else {
    next.profitableStreak = 0;
  }
  const today = new Date().toISOString().slice(0, 10);
  if (!next.firstEvening) next.firstEvening = today;
  next.lastEvening = today;
  return next;
}

export function recordSealResult(career, won) {
  const next = { ...career };
  next.sealLots += 1;
  if (won) next.sealWins += 1;
  return next;
}

// The clerk reads the book aloud — a line or two for the entry room so a
// returning player feels remembered before anything else happens.
export function clerkWelcome(career) {
  if (!career.evenings) return null;
  const tier = reputationTier(career);
  const lines = [tier.line];
  if (career.profitableStreak >= 2) lines.push(`${career.profitableStreak} profitable evenings in succession — the stairs are repeating it.`);
  if (career.cheatsStoodAgainstYou > 0) lines.push(`Il Gobbo still owes you an explanation. Several, in fact.`);
  if (career.caughtRedHanded > 0) lines.push(`The clerk has not forgotten the knife. He mentions it less, which is worse.`);
  return lines.join(' ');
}
