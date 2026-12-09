// Practice room: follows the smart cube through the scramble, times the solve and saves it to a session.
import {
  loadStore, saveStore, addSession, removeSession, fmt, finalMs, average, best, mean, compress, toCsv, moveCount, tps,
} from './sessions.js';
import { SplitTracker } from './splits.js';

const $ = (id) => document.getElementById(id);
const out = $('practice-scramble');
const hint = $('practice-hint');
const clock = $('practice-time');
const stat = $('practice-stat');
const label = $('practice-phase');

// Quarter turns clockwise: U = 1, U2 = 2, U' = 3.
const TURNS = { '': 1, '2': 2, "'": 3 };
const parse = (move) => ({ face: move[0], turns: TURNS[move.slice(1)] ?? 1 });
const write = (face, turns) => face + ['', '', '2', "'"][turns];

// Cube model used to notice when the solve is finished, and the solver for the "shortest fix" hint.
let kpuzzle, solver;
import('https://cdn.cubing.net/v0/js/cubing/puzzles')
  .then(({ cube3x3x3 }) => cube3x3x3.kpuzzle())
  .then((k) => { kpuzzle = k; })
  .catch(console.error);
import('https://cdn.cubing.net/v0/js/cubing/search')
  .then((m) => { solver = m.experimentalSolve3x3x3IgnoringCenters; })
  .catch(console.error);

const WRONG_LIMIT = 7; // more wrong turns than this and we show the shortest way back
const LABELS = { idle: '', scramble: 'Scramble the cube', ready: 'Ready', inspect: 'Inspect', solve: 'Solve', done: 'Solved' };
// virtual.js sets this; the virtual cube arrives already scrambled.
const isVirtual = () => document.body.dataset.cubeMode === 'virtual';

let phase = 'idle'; // idle → scramble (smart cube) or ready (virtual cube) → inspect → solve → done
let text = '';      // the scramble as written
let steps = [];     // the scramble as moves
let step = 0;       // index of the move being done now
let done = 0;       // quarter turns made on the current move so far (0-3)
let extra = [];     // turns off the scramble, merged per face, to be undone first
let wrong = 0;      // turns made since going off the scramble
let offPattern;     // the cube after only the wrong turns; solved again means back on track
let fix = '';       // shortest way back, found once there are more than WRONG_LIMIT wrong turns
let fixId = 0;
// shortcut: opposite faces done in swapped order (L R for R L) count as a mistake.
let pattern, inspectStart, solveStart, penalty, solveMoves, tracker;

function setPhase(p) {
  phase = p;
  clock.dataset.phase = p;
  label.textContent = LABELS[p];
}

// WCA inspection: 15 seconds, +2 when late, DNF after 17.
function lateness(now) {
  const secs = (now - inspectStart) / 1000;
  return secs > 17 ? 'DNF' : secs > 15 ? '+2' : '';
}

function tick() {
  const now = performance.now();
  if (phase === 'inspect') {
    const left = 15 - (now - inspectStart) / 1000;
    clock.textContent = left > 0 ? Math.ceil(left) : lateness(now);
  } else if (phase === 'solve') {
    clock.textContent = fmt(now - solveStart);
    const n = moveCount(compress(solveMoves));
    stat.textContent = `${n} moves · ${tps(n, now - solveStart).toFixed(2)} TPS`;
  } else {
    return;
  }
  requestAnimationFrame(tick);
}

function render() {
  const off = extra.length > 0;
  out.replaceChildren(...steps.map((s, i) => {
    const el = document.createElement('span');
    el.textContent = write(s.face, s.turns);
    let state = 'todo';
    if (i < step) state = 'done';
    else if (i === step && (off || done)) state = s.turns === 2 && done % 2 && !off ? 'half' : 'wrong';
    else if (i === step) state = 'current';
    el.className = `move ${state}`;
    return el;
  }));
  if (off) {
    if (wrong <= WRONG_LIMIT) hint.textContent = `Off track. Undo with: ${undoText()}`;
    else hint.textContent = fix ? `Off track. Shortest way back: ${fix}` : 'Off track. Finding the shortest way back…';
  } else if (done && steps[step].turns !== 2) {
    const s = steps[step];
    hint.textContent = `Turn ${write(s.face, (s.turns - done + 4) % 4)} to fix.`;
  } else {
    hint.textContent = step === 0 && !done ? 'Start from a solved cube.' : '';
  }
}

const undoText = () => [...extra].reverse().map((m) => write(m.face, 4 - m.turns)).join(' ');
const length = (alg) => alg.split(' ').filter(Boolean).length;

// The wrong turns alone make a cube; solving it gives a way back. The solver is not always shorter
// than simply undoing, so show whichever is shorter.
async function findFix() {
  const id = ++fixId;
  fix = '';
  if (wrong <= WRONG_LIMIT || !offPattern || !solver) return;
  const undo = undoText();
  try {
    const solved = (await solver(offPattern)).toString();
    if (id !== fixId) return;
    fix = length(solved) < length(undo) ? solved : undo;
  } catch (err) {
    console.error(err);
    if (id !== fixId) return;
    fix = undo;
  }
  render();
}

function followScramble(move) {
  const { face, turns } = parse(move);
  if (!extra.length && face === steps[step].face) {
    done = (done + turns) % 4;
    if (done === steps[step].turns) { step++; done = 0; }
  } else {
    const last = extra.at(-1);
    if (last?.face === face) {
      last.turns = (last.turns + turns) % 4;
      if (!last.turns) extra.pop();
    } else {
      extra.push({ face, turns });
    }
    wrong++;
    offPattern = (offPattern ?? kpuzzle?.defaultPattern())?.applyMove(move);
    // Wrong turns that cancel out in a longer way (R U R' U' ... ) also put us back on track.
    if (offPattern?.experimentalIsSolved({ ignorePuzzleOrientation: true, ignoreCenterOrientation: true })) extra = [];
    if (!extra.length) { offPattern = undefined; wrong = 0; }
    findFix();
  }
  render();
  if (step === steps.length) startInspection();
}

function startInspection() {
  setPhase('inspect');
  inspectStart = performance.now();
  pattern = kpuzzle?.defaultPattern().applyAlg(text);
  hint.textContent = 'Inspect. The timer starts on your first turn.';
  tick();
}

function isSolved() {
  try {
    return pattern?.experimentalIsSolved({ ignorePuzzleOrientation: true, ignoreCenterOrientation: true });
  } catch (err) {
    console.error(err);
    return false;
  }
}

function solveMove(move) {
  const now = performance.now();
  if (phase === 'inspect') {
    penalty = lateness(now);
    solveStart = now;
    solveMoves = [];
    tracker = new SplitTracker(text);
    setPhase('solve');
    hint.textContent = pattern ? '' : 'Could not load the cube model, so the timer cannot stop by itself.';
    tick();
  }
  solveMoves.push(move);
  tracker.move(move, now - solveStart);
  pattern = pattern?.applyMove(move);
  if (!isSolved()) return;
  setPhase('done');
  const ms = now - solveStart;
  const solve = { ms, penalty, scramble: text, solution: compress(solveMoves), date: new Date().toISOString(), ...tracker.finish(ms) };
  clock.textContent = penalty === 'DNF' ? `DNF (${fmt(solve.ms)})` : `${fmt(finalMs(solve))}${penalty ? '+' : ''}`;
  stat.textContent = `${moveCount(solve.solution)} moves · ${tps(moveCount(solve.solution), ms).toFixed(2)} TPS`;
  current().solves.push(solve);
  hint.textContent = '';
  persist();
  renderSession();
  $('new-scramble').click(); // straight on to the next scramble
}

document.addEventListener('scramble', (e) => {
  if (e.detail.target !== 'practice-scramble') return;
  const keepResult = phase === 'done'; // leave the last time on the clock while scrambling
  text = e.detail.text;
  steps = text.split(' ').filter(Boolean).map(parse);
  step = 0; done = 0; extra = []; wrong = 0; offPattern = undefined; fixId++; fix = '';
  if (isVirtual()) step = steps.length; // already applied to the virtual cube
  setPhase(isVirtual() ? 'ready' : 'scramble');
  if (keepResult) clock.dataset.phase = 'done'; else clock.textContent = '0.00';
  render();
  if (isVirtual()) hint.textContent = 'Scrambled. Press space to inspect, or start turning.';
});

document.addEventListener('cube-move', (e) => {
  // Each tab listens only to its own cube.
  if ((e.source === 'virtual') !== isVirtual()) return;
  if (phase === 'scramble') followScramble(e.detail);
  else if (phase === 'ready') { startInspection(); solveMove(e.detail); } // turning straight away skips inspection
  else if (phase === 'inspect' || phase === 'solve') solveMove(e.detail);
});

// Space on the Virtual cube tab starts inspection.
document.addEventListener('virtual-inspect', () => { if (phase === 'ready') startInspection(); });

// ===== Sessions =====
let store = loadStore();
const current = () => store.sessions.find((s) => s.id === store.current);
const persist = () => { $('session-note').hidden = saveStore(store); };

function el(tag, content, cls) {
  const node = document.createElement(tag);
  node.textContent = content;
  if (cls) node.className = cls;
  return node;
}

function timeButton(v, i) {
  const b = el('button', `${fmt(finalMs(v))}${v.penalty === '+2' ? '+' : ''}`, 'link');
  b.dataset.detail = i;
  b.title = 'Show details and splits';
  return b;
}

const CROSS = { U: 'white', D: 'yellow', F: 'green', B: 'blue', R: 'red', L: 'orange' }; // standard colours, white on top

function showSolve(i) {
  const v = current().solves[i];
  $('detail-title').textContent = `Solve ${i + 1}`;
  $('detail-time').textContent = `${fmt(finalMs(v))}${v.penalty === '+2' ? '+' : ''}`;
  $('detail-time').dataset.penalty = v.penalty;
  const n = moveCount(v.solution);
  $('detail-meta').textContent = [new Date(v.date).toLocaleString(), `${n} moves`, `${tps(n, v.ms).toFixed(2)} TPS`,
    v.penalty ? `penalty ${v.penalty}` : '', v.cross ? `cross on ${CROSS[v.cross]}` : ''].filter(Boolean).join(' · ');
  $('detail-splits').replaceChildren(...(v.splits ?? []).map((sp, k) => {
    const row = document.createElement('tr');
    for (const t of [sp.name, fmt(sp.ms - (v.splits[k - 1]?.ms ?? 0)), fmt(sp.ms)]) row.append(el('td', t));
    return row;
  }));
  $('detail-no-splits').hidden = Boolean(v.splits);
  $('detail-scramble').textContent = v.scramble;
  $('detail-solution').textContent = v.solution;
  $('solve-detail').showModal();
}

function renderSession() {
  const s = current();
  $('session-select').replaceChildren(...store.sessions.map((x) => new Option(`${x.name} (${x.solves.length})`, x.id)));
  $('session-select').value = s.id;
  const stats = [['Solves', s.solves.length], ['Best', fmt(best(s.solves))], ['Mean', fmt(mean(s.solves))],
    ['Avg TPS', s.solves.length ? (s.solves.reduce((a, v) => a + tps(moveCount(v.solution), v.ms), 0) / s.solves.length).toFixed(2) : '—'],
    ['Ao5', fmt(average(s.solves, 5))], ['Ao12', fmt(average(s.solves, 12))]];
  $('stats').replaceChildren(...stats.map(([k, v]) => {
    const box = el('div', '');
    box.append(el('dt', k, 'label'), el('dd', v));
    return box;
  }));
  $('solves').replaceChildren(...s.solves.map((v, i) => {
    const row = document.createElement('tr');
    const del = el('button', 'Delete');
    del.dataset.index = i;
    del.setAttribute('aria-label', `Delete solve ${i + 1}`);
    const cell = (node) => { const td = document.createElement('td'); td.append(node); return td; };
    row.append(cell(el('span', i + 1)), cell(timeButton(v, i)),
      cell(el('span', moveCount(v.solution))), cell(el('span', tps(moveCount(v.solution), v.ms).toFixed(2))),
      cell(el('span', v.scramble, 'mono')), cell(del));
    return row;
  }).reverse());
  $('solves-empty').hidden = s.solves.length > 0;
  $('solves-session').textContent = s.name;
  // Last 12 times in the Timer's side panel, newest first.
  const from = Math.max(0, s.solves.length - 12);
  $('recent').replaceChildren(...s.solves.slice(from).map((v, k) => {
    const li = document.createElement('li');
    li.value = from + k + 1;
    li.append(timeButton(v, from + k));
    return li;
  }).reverse());
}

function download(name, csv) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

$('session-select').addEventListener('change', (e) => {
  store.current = e.target.value;
  persist();
  renderSession();
});
$('session-new').addEventListener('click', () => {
  const name = prompt('Session name', `Session ${store.sessions.length + 1}`);
  if (name === null) return;
  addSession(store, name.trim() || `Session ${store.sessions.length + 1}`);
  persist();
  renderSession();
});
$('session-rename').addEventListener('click', () => {
  const name = prompt('Rename session', current().name)?.trim().slice(0, 40);
  if (!name) return;
  current().name = name;
  persist();
  renderSession();
});
$('session-delete').addEventListener('click', () => {
  const s = current();
  if (!confirm(`Delete "${s.name}" and its ${s.solves.length} solves? This cannot be undone.`)) return;
  removeSession(store, s.id);
  persist();
  renderSession();
});
$('solves').addEventListener('click', (e) => {
  const open = e.target.closest('button[data-detail]');
  if (open) showSolve(Number(open.dataset.detail));
  const btn = e.target.closest('button[data-index]');
  if (!btn || !confirm('Delete this solve?')) return;
  current().solves.splice(Number(btn.dataset.index), 1);
  persist();
  renderSession();
});
$('jump-solves').addEventListener('click', () => $('all-solves').scrollIntoView({ behavior: 'smooth' }));
$('recent').addEventListener('click', (e) => {
  const open = e.target.closest('button[data-detail]');
  if (open) showSolve(Number(open.dataset.detail));
});
$('export-session').addEventListener('click', () =>
  download(`cubeup-${current().name.replace(/[^\w-]+/g, '_')}.csv`, toCsv([current()])));
$('export-all').addEventListener('click', () => download('cubeup-all-sessions.csv', toCsv(store.sessions)));

renderSession();
