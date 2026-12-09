// Self-check: every link has a view and every opener has a dialog. Run: node check.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert';

const html = readFileSync(new URL('docs/index.html', import.meta.url), 'utf8');
const all = (re) => [...html.matchAll(re)].map((m) => m[1]);
const views = all(/data-view="([^"]*)"/g);
const dialogs = all(/<dialog id="([^"]+)"/g);
for (const r of all(/href="#\/([^"]*)"/g)) assert(views.includes(r), `no view for #/${r}`);
for (const d of all(/data-open="([^"]+)"/g)) assert(dialogs.includes(d), `no dialog "${d}"`);
assert.equal(views.length, 5);
assert.equal(dialogs.length, 4);

// Every element id the scripts look up must exist in the page.
const ids = new Set(all(/\bid="([^"]+)"/g));
for (const f of ['app.js', 'cube.js', 'practice.js', 'virtual.js']) {
  const js = readFileSync(new URL(`docs/${f}`, import.meta.url), 'utf8');
  for (const m of js.matchAll(/(?:\$|getElementById)\('([^']+)'\)/g)) assert(ids.has(m[1]), `${f} uses missing id "${m[1]}"`);
}

// Session maths, storage and CSV.
const S = await import('./docs/sessions.js');
const mk = (s, penalty = '') => ({ ms: s * 1000, penalty, scramble: "R U'", solution: 'U R', date: 'd' });
assert.equal(S.compress(['R', 'R', "U'", "U'"]), 'R2 U2');
assert.equal(S.compress(['R', 'U', "U'", 'R']), 'R2');
assert.equal(S.fmt(12349), '12.34');
assert.equal(S.fmt(61230), '1:01.23');
assert.equal(S.fmt(Infinity), 'DNF');
assert.equal(S.finalMs(mk(1, '+2')), 3000);
assert.equal(S.finalMs(mk(1, 'DNF')), Infinity);
assert.equal(S.average([1, 2, 3, 4].map((x) => mk(x)), 5), null);
assert.equal(S.average([10, 20, 30, 40, 50].map((x) => mk(x)), 5), 30000);
assert.equal(S.average([10, 20, 30, 40, 50].map((x, i) => mk(x, i === 4 ? 'DNF' : '')), 5), 30000);
assert.equal(S.average([10, 20, 30, 40, 50].map((x, i) => mk(x, i > 2 ? 'DNF' : '')), 5), Infinity);
assert.equal(S.best([mk(9, 'DNF'), mk(5, '+2'), mk(8)]), 7000);
const mem = { v: null, getItem() { return this.v; }, setItem(_, v) { this.v = v; } };
const store = S.loadStore(mem);
assert.equal(store.sessions.length, 1);
S.addSession(store, 'Second');
store.sessions[1].solves.push(mk(12.34, '+2'));
assert(S.saveStore(store, mem));
assert.equal(S.loadStore(mem).sessions[1].solves[0].ms, 12340);
assert.equal(S.loadStore({ getItem: () => '{"sessions":"x"}' }).sessions.length, 1);
assert.equal(S.saveStore(store, { setItem() { throw new Error('blocked'); } }), false);
S.removeSession(store, store.current);
assert.equal(store.sessions.length, 1);
const csv = S.toCsv([{ name: '=x', solves: [mk(12.34, '+2')] }]);
assert(csv.startsWith('session,solve,date,time,penalty,result,moves,tps,scramble,solution,splits\r\n'));
assert(csv.includes('"\'=x",1,"d",12.34,"+2",14.34,2,0.16,"R U\'","U R",""'), csv);
assert.equal(S.moveCount("R2 U'"), 2);
assert.equal(S.tps(10, 5000), 2);
assert.equal(S.tps(10, 0), 0);
const withSplits = { ...mk(12.34), splits: [{ name: 'Cross', ms: 3000 }, { name: 'F2L', ms: 8500 }] };
assert(S.toCsv([{ name: 's', solves: [withSplits] }]).includes('"Cross 3.00 | F2L 8.50"'));

// Cube model and stage detection: [cross, F2L, OLL, solved] for a cross on the bottom face.
const T = await import('./docs/splits.js');
const state = (alg) => { const c = T.solvedCube(); alg.split(' ').filter(Boolean).forEach((m) => T.turn(c, m)); return c; };
const stages = (alg) => T.progress(state(alg), 'D').map(Number).join('');
for (const f of 'URFDLB') assert.equal(stages(`${f} ${f} ${f} ${f}`), '1111', f);
assert.equal(stages("R U R' U' ".repeat(6)), '1111');
assert.equal(stages(''), '1111');
assert.equal(stages('U'), '1110');
assert.equal(stages("F R U R' U' F'"), '1100');
assert.equal(stages("R U R' U'"), '1000');
assert.equal(stages('D'), '0000');
// A move turns stickers the way a real cube does: F sends U's front-middle sticker to R.
assert.equal(state('F').find((s) => s.pos.join() === '1,0,1' && s.n.join() === '1,0,0').c, 'U');
const tracker = new T.SplitTracker("F R U R' U' F'");
"F U R U' R' F'".split(' ').forEach((m, i) => tracker.move(m, (i + 1) * 100));
assert(T.progress(tracker.cube, 'D').every(Boolean));
assert.deepEqual(tracker.finish(600).splits.map((x) => x.name), ['Cross', 'F2L', 'OLL', 'PLL']);
console.log('ok');
