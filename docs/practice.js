// Practice room: follows the smart cube through the scramble, one turn at a time.
const out = document.getElementById('practice-scramble');
const hint = document.getElementById('practice-hint');

// Quarter turns clockwise: U = 1, U2 = 2, U' = 3.
const TURNS = { '': 1, '2': 2, "'": 3 };
const parse = (move) => ({ face: move[0], turns: TURNS[move.slice(1)] ?? 1 });
const write = (face, turns) => face + ['', '', '2', "'"][turns];

let steps = [];   // the scramble
let step = 0;     // index of the move being done now
let done = 0;     // quarter turns made on the current move so far (0-3)
let extra = [];   // turns off the scramble, merged per face, to be undone first
// shortcut: opposite faces done in swapped order (L R for R L) count as a mistake.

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
  } else if (step < steps.length && done && steps[step].turns !== 2) {
    const s = steps[step];
    hint.textContent = `Turn ${write(s.face, (s.turns - done + 4) % 4)} to fix.`;
  } else if (steps.length && step === steps.length) {
    hint.textContent = 'Scrambled. Ready to solve!';
  } else {
    hint.textContent = steps.length && step === 0 && !done ? 'Start from a solved cube.' : '';
  }
}

document.addEventListener('scramble', (e) => {
  if (e.detail.target !== 'practice-scramble') return;
  steps = e.detail.text.split(' ').filter(Boolean).map(parse);
  step = 0; done = 0; extra = [];
  render();
});

document.addEventListener('cube-move', (e) => {
  if (!steps.length || step === steps.length) return; // finished: moves now belong to the solve
  const { face, turns } = parse(e.detail);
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
});
