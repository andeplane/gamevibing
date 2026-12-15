// Reference transport for short predecoded phrases. No globals, downloads or auto-play.
// Each section has {id, bodyFrames, sampleRate, buffers, next}. Each next lists legal IDs.
export function phrasePicker(sections, seed = 1) {
  const graph = new Map(sections.map(s => [s.id, s.next]));
  if (!graph.size || graph.size !== sections.length || !Number.isInteger(seed))
    throw Error('Provide unique phrases and an integer seed');
  for (const [id, next] of graph) {
    if (typeof id !== 'string' || !id || !Array.isArray(next) || !next.length ||
        next.some(n => !graph.has(n)) || new Set(next).size !== next.length)
      throw Error('Invalid successors for ' + id);
  }
  // Mix the seed before the first draw so adjacent visit numbers can change the opening.
  let state = seed >>> 0;
  return function pick(history) {
    const last = history.at(-1);
    const legal = history.length ? graph.get(last) : [...graph.keys()];
    if (!legal) throw Error('Unknown predecessor ' + last);
    // Relax the oldest preference first. Never invent an unscored transition.
    let options = legal;
    for (const prior of [...history].reverse()) {
      const fresh = options.filter(id => id !== prior);
      if (fresh.length) options = fresh;
    }
    state = (state + 0x9e3779b9) >>> 0;
    let z = Math.imul(state ^ (state >>> 16), 0x85ebca6b);
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35);
    return options[Math.floor(((z ^ (z >>> 16)) >>> 0) * options.length / 4294967296)];
  };
}

// The example uses a single normalized control (0..1). Replace this with your mix.
export function layers(x) {
  if (!Number.isFinite(x)) throw Error('Invalid intensity');
  const t = Math.max(0, Math.min(1, x));
  const v = t * t * (3 - 2 * t);
  // piano, guitar, strings, cello, celesta
  return [0.88 - 0.62*v, 0.87*(1-v), 0.16 + 0.57*v, 0.23 + 0.71*v, 0.13 + 0.66*4*v*(1-v)];
}

export function createScore({ context, output, sections, seed, history = [], onSchedule = () => {} }) {
  const pick = phrasePicker(sections, seed);
  const index = new Map(sections.map(s => [s.id, s]));
  const n = sections[0].buffers.length;
  if (!n || output.context !== context || history.some(id => !index.has(id)))
    throw Error('Check output, layer count and history');
  for (const s of sections) {
    const b = s.buffers[0];
    if (!(s.sampleRate > 0) || !Number.isSafeInteger(s.bodyFrames) || s.bodyFrames < s.sampleRate ||
        s.buffers.length !== n || s.buffers.some(a => a.length !== b.length ||
          a.numberOfChannels !== b.numberOfChannels || a.sampleRate !== s.sampleRate ||
          a.length < s.bodyFrames))
      throw Error('Unaligned stems or body shorter than one second in ' + s.id);
  }
  // Share one fader per role. Outgoing releases also follow the current mix.
  const faders = sections[0].buffers.map(() => {
    const g = context.createGain();
    g.gain.value = 0;
    g.connect(output);
    return g;
  });
  const voices = new Set();
  const recent = history.slice(-2);
  let next, timer, disposed = false;
  function setLevels(levels, seconds = 0.6) {
    if (disposed || levels.length !== n || !Number.isFinite(seconds) || seconds <= 0 ||
        levels.some(x => !Number.isFinite(x) || x < 0 || x > 1)) throw Error('Invalid mix');
    const now = context.currentTime;
    levels.forEach((level, i) => {
      // A new target continues from the current trajectory, even during a reversal.
      faders[i].gain.setTargetAtTime(level, now, seconds / 3);
    });
  }
  function pump() {
    if (disposed || context.state !== 'running') return;
    const now = context.currentTime;
    if (next > now + 0.35) return;
    // After a long stall report the gap and re-anchor once. Do not replay missed phrases.
    const late = next < now + 0.03;
    if (late) next = now + 0.1;
    const id = pick(recent);
    const s = index.get(id);
    const start = next;
    next += s.bodyFrames / s.sampleRate;
    s.buffers.forEach((buffer, i) => {
      const src = context.createBufferSource();
      src.buffer = buffer;
      src.connect(faders[i]);
      voices.add(src);
      src.onended = () => { src.disconnect(); voices.delete(src); };
      src.start(start);
    });
    recent.push(id);
    if (recent.length > 2) recent.shift();
    onSchedule({ id, start, next, late });
  }
  function start(levels) {
    if (disposed || timer !== undefined || context.state !== 'running')
      throw Error('Resume the shared context before starting a fresh score');
    setLevels(levels, 0.08);
    next = context.currentTime + 0.1;
    timer = setInterval(pump, 60);
    pump();
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    clearInterval(timer);
    for (const src of voices) { src.onended = null; src.stop(); src.disconnect(); }
    voices.clear();
    for (const g of faders) g.disconnect();
  }
  return { start, setLevels, dispose };
}
