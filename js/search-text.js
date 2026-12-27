// The browse index cuts long descriptions short. Their full text is only needed
// to search it, so it is fetched once, when a visitor starts a search.
let texts, completed;
export async function loadSearchText(games) {
  if (completed === games || !games.some(game => game.partial)) return false;
  texts ||= fetch('/data/search-text.json', { cache: 'no-cache' }).then(response => {
    if (!response.ok) throw new Error('Search text is unavailable.');
    return response.json();
  });
  let value;
  try { value = await texts; } catch (error) { texts = undefined; throw error; }
  if (completed === games) return false;
  completed = games;
  for (const game of games) if (game.partial && typeof value[game.id] === 'string') game.summary = value[game.id];
  return true;
}
