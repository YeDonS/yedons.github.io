// A round URL can replay a decision, but only an interaction on this device can
// create a recognition observation. Seeing a completed round also closes that
// pair to future first observations.
const prefix = 'junlu.drama.first-view.v1:';
const outcomes = new Set(['same', 'different', 'unsure']);
const volatileEvents = new Map();

function firstEvents() {
  const events = new Map(volatileEvents);
  try {
    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index);
      if (key?.startsWith(prefix)) events.set(key, localStorage.getItem(key));
    }
  } catch { /* A restricted browser can still keep this visit's observations. */ }
  const first = new Map();
  for (const [key, value] of events) {
    if (value !== 'exposed' && !outcomes.has(value)) continue;
    const [encodedPair, time, id] = key.slice(prefix.length).split(':');
    if (!encodedPair || !/^\d{13}$/.test(time) || !id) continue;
    let pair;
    try { pair = decodeURIComponent(encodedPair); } catch { continue; }
    const previous = first.get(pair);
    if (!previous || key < previous.key) first.set(pair, {key, value});
  }
  return first;
}

function remember(pair, outcome) {
  if (typeof pair !== 'string' || !pair || firstEvents().has(pair)) return;
  // Separate keys preserve both events if two tabs answer at once. The first
  // one wins, so a pair contributes at most one response across sessions.
  const eventId = crypto.getRandomValues(new Uint32Array(1))[0].toString(36);
  const key = prefix + encodeURIComponent(pair) + ':' + Date.now() + ':' + eventId;
  try {
    localStorage.setItem(key, outcome);
  } catch {
    volatileEvents.set(key, outcome);
  }
}

export function getObservations() {
  const observations = Object.create(null);
  for (const [id, {value}] of firstEvents()) {
    if (value === 'exposed') continue;
    observations[id] = {same: 0, different: 0, unsure: 0, n: 1, [value]: 1};
  }
  return observations;
}

export function recordFirstJudgment(pair, answer) {
  if (outcomes.has(answer)) remember(pair, answer);
  return getObservations();
}

export function markExposed(pair) {
  remember(pair, 'exposed');
}
