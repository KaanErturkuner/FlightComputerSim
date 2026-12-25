import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/math.ts';
import { LESSONS, START, isRight, recordResult, dueIn } from '../src/lessons.ts';
const close = (a: number, b: number, t: number, m = '') => assert.ok(Math.abs(a - b) <= t, `${m} ${a} != ${b} ±${t}`);

test('ISA tablosu', () => {
  for (const [ft, d, s] of [[0, 1, 1], [10000, 0.6877, 0.7385], [20000, 0.4595, 0.5328], [36000, 0.2243, 0.2981], [40000, 0.1851, 0.2462]]) {
    close(M.pressureRatio(ft), d, 0.0003); close(M.isaDensityRatio(ft), s, 0.0004);
  }
  close(M.pressureAltitude(0, 1003.25), 275, 5);
});
test('TAS / yoğunluk irtifası', () => {
  close(M.tasFromCas(100, 0, 15), 100, 0.01);
  close(M.tasFromCas(150, 10000, -4.8), 174.5, 0.3);
  close(M.densityAltitude(5000, 5.1), 5000, 15);
  close(M.densityAltitude(5000, 30), 7780, 120);
  close(M.densityAltitude(0, 35), 2280, 80);
});
test('rüzgâr üçgeni bilinen örnekler', () => {
  const h = M.windTriangle(360, 100, 360, 20)!; close(h.gs, 80, 1e-9); close(h.wca, 0, 1e-9);
  const x = M.windTriangle(360, 100, 90, 20)!; close(x.wca, 11.537, 0.01); close(x.gs, 97.98, 0.01);
  assert.equal(M.windTriangle(0, 50, 90, 60), null);
});
test('rüzgâr üçgeni: vektör toplamı ve tersi', () => {
  for (let i = 0; i < 3000; i++) {
    const tc = Math.random() * 360, wd = Math.random() * 360, ws = 5 + Math.random() * 60, tas = 80 + Math.random() * 400;
    const s = M.windTriangle(tc, tas, wd, ws)!; const R = Math.PI / 180;
    close(tas * Math.sin(s.th * R) - ws * Math.sin(wd * R), s.gs * Math.sin(tc * R), 1e-6);
    close(tas * Math.cos(s.th * R) - ws * Math.cos(wd * R), s.gs * Math.cos(tc * R), 1e-6);
    const w = M.findWind(tc, s.th, tas, s.gs); close(w.spd, ws, 1e-6); close(M.norm180(w.dir - wd), 0, 1e-6);
    // mekanik yüz aynı sonucu gösteriyor
    const m = M.readMark({ az: tc, gs: s.gs, side: 'low', mark: { dir: wd, spd: ws } })!;
    close(m.tas, tas, 1e-6); close(m.wca, s.wca, 1e-6);
  }
});
test('ön yüz pencereleri formüllerle aynı', () => {
  for (let pa = 0; pa <= 30000; pa += 1000) for (let t = -50; t <= 40; t += 10) {
    const r = M.rotationForTas(pa, t);
    close(M.outerOver(r, 20), M.mantissa(M.tasFromCas(20, pa, t)), 1e-6);
    close(M.daAtRotation(r), M.densityAltitude(pa, t), 0.5);
    close(M.outerOver(M.rotationForAlt(pa, t), 20), M.mantissa(M.trueAltitude(20, pa, t)), 1e-6);
  }
});
test('CDMVT', () => {
  const n = null;
  assert.deepEqual(M.solveChain({ a: 355, d1: 3, b: n, d2: 5, c: n }), { a: 355, d1: 3, b: 358, d2: 5, c: 3, conflict: false });
  assert.deepEqual(M.solveChain({ a: n, d1: -2, b: n, d2: 6, c: 2 }), { a: 358, d1: -2, b: 356, d2: 6, c: 2, conflict: false });
  assert.equal(M.solveChain({ a: 350, d1: n, b: 5, d2: n, c: 1 }).d1, 15);
  assert.equal(M.solveChain({ a: 10, d1: 5, b: 20, d2: n, c: n }).conflict, true);
  assert.equal(M.solveChain({ a: 10, d1: n, b: n, d2: n, c: n }).c, null);
});
test('dersler: gösterim adımları denetimi geçer, alet cevabı verir', () => {
  for (const l of LESSONS) for (let i = 0; i < 300; i++) {
    const p = l.make(); let s = { ...START, wind: { ...START.wind } };
    for (const st of p.steps) if (st.demo) { s = st.demo(s); assert.ok(st.check!(s), `${l.id}: ${st.text}`); }
    for (const a of p.asks) assert.ok(isRight(a, a.answer) && Number.isFinite(a.answer), l.id);
    const [a0, a1] = p.asks; const nums = p.text.match(/-?\d+/g)!.map(Number); const m = M.mantissa;
    const rel = (x: number, y: number) => close(x / y, 1, 0.002, l.id + p.text);
    if (l.id === 'scale') rel(M.outerOver(s.r, nums[1]), m(a0.answer));
    if (l.id === 'time') rel(M.innerUnder(s.r, nums[1]), m(a0.answer));
    if (l.id === 'speed') rel(M.outerOver(s.r, 60), m(a0.answer));
    if (l.id === 'fuel') rel(M.outerOver(s.r, nums[1] * 60 + nums[2]), m(a0.answer));
    if (l.id === 'convert') { rel(M.innerUnder(s.r, 122.2), m(a0.answer)); rel(M.innerUnder(s.r, 75.95), m(a1.answer)); }
    if (l.id === 'tas') { rel(M.outerOver(s.r, nums[2]), m(a0.answer)); close(M.daAtRotation(s.r), a1.answer, 1); }
    if (l.id === 'alt') rel(M.outerOver(s.r, nums[2]), m(a0.answer));
    if (l.id === 'wind') { close(s.wind.gs, a0.answer, 0.01); close(M.readMark(s.wind)!.wca, a1.answer, 0.01); }
    if (l.id === 'findwind') { close(s.wind.az, a0.answer, 0.01); close(s.wind.mark!.spd, a1.answer, 0.01); }
  }
});
test('aralıklı tekrar', () => {
  const D = 86400000; let p = recordResult({}, 'x', true, 0);
  assert.equal(dueIn(p.x, 0), 1); p = recordResult(p, 'x', true, 1000); assert.equal(p.x.level, 0);
  p = recordResult(p, 'x', true, D); assert.equal(dueIn(p.x, D), 3);
  p = recordResult(p, 'x', false, 2 * D); assert.equal(p.x.level, 0);
});
