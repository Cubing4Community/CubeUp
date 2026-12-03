// Practice sessions, kept in this browser only. No DOM here so check.mjs can test it.
// A solve: { ms, penalty: '' | '+2' | 'DNF', scramble, solution, date }.
const KEY = 'cubeup.sessions';
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export const makeSession = (name) => ({ id: uid(), name, created: new Date().toISOString(), solves: [] });

export function loadStore(storage) {
  try {
    const s = JSON.parse((storage ?? globalThis.localStorage).getItem(KEY));
    const ok = Array.isArray(s?.sessions) && s.sessions.length
      && s.sessions.every((x) => typeof x?.id === 'string' && Array.isArray(x.solves))
      && s.sessions.some((x) => x.id === s.current);
    if (ok) return s;
  } catch { /* storage blocked or corrupt: start empty */ }
  const first = makeSession('Session 1');
  return { current: first.id, sessions: [first] };
}

// Returns false when the browser refuses to store (private window, blocked site data).
export function saveStore(store, storage) {
  try { (storage ?? globalThis.localStorage).setItem(KEY, JSON.stringify(store)); return true; } catch { return false; }
}

export function addSession(store, name) {
  const s = makeSession(name);
  store.sessions.push(s);
  store.current = s.id;
}

export function removeSession(store, id) {
  store.sessions = store.sessions.filter((s) => s.id !== id);
  if (!store.sessions.length) store.sessions.push(makeSession('Session 1'));
  if (!store.sessions.some((s) => s.id === store.current)) store.current = store.sessions[0].id;
}

// Time with the +2 added, or Infinity for a DNF.
export const finalMs = (v) => (v.penalty === 'DNF' ? Infinity : v.ms + (v.penalty === '+2' ? 2000 : 0));

// Cube timers cut to hundredths instead of rounding.
const secs = (ms) => (Math.floor(ms / 10) / 100).toFixed(2);

export function fmt(ms) {
  if (ms == null) return '—';
  if (ms === Infinity) return 'DNF';
  const cs = Math.floor(ms / 10);
  const m = Math.floor(cs / 6000);
  const s = ((cs % 6000) / 100).toFixed(2);
  return m ? `${m}:${s.padStart(5, '0')}` : s;
}

const finite = (solves) => solves.map(finalMs).filter(Number.isFinite);
export const best = (solves) => (finite(solves).length ? Math.min(...finite(solves)) : null);
export const mean = (solves) => {
  const t = finite(solves);
  return t.length ? t.reduce((a, b) => a + b, 0) / t.length : null;
};

// Average of the last n: drop the best and the worst, a DNF counts as the worst. Two DNFs make it a DNF.
export function average(solves, n) {
  if (solves.length < n) return null;
  const t = solves.slice(-n).map(finalMs).sort((a, b) => a - b).slice(1, -1);
  return t.includes(Infinity) ? Infinity : t.reduce((a, b) => a + b, 0) / t.length;
}

// ["R","R","U'"] → "R2 U'": merge neighbouring turns of one face and drop ones that cancel.
export function compress(moves) {
  const out = [];
  for (const m of moves) {
    const face = m[0];
    const q = m[1] === "'" ? 3 : m[1] === '2' ? 2 : 1;
    const last = out.at(-1);
    if (last?.face === face) {
      last.q = (last.q + q) % 4;
      if (!last.q) out.pop();
    } else {
      out.push({ face, q });
    }
  }
  return out.map(({ face, q }) => face + ['', '', '2', "'"][q]).join(' ');
}

// Turns in a solution ("R2" is one turn) and turns per second.
export const moveCount = (alg) => alg.split(' ').filter(Boolean).length;
export const tps = (moves, ms) => (ms > 0 ? moves / (ms / 1000) : 0);

const text = (v) => `"${String(v).replaceAll('"', '""')}"`;
// A name starting with = + - @ would run as a formula in a spreadsheet.
const name = (v) => text(/^[=+\-@\t\r]/.test(v) ? `'${v}` : v);

export function toCsv(sessions) {
  const rows = ['session,solve,date,time,penalty,result,moves,tps,scramble,solution,splits'];
  for (const s of sessions) {
    s.solves.forEach((v, i) => {
      const f = finalMs(v);
      rows.push([name(s.name), i + 1, text(v.date), secs(v.ms), text(v.penalty || ''),
        Number.isFinite(f) ? secs(f) : 'DNF', moveCount(v.solution), tps(moveCount(v.solution), v.ms).toFixed(2), text(v.scramble), text(v.solution),
        text((v.splits ?? []).map((x) => `${x.name} ${secs(x.ms)}`).join(' | '))].join(','));
    });
  }
  return `${rows.join('\r\n')}\r\n`;
}
