// History contains the current cycle in play order. Keep a completed cycle
// until the next draw so even a page reload can avoid repeating its ending.
function cycle(ids, history) {
  if (!Array.isArray(ids) || !ids.length || ids.some(id => typeof id !== 'string' || !id))
    throw Error('Expected a nonempty list of track IDs');
  const tracks = new Set(ids);
  const heard = new Set();
  if (Array.isArray(history)) {
    for (const id of history) {
      if (!tracks.has(id)) continue;
      heard.delete(id);
      heard.add(id);
    }
  }
  return {tracks, heard};
}

export function drawTrack(ids, history = [], random = Math.random) {
  const {tracks, heard} = cycle(ids, history);
  let choices = [...tracks].filter(id => !heard.has(id));
  if (!choices.length) {
    const last = [...heard].at(-1), first = heard.values().next().value;
    // With at least three tracks, also vary the opener between cycles.
    choices = [...tracks].filter(id =>
      (tracks.size === 1 || id !== last) && (tracks.size < 3 || id !== first));
    heard.clear();
  }
  const r = random();
  if (!(r >= 0 && r < 1)) throw Error('Expected a random number in [0, 1)');
  const id = choices[Math.floor(r * choices.length)];
  return {id, history: [...heard, id]};
}

// A manual replay moves that title to the end without refilling a partial bag.
export function rememberTrack(ids, history, id) {
  const {tracks, heard} = cycle(ids, history);
  if (!tracks.has(id)) throw Error('Unknown track');
  if (heard.size === tracks.size) heard.clear();
  heard.delete(id);
  return [...heard, id];
}
