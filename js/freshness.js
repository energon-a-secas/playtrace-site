import { dateLabel } from './collection.js';

// Collection runs hourly. Two quiet days means it has stopped, not that the
// community went silent, so visitors should know newer games may be missing.
export const STALLED_AFTER_MS = 48 * 3600000;
export function stalledNotice(source, now = Date.now()) {
  const last = Date.parse(source?.lastSuccessfulIngestAt);
  if (!Number.isFinite(last) || now - last <= STALLED_AFTER_MS) return '';
  return `Last updated ${dateLabel(source.lastSuccessfulIngestAt)}. Collecting new posts is paused, so newer games may be missing.`;
}
