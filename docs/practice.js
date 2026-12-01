// Practice room: follows the smart cube through the scramble, then times the solve.
const out = document.getElementById('practice-scramble');
const hint = document.getElementById('practice-hint');
const clock = document.getElementById('practice-time');

// Quarter turns clockwise: U = 1, U2 = 2, U' = 3.
const TURNS = { '': 1, '2': 2, "'": 3 };
const parse = (move) => ({ face: move[0], turns: TURNS[move.slice(1)] ?? 1 });
const write = (face, turns) => face + ['', '', '2', "'"][turns];

// Cube model used to notice when the solve is finished.
let kpuzzle;
import('https://cdn.cubing.net/v0/js/cubing/puzzles')
  .then(({ cube3x3x3 }) => cube3x3x3.kpuzzle())
  .then((k) => { kpuzzle = k; })
  .catch(console.error);

let phase = 'idle'; // idle → scramble → inspect → solve → done
let text = '';      // the scramble as written
let steps = [];     // the scramble as moves
let step = 0;       // index of the move being done now
let done = 0;       // quarter turns made on the current move so far (0-3)
let extra = [];     // turns off the scramble, merged per face, to be undone first
// shortcut: opposite faces done in swapped order (L R for R L) count as a mistake.
let pattern, inspectStart, solveStart, penalty;

function fmt(ms) {
  const s = ms / 1000;
  if (s < 60) return s.toFixed(2);
  return `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`;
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
  } else {
    return;
  }
  requestAnimationFrame(tick);
}

function render() {
  out.replaceChildren(...steps.map((s, i) => {
    const el = document.createElement('span');
    el.textContent = write(s.face, s.turns);
    let state = '';
    if (i < step) state = 'done';
    else if (i === step && done) state = s.turns === 2 && done % 2 ? 'half' : 'wrong';
    else if (i === step) state = 'current';
    el.className = `move ${state}`;
    return el;
  }));
  if (extra.length) {
    const undo = [...extra].reverse().map((m) => write(m.face, 4 - m.turns));
    hint.textContent = `Off track. Undo with: ${undo.join(' ')}`;
  } else if (done && steps[step].turns !== 2) {
    const s = steps[step];
    hint.textContent = `Turn ${write(s.face, (s.turns - done + 4) % 4)} to fix.`;
  } else {
    hint.textContent = step === 0 && !done ? 'Start from a solved cube.' : '';
  }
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
  }
  render();
  if (step === steps.length) startInspection();
}

function startInspection() {
  phase = 'inspect';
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
    phase = 'solve';
    hint.textContent = pattern ? '' : 'Could not load the cube model, so the timer cannot stop by itself.';
    tick();
  }
  pattern = pattern?.applyMove(move);
  if (!isSolved()) return;
  phase = 'done';
  const ms = now - solveStart;
  clock.textContent = penalty === 'DNF' ? `DNF (${fmt(ms)})` : penalty ? `${fmt(ms + 2000)}+` : fmt(ms);
  hint.textContent = 'Solved! Press New Scramble to go again.';
}

document.addEventListener('scramble', (e) => {
  if (e.detail.target !== 'practice-scramble') return;
  text = e.detail.text;
  steps = text.split(' ').filter(Boolean).map(parse);
  step = 0; done = 0; extra = [];
  phase = 'scramble';
  clock.textContent = '0.00';
  render();
});

document.addEventListener('cube-move', (e) => {
  if (phase === 'scramble') followScramble(e.detail);
  else if (phase === 'inspect' || phase === 'solve') solveMove(e.detail);
});
