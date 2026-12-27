import { request } from './api.js';
import { validateCatalog } from './collection.js';

// The published file costs no database read. The API answers when the file is
// missing, for example while a new version of the site is going out.
async function fullRecord(id) {
  try {
    const response = await fetch(`/data/games/${id}.json`, { cache: 'no-cache' });
    if (response.ok) return await response.json();
  } catch { /* Ask the API instead. */ }
  return (await request(`/games/${id}`)).games[0];
}
// Fills in a project that came from the browse index, in place, so the list,
// the open dialog and the saved state keep pointing at one record.
export async function completeProject(game, catalog) {
  if (!game.partial) return false;
  const steam = game.steam;
  const full = validateCatalog({ ...catalog, pagination: undefined, games: [await fullRecord(game.id)] }).games[0];
  if (full.id !== game.id) throw new Error('Mismatched project details');
  if (!game.partial) return false;
  // Live store details can arrive first and are newer than the published file.
  Object.assign(game, full, game.steam === steam ? {} : { steam: game.steam });
  delete game.partial;
  return true;
}
