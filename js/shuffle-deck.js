// Deals the shuffle: no game comes round again until every game that matches
// the filters has been shown. The trail lets Previous and Next retrace steps.
const matches = (game, filter = {}) => (!filter.genre || game.genre === filter.genre) && (!filter.browser || Boolean(game.browser));

export function createDeck(games, { random = Math.random, seen = [] } = {}) {
  const byId = new Map(games.map(game => [game.id, game]));
  const dealt = new Set(seen.filter(id => byId.has(id)));
  const trail = [];
  let at = -1, reserved = null;
  function place(id) {
    if (trail[at] === id) return;
    if (trail[at + 1] === id) at++;
    else if (at > 0 && trail[at - 1] === id) at--;
    else { trail.splice(at + 1, Infinity, id); at = trail.length - 1; }
  }
  function draw(filter) {
    const ahead = byId.get(trail[at + 1]);
    if (ahead && matches(ahead, filter)) return ahead;
    if (reserved && matches(reserved, filter) && reserved.id !== trail[at] && !dealt.has(reserved.id)) return reserved;
    const pool = games.filter(game => matches(game, filter));
    if (!pool.length) return null;
    let fresh = pool.filter(game => !dealt.has(game.id));
    if (!fresh.length) {
      // A new round: everything is available again except the game on screen.
      for (const game of pool) if (game.id !== trail[at]) dealt.delete(game.id);
      fresh = pool.filter(game => game.id !== trail[at]);
      if (!fresh.length) fresh = pool;
    }
    reserved = fresh[Math.min(fresh.length - 1, Math.floor(random() * fresh.length))];
    return reserved;
  }
  return {
    get current() { return byId.get(trail[at]) || null; },
    get index() { return at; },
    get hasPrevious() { return at > 0; },
    has: id => byId.has(id),
    matching: filter => games.filter(game => matches(game, filter)),
    seen: () => [...dealt],
    show(id) {
      if (!byId.has(id)) return null;
      place(id); dealt.add(id);
      return byId.get(id);
    },
    // The game Next would deal, so its art can be fetched ahead of the press.
    peek: filter => draw(filter),
    next(filter) {
      const game = draw(filter);
      if (!game) return null;
      reserved = null;
      return this.show(game.id);
    },
    previous() {
      if (at <= 0) return null;
      at--;
      return byId.get(trail[at]);
    },
  };
}
