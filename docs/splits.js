// Splits for a solve: a small sticker model of the cube that notices when each CFOP stage is finished.
// No DOM and no network here so check.mjs can test it.
const NORMALS = { U: [0, 1, 0], D: [0, -1, 0], R: [1, 0, 0], L: [-1, 0, 0], F: [0, 0, 1], B: [0, 0, -1] };
const LETTER = Object.fromEntries(Object.entries(NORMALS).map(([f, n]) => [n.join(), f]));
const axisOf = (face) => NORMALS[face].findIndex((x) => x);
const signOf = (face) => NORMALS[face][axisOf(face)];

// Every sticker knows where it is (pos, the cubie) and which way it faces (n); c is its colour = its home face.
export function solvedCube() {
  const stickers = [];
  for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
    const pos = [x, y, z];
    pos.forEach((v, axis) => {
      if (!v) return;
      const n = [0, 0, 0];
      n[axis] = v;
      stickers.push({ pos, n, c: LETTER[n.join()] });
    });
  }
  return stickers;
}

// One quarter turn clockwise, looking at the face. 'R', "R'" and 'R2' are all fine.
export function turn(cube, move) {
  const face = move[0];
  const quarters = move[1] === "'" ? 3 : move[1] === '2' ? 2 : 1;
  const a = axisOf(face);
  const s = signOf(face);
  const [b, c] = [(a + 1) % 3, (a + 2) % 3];
  const rotate = (v) => { const w = [...v]; w[b] = s * v[c]; w[c] = -s * v[b]; return w; };
  for (let i = 0; i < quarters; i++) {
    for (const st of cube) {
      if (st.pos[a] !== s) continue;
      st.pos = rotate(st.pos);
      st.n = rotate(st.n);
    }
  }
}

const home = (st) => st.c === LETTER[st.n.join()];
const opposite = (face) => LETTER[NORMALS[face].map((v) => -v).join()];
const cubieKind = (st) => st.pos.filter((v) => v).length; // 1 centre, 2 edge, 3 corner

// [cross, F2L, OLL, solved] for a cross built on `face`.
export function progress(cube, face) {
  const a = axisOf(face);
  const s = signOf(face);
  const cross = cube.filter((st) => st.pos[a] === s && cubieKind(st) === 2).every(home);
  const f2l = cube.filter((st) => st.pos[a] !== -s).every(home);
  const top = opposite(face);
  const oll = f2l && cube.filter((st) => LETTER[st.n.join()] === top).every((st) => st.c === top);
  return [cross, f2l, oll, cube.every(home)];
}

const STAGES = ['Cross', 'F2L', 'OLL', 'PLL'];
// Any face can be the cross face; the first one found is used. shortcut: a cross that appears by
// accident early in the solve can be picked, and then the splits are off; upgrade with a minimum move count.
const FACES = ['D', 'U', 'F', 'B', 'L', 'R'];

export class SplitTracker {
  constructor(scramble) {
    this.cube = solvedCube();
    for (const m of scramble.split(' ').filter(Boolean)) turn(this.cube, m);
    this.face = null;
    this.splits = [];
  }

  // Call after each turn with the time since the solve started.
  move(m, ms) {
    turn(this.cube, m);
    this.face ??= FACES.find((f) => progress(this.cube, f)[0]) ?? null;
    if (!this.face) return;
    const done = progress(this.cube, this.face);
    while (this.splits.length < STAGES.length && done[this.splits.length]) {
      this.splits.push({ name: STAGES[this.splits.length], ms });
    }
  }

  // Stages never seen finish with the solve itself.
  finish(ms) {
    for (let i = this.splits.length; i < STAGES.length; i++) this.splits.push({ name: STAGES[i], ms });
    return { cross: this.face, splits: this.splits };
  }
}
