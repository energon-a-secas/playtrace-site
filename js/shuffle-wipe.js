// The change of game: the stripe bundle crosses the stage at 45 degrees and
// the next game is uncovered behind it. One wipe at a time; starting another
// finishes the one in flight at once, so quick presses are never queued.
const DURATION = 620, EASING = 'cubic-bezier(.62, 0, .3, 1)';
let active = null;

export function finishWipe() { active?.(); }
export function wipe(stage, incoming, outgoing, { reverse = false } = {}) {
  finishWipe();
  const settle = () => { outgoing?.remove(); incoming.inert = false; };
  if (!outgoing || matchMedia('(prefers-reduced-motion: reduce)').matches || !incoming.animate) { settle(); return; }
  const width = stage.clientWidth, height = stage.clientHeight, band = Math.max(150, Math.min(340, width * 0.22));
  const bundle = document.createElement('div');
  bundle.className = 'shuffle-wipe';
  bundle.style.width = `${band}px`;
  stage.append(bundle);
  // x is where the uncovering edge meets the top of the stage; the edge leans
  // back by the stage's height, which is what makes it 45 degrees.
  const from = reverse ? width + height + band : -band, to = reverse ? 0 : width + height;
  const shape = x => reverse ? `polygon(${x}px 0, ${width}px 0, ${width}px ${height}px, ${x - height}px ${height}px)` : `polygon(0 0, ${x}px 0, ${x - height}px ${height}px, 0 ${height}px)`;
  const place = x => `translateX(${reverse ? x - band : x}px) skewX(-45deg)`;
  const timing = { duration: DURATION, easing: EASING, fill: 'both' };
  const moves = [incoming.animate({ clipPath: [shape(from), shape(to)] }, timing), bundle.animate({ transform: [place(from), place(to)] }, timing)];
  incoming.classList.add('is-arriving');
  outgoing.inert = true;
  const done = () => {
    if (active !== done) return;
    active = null;
    for (const move of moves) move.cancel();
    bundle.remove(); incoming.classList.remove('is-arriving'); settle();
  };
  active = done;
  moves[1].finished.then(done, () => {});
}
