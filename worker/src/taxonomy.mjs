const GENRES = [
  ['clicker', /\b(clicker|incremental(?!\s+(?:changes|updates|improvements|builds)\b)|idle game(?!\s+(?:states?|logic|code)\b))\b/gi],
  ['action', /\b(action|shooter|platformer|fighting)\b/gi],
  ['adventure', /\b(adventure|metroidvania|visual novel)\b/gi],
  ['puzzle', /\bpuzzle\b/gi], ['strategy', /\b(strategy|deckbuilder|tower defense|rts)\b/gi],
  ['rpg', /\b(rpg|role[ -]playing|roguelike|roguelite)\b/gi],
  ['simulation', /\b(simulation|simulator|city[ -]builder)\b/gi], ['arcade', /\barcade\b/gi],
];
// Use only an unambiguous store genre; "Indie" and "Casual" do not select a
// gameplay category. Mixed genres remain available as the store's own labels.
export function storeCategory(genres = []) {
  const names = { action:'action', adventure:'adventure', puzzle:'puzzle', strategy:'strategy',
    rpg:'rpg', 'role playing':'rpg', simulation:'simulation', arcade:'arcade', clicker:'clicker', incremental:'clicker' };
  const found = [...new Set(genres.map(value => names[String(value).toLowerCase().replaceAll('-', ' ')]).filter(Boolean))];
  return found.length === 1 ? found[0] : null;
}
// Named genres in a headline, most specific first: a "horror card game" is
// horror, a "roguelike deckbuilder" is a card game.
const HEADLINE_GENRES = [
  ['horror', /\bhorror\b/i],
  ['racing', /\b(?:racing|racer)\b/i],
  ['card-game', /\b(?:deck[ -]?build(?:er|ing)|card (?:game|battler)|tcg|ccg|solitaire)\b/i],
  ['survival', /\b(?:survival|survivors?[ -]?like)\b/i],
  ['platformer', /\bplatformer\b/i],
  ['rpg', /\b(?:rogue[ -]?li[kt]e|j?rpg|arpg|mmorpg|dungeon crawler)\b/i],
  ['strategy', /\b(?:strategy|tower defen[sc]e|rts|chess)\b/i],
  ['puzzle', /\b(?:puzzle|puzzler|sudoku|match[ -]3)\b/i],
  ['action', /\b(?:shooter|fps|shmup|bullet hell|beat[ -]?'?em[ -]?up)\b/i],
  ['simulation', /\b(?:simulator|simulation|tycoon|city[ -]?builder|farming)\b/i],
];
// For projects the source text and the store left as "other". `available` is
// the live category list: a genre that is not in it must never be returned.
export function headlineCategory(headline, available) {
  for (const [id, pattern] of HEADLINE_GENRES) {
    const match = available.has(id) && pattern.exec(headline);
    if (match && !/\b(?:not|no|isn['’]t|without)(?: an?| the)?\s*$/i.test(headline.slice(0, match.index))) return id;
  }
  return null;
}
function affirmative(value, pattern, future = false, historical = false) {
  return value.split(/[.!?;\n]+/).some(sentence => {
    if (future && /\b(soon|coming|will|planned|planning|hope|want|next week|next month)\b/i.test(sentence)) return false;
    if (historical && /\b(19\d\d|20\d\d|years? ago|previous|formerly|old game|used to)\b/i.test(sentence)) return false;
    for (const match of sentence.matchAll(pattern)) {
      const before = sentence.slice(Math.max(0, match.index - 35), match.index);
      if (!/\b(not|no|never|isn't|isn’t|aren't|wasn't|haven't|hasn't|without|won't|can't)\b/i.test(before)) return true;
    }
    return false;
  });
}
export function classifySource(title, body = '') {
  const combined = `${title}\n${body}`;
  const titleGenres = GENRES.filter(([, pattern]) => affirmative(title, pattern)).map(([name]) => name);
  const genres = titleGenres.length ? titleGenres : GENRES.filter(([, pattern]) => affirmative(combined, pattern)).map(([name]) => name);
  const category = genres.includes('clicker') ? 'clicker' : genres.length === 1 ? genres[0] : 'other';
  const demo = /\b(?:demo|playtest)\b[^.!?\n]{0,50}\b(?:out|available|live|released|playable)\b|\b(?:released|launched|published)(?:\s+\w+){0,4}\s+(?:demo|playtest)\b|\bplayable\b|\b(?:play|try) (?:it|the game|my game) now\b|\bplay for free in (?:your|the) browser\b/gi;
  const release = /\b(released|launched|available now)\b|\bfull (?:game|version) is out\b/gi;
  const stage = affirmative(combined, demo, true) ? 'playable' : affirmative(combined, release, true, true) ? 'released' :
    affirmative(combined, /\bprototyp(?:e|ing)\b/gi) ? 'prototype' : affirmative(combined, /\bconcept\b/gi) ? 'concept' : 'unknown';
  const platforms = [
    ['Browser', /\b(browser|webgl|html5|web game)\b/gi], ['PC', /\bpc\b/gi], ['Windows', /\bwindows\b/gi],
    ['macOS', /\b(macos|mac os)\b/gi], ['Linux', /\blinux\b/gi], ['Android', /\bandroid\b/gi],
    ['iOS', /\b(ios|iphone|ipad)\b/gi], ['Mobile', /\bmobile\b/gi],
  ].filter(([, pattern]) => affirmative(combined, pattern, true)).map(([name]) => name);
  return { category, stage, platforms };
}
