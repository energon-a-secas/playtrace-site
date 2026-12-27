// Games a maker sent to Playtrace have no Reddit post. Their source ID is "pt"
// and ten characters, longer than any Reddit post ID, so the two never collide.
const DIRECT_POST = /^pt[a-z0-9]{10}$/;
export const directPost = id => DIRECT_POST.test(id || '');
export const directGame = id => typeof id === 'string' && id.startsWith('g_') && directPost(id.slice(2));
export const MAKER_SUBMISSION = 'maker-submission';
export const MAKER_NAME = /^[\p{L}\p{N}](?:[\p{L}\p{N} ._'&!-]{0,38}[\p{L}\p{N}.!])$/u;
export const submissionPlatforms = Object.freeze(['Browser', 'Windows', 'macOS', 'Linux', 'Android', 'iOS']);
export const submissionStages = Object.freeze(['concept', 'prototype', 'playable', 'released']);
export const submissionLimits = Object.freeze({ title: [2, 120], summary: [40, 600], aiUse: [10, 400] });
// Accepts a catalogue game or an insights record, whose author is a plain name.
export function makerLabel(game) {
  const name = game?.author?.name ?? game?.author ?? '';
  return directGame(game?.id) ? name : `u/${name}`;
}
