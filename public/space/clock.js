// @ts-check
/* Simulation clock, separate from wall-clock time. sim = base + (wall − wallBase) × rate while playing. */
export function createClock(now = () => Date.now(), perf = () => performance.now()) {
  let base = now(), wallBase = perf(), rate = 1, playing = true;
  const t = () => (playing ? base + (perf() - wallBase) * rate : base);
  const rebase = () => { base = t(); wallBase = perf(); };
  return {
    now: t, get rate() { return rate; }, get playing() { return playing; },
    setRate(r) { rebase(); rate = r; }, play() { if (!playing) { wallBase = perf(); playing = true; } }, pause() { base = t(); playing = false; },
    reset() { base = now(); wallBase = perf(); }, set(ms) { base = ms; wallBase = perf(); },
    offsetFromWall() { return t() - now(); },
  };
}
