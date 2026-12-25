import React, { memo, useMemo, useRef, useState } from 'react';
import { PanResponder, Platform, Pressable, StyleSheet, Text as RNText, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Polygon, Rect, Text } from 'react-native-svg';
import {
  type WindState, altPaAngle, altTempAngle, daAngle, fToC, hdg, mod, norm180, scaleAngle, tasPaAngle, tasTempAngle,
} from './math';
import { C, FONT } from './theme';

// Çizim birimi: 1000 x 1000, merkez 500,500. Açılar tepeden saat yönünde.
const RAD = Math.PI / 180;
const px = (r: number, a: number) => 500 + r * Math.sin(a * RAD);
const py = (r: number, a: number) => 500 - r * Math.cos(a * RAD);
const f1 = (n: number) => n.toFixed(1);
const tick = (r1: number, r2: number, a: number) =>
  `M${f1(px(r1, a))} ${f1(py(r1, a))}L${f1(px(r2, a))} ${f1(py(r2, a))}`;
const arc = (r: number, a1: number, a2: number, move = 'M', sweep = 1) =>
  `${move}${f1(px(r, a1))} ${f1(py(r, a1))}A${r} ${r} 0 ${Math.abs(a2 - a1) > 180 ? 1 : 0} ${sweep} ${f1(px(r, a2))} ${f1(py(r, a2))}`;
const band = (r1: number, r2: number, a1: number, a2: number) => arc(r2, a1, a2) + arc(r1, a2, a1, 'L', 0) + 'Z';
const ALU = '#D3D6D6';
const INK = '#16181A';
const PAPER = '#F2F3F1';

function Lab({ r, a, s, size, fill, bold, flip }: {
  r: number; a: number; s: string; size: number; fill: string; bold?: boolean; flip?: boolean;
}) {
  return (
    <G transform={`translate(${f1(px(r, a))} ${f1(py(r, a))}) rotate(${f1(flip ? a + 180 : a)})`}>
      <Text x={0} y={size * 0.35} fontSize={size} fontFamily={FONT} fontWeight={bold ? '700' : '500'} fill={fill} textAnchor="middle">
        {s}
      </Text>
    </G>
  );
}
/** Harfleri yay üzerine tek tek dizer; flip alt yarıda okunur yazı içindir */
function Arc({ r, a, s, size, fill, bold, flip, k = 0.66 }: {
  r: number; a: number; s: string; size: number; fill: string; bold?: boolean; flip?: boolean; k?: number;
}) {
  const w = [...s].map((c) => ('I.,: 1°'.includes(c) ? 0.6 : 'MW'.includes(c) ? 1.25 : 1) * size * k);
  const total = w.reduce((x, y) => x + y, 0);
  let acc = -total / 2;
  return (
    <>
      {[...s].map((c, i) => {
        const mid = acc + w[i] / 2;
        acc += w[i];
        return <Lab key={i} r={r} a={a + ((flip ? -1 : 1) * mid) / r / RAD} s={c} size={size} fill={fill} bold={bold} flip={flip} />;
      })}
    </>
  );
}

// --- Ana ölçek ---
const LABELS = [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 30, 35, 40, 45, 50, 55, 60, 70, 80, 90];
function scaleTicks(r: number, dir: 1 | -1) {
  let d = '';
  const run = (from: number, to: number, step: number, mid: number, big: number) => {
    for (let i = 0; i < Math.round((to - from) / step); i++) {
      const v = from + i * step;
      const is = (m: number) => Math.abs(v / m - Math.round(v / m)) < 1e-6;
      d += tick(r, r + dir * (is(big) ? 24 : is(mid) ? 18 : 12), scaleAngle(v));
    }
  };
  run(10, 15, 0.1, 0.5, 1);
  run(15, 30, 0.2, 1, 5);
  run(30, 60, 0.5, 1, 5);
  run(60, 100, 1, 5, 10);
  return d;
}
const arrow = (r: number, dir: 1 | -1, v: number) => {
  const a = scaleAngle(v);
  return `${tick(r + dir * 30, r, a)}M${f1(px(r, a))} ${f1(py(r, a))}L${f1(px(r + dir * 14, a - 0.9))} ${f1(py(r + dir * 14, a - 0.9))}L${f1(px(r + dir * 14, a + 0.9))} ${f1(py(r + dir * 14, a + 0.9))}Z`;
};
const OUTER_MARKS: [number, string][] = [
  [66, 'NAUT'], [75.95, 'STAT'], [122.2, 'KM'], [12.84, 'U.S.GAL'], [10.69, 'IMP.GAL'], [96.3, 'OIL LBS'],
  [77.04, 'FUEL LBS'], [48.6, 'LITERS'], [14.44, 'FT'], [36, 'LBS'],
];
const INNER_MARKS: [number, string][] = [
  [75.95, 'STAT'], [122.2, 'KM'], [12.84, 'U.S.GAL'], [10.69, 'IMP.GAL'], [48.6, 'LITERS'], [44.01, 'METERS'], [36, 'SECONDS'], [16.33, 'KG'],
];
const R = 362; // disk kenarı

const FrontBase = memo(function FrontBase() {
  const leftTicks = useMemo(() => {
    let d = '';
    for (let t = -60; t <= 50; t += 2) d += tick(212, t % 10 === 0 ? 226 : 220, altTempAngle(t));
    return d;
  }, []);
  const rightTicks = useMemo(() => {
    let d = '';
    for (let p = -2; p <= 40; p += 0.5) d += tick(206, p % 5 === 0 ? 190 : p % 1 === 0 ? 195 : 200, tasPaAngle(p * 1000));
    return d;
  }, []);
  const daTicks = useMemo(() => {
    let d = '';
    for (let p = -10; p <= 45; p++) d += tick(110, p % 5 === 0 ? 125 : 118, daAngle(p * 1000));
    return d;
  }, []);
  // Sıcaklık çevirme ölçeği altta: üstte °C, altta °F
  const ta = (c: number) => 180 - c * 0.75;
  const conv = useMemo(() => {
    let d = arc(456, ta(50), ta(-50));
    for (let c = -50; c <= 50; c++) d += tick(456, c % 10 === 0 ? 444 : 449, ta(c));
    for (let f = -58; f <= 122; f += 2) d += tick(456, f % 20 === 0 ? 468 : 462, ta(fToC(f)));
    return d;
  }, []);
  const outer = useMemo(() => scaleTicks(R + 1, 1), []);
  return (
    <>
      <Circle cx={500} cy={500} r={496} fill={ALU} />
      <Circle cx={500} cy={500} r={488} fill={INK} />
      <Arc r={458} a={0} s="FLIGHT COMPUTER" size={36} fill={PAPER} bold />
      <Path d={conv} stroke={PAPER} strokeWidth={1.4} fill="none" />
      {[-50, -40, -30, -20, -10, 0, 10, 20, 30, 40, 50].map((c) => (
        <Lab key={c} r={433} a={ta(c)} s={c === 0 ? '0°C' : `${c > 0 ? '+' : '−'}${Math.abs(c)}`} size={14} fill={PAPER} flip />
      ))}
      {[-40, -20, 0, 20, 40, 60, 80, 100, 120].map((f) => (
        <Lab key={f} r={477} a={ta(fToC(f))} s={f === 0 ? '0°F' : `${f > 0 ? '+' : '−'}${Math.abs(f)}`} size={14} fill={PAPER} flip />
      ))}
      <Path d={outer} stroke={PAPER} strokeWidth={1.7} />
      {LABELS.map((v) => v === 10
        ? <G key={v}><Rect x={482} y={500 - 419} width={36} height={30} fill={PAPER} /><Lab r={404} a={0} s="10" size={25} fill={INK} bold /></G>
        : <Lab key={v} r={403} a={scaleAngle(v)} s={String(v)} size={v > 15 && v < 26 ? 21 : 24} fill={PAPER} bold />)}
      {OUTER_MARKS.map(([v, s]) => (
        <G key={s}>
          <Path d={arrow(R + 1, 1, v)} stroke={C.amber} strokeWidth={1.6} fill={C.amber} />
          <Arc r={s === 'FUEL LBS' ? 437 : 424} a={scaleAngle(v)} s={s} size={11.5} fill={C.amber} bold />
        </G>
      ))}
      <Arc r={424} a={scaleAngle(57.6)} s="DISTANCE FUEL" size={11} fill={PAPER} />
      <Arc r={424} a={scaleAngle(52.2)} s="TRUE ALT." size={11} fill={PAPER} />
      <Arc r={403} a={scaleAngle(27.4)} s="TAS" size={13} fill={PAPER} />
      {/* Pencerelerden görünen sabit ölçekler */}
      <Circle cx={500} cy={500} r={R} fill={INK} />
      <Path d={leftTicks + rightTicks + daTicks} stroke={PAPER} strokeWidth={1.5} />
      {[-60, -40, -20, 0, 20, 40].map((t) => (
        <Lab key={t} r={237} a={altTempAngle(t)} s={t > 0 ? `+${t}` : String(t)} size={16} fill={PAPER} bold />
      ))}
      {[0, 5, 10, 15, 20, 25, 30, 35, 40].map((p) => (
        <Lab key={p} r={179} a={tasPaAngle(p * 1000)} s={String(p)} size={16} fill={PAPER} bold />
      ))}
      {[-10, -5, 0, 5, 10, 15, 20, 25, 30, 35, 40].map((p) => (
        <Lab key={p} r={138} a={daAngle(p * 1000)} s={String(p)} size={17} fill={PAPER} bold />
      ))}
    </>
  );
});

const HOURS: [number, string][] = [
  [70, '1:10'], [80, '1:20'], [90, '1:30'], [100, '1:40'], [110, '1:50'], [120, '2:00'], [150, '2:30'], [180, '3:00'], [210, '3:30'],
  [240, '4:00'], [270, '4:30'], [300, '5:00'], [360, '6:00'], [420, '7:00'], [480, '8:00'], [540, '9:00'],
];
const small = { fontFamily: FONT, fill: INK, textAnchor: 'middle' as const, fontSize: 11 };
const FrontDisc = memo(function FrontDisc() {
  const circle = `M${500 - R} 500A${R} ${R} 0 1 1 ${500 + R} 500A${R} ${R} 0 1 1 ${500 - R} 500Z`;
  const windows = band(210, 250, -82, -12) + band(167, 208, 28, 80) + band(108, 152, -34, 34);
  const ticks = useMemo(() => {
    let d = scaleTicks(R - 1, -1);
    HOURS.forEach(([m]) => (d += tick(292, 281, scaleAngle(m))));
    for (let m = 65; m < 120; m += 5) d += tick(292, 286, scaleAngle(m));
    for (let m = 130; m < 300; m += 10) d += tick(292, 286, scaleAngle(m));
    for (let m = 320; m < 600; m += 20) d += tick(292, 286, scaleAngle(m));
    for (let p = 0; p <= 36; p++) d += tick(210, p % 10 === 0 ? 196 : p % 5 === 0 ? 200 : 204, altPaAngle(p * 1000));
    for (let t = -60; t <= 50; t += 5) d += tick(208, t % 50 === 0 ? 224 : t % 10 === 0 ? 219 : 214, tasTempAngle(t));
    return d;
  }, []);
  const a60 = scaleAngle(60);
  return (
    <>
      <Path d={circle + windows} fill={ALU} fillRule="evenodd" />
      <Path d={windows} stroke={INK} strokeWidth={1.5} fill="none" />
      <Circle cx={500} cy={500} r={292} stroke={INK} strokeWidth={1.5} fill="none" />
      <Circle cx={500} cy={500} r={256} stroke={INK} strokeWidth={1.5} fill="none" />
      <Path d={ticks} stroke={INK} strokeWidth={1.6} />
      {LABELS.filter((v) => v !== 60).map((v) => v === 10
        ? <G key={v}><Rect x={483} y={500 - 336} width={34} height={28} fill={INK} /><Lab r={322} a={0} s="10" size={23} fill={PAPER} bold /></G>
        : <Lab key={v} r={324} a={scaleAngle(v)} s={String(v)} size={v > 15 && v < 26 ? 18 : 22} fill={INK} bold />)}
      {INNER_MARKS.map(([v, s]) => (
        <G key={s}>
          <Path d={arrow(R - 1, -1, v)} stroke={C.red} strokeWidth={1.4} fill={C.red} />
          <Arc r={303} a={scaleAngle(v)} s={s} size={10.5} fill={C.red} bold />
        </G>
      ))}
      <Arc r={303} a={scaleAngle(53)} s="CAL. ALT." size={10.5} fill={INK} />
      <Arc r={303} a={scaleAngle(27.5)} s="CAS" size={11} fill={INK} />
      <Arc r={303} a={scaleAngle(65)} s="TIME" size={10.5} fill={INK} />
      {/* Hız oku: 60 dakika */}
      <Polygon points={[[R - 1, a60], [292, a60 - 5], [262, a60 - 6], [262, a60 + 6], [292, a60 + 5]].map(([r, a]) => `${f1(px(r, a))},${f1(py(r, a))}`).join(' ')} fill={INK} />
      <Lab r={280} a={a60} s="60" size={18} fill={PAPER} bold />
      {HOURS.map(([m, s]) => <Lab key={m} r={268} a={scaleAngle(m)} s={s} size={17} fill={INK} />)}
      {[0, 10, 20, 30].map((p) => <Lab key={p} r={184} a={altPaAngle(p * 1000)} s={String(p)} size={16} fill={INK} bold />)}
      {[-50, 0, 50].map((t) => <Lab key={t} r={236} a={tasTempAngle(t)} s={t > 0 ? `+${t}` : String(t)} size={16} fill={INK} bold />)}
      <Arc r={236} a={11} s="AIR TEMP °C" size={11.5} fill={INK} bold />
      <Arc r={186} a={-2} s="PRESSURE ALT ×1000 FT" size={11} fill={INK} bold />
      <Polygon points={`500,392 490,414 510,414`} fill={INK} />
      <Text {...small} x={500} y={427} fontWeight="700">DENSITY</Text>
      <Text {...small} x={500} y={440} fontWeight="700">ALTITUDE</Text>
      {/* Alt yarı açıklamaları */}
      <Line x1={250} y1={545} x2={750} y2={545} stroke={INK} strokeWidth={1.2} />
      <Line x1={500} y1={545} x2={500} y2={752} stroke={INK} strokeWidth={1.2} />
      {[['FOR ALTITUDE', 'COMPUTATIONS', '◀ LEFT WINDOW', 'READ TRUE ALT.', 'OVER CAL. ALT.'], ['FOR T.A.S. &', 'DENSITY ALT.', 'RIGHT WINDOW ▶', 'READ T.A.S.', 'OVER C.A.S.']].map((ls, i) =>
        ls.map((l, j) => <Text key={l} {...small} x={i ? 606 : 382} y={478 + j * 14} fontWeight={j < 2 ? '700' : '400'}>{l}</Text>))}
      {[['TIME & DISTANCE', 'DISTANCE (OUTER)', 'MINUTES (INNER)', 'SPEED AT ▲ 60'], ['FUEL', 'FUEL BURNED (OUTER)', 'MINUTES (INNER)', 'G.P.H. AT ▲ 60']].map((ls, i) =>
        ls.map((l, j) => <Text key={l + i} {...small} x={i ? 605 : 395} y={590 + j * 17} fontSize={12} fontWeight={j ? '400' : '700'}>{l}</Text>))}
      <Circle cx={500} cy={500} r={26} fill={INK} />
      <Circle cx={500} cy={500} r={10} fill="#8B9092" />
    </>
  );
});

// --- Rüzgâr yüzü ---
const WR = 388; // pencere yarıçapı
export const SIDES = {
  low: { k: 6.4, min: 0, max: 260, top: 320, minor: 2, major: 10, label: 10, degAt: [50, 100, 150, 200, 250], name: '0–260 kt' },
  high: { k: 2.6, min: 200, max: 750, top: 900, minor: 10, major: 50, label: 50, degAt: [300, 400, 500, 600, 700], name: '200–750 kt' },
} as const;
const cardSize = (side: WindState['side']) => {
  const s = SIDES[side];
  return { bottom: s.min - WR / s.k, h: (s.top - s.min) * s.k + WR };
};
const Card = memo(function Card({ side }: { side: WindState['side'] }) {
  const s = SIDES[side];
  const { h, bottom } = cardSize(side);
  const y0 = h + bottom * s.k; // sürat = 0 noktası
  const d = useMemo(() => {
    let minor = '', major = '';
    const pt = (v: number, a: number) => `${f1(WR + v * s.k * Math.sin(a * RAD))} ${f1(y0 - v * s.k * Math.cos(a * RAD))}`;
    for (let v = Math.max(s.minor, Math.ceil(bottom / s.minor) * s.minor); v <= s.top; v += s.minor) {
      const lim = Math.min(80, Math.asin(Math.min(1, (WR + 4) / (v * s.k))) / RAD);
      const p = `M${pt(v, -lim)}A${v * s.k} ${v * s.k} 0 0 1 ${pt(v, lim)}`;
      if (v % s.major === 0) major += p; else minor += p;
    }
    for (let a = -80; a <= 80; a++) {
      const from = a % 10 === 0 ? 10 : a % 5 === 0 ? 30 : a % 2 === 0 ? 60 : 100;
      const to = Math.min(s.top, a === 0 ? s.top : (WR + 4) / s.k / Math.abs(Math.sin(a * RAD)));
      if (to <= from) continue;
      const p = `M${pt(from, a)}L${pt(to, a)}`;
      if (a % 5 === 0) major += p; else minor += p;
    }
    return { minor, major };
  }, [side]);
  const speeds: number[] = [];
  for (let v = s.label; v <= s.top; v += s.label) speeds.push(v);
  return (
    <>
      <Rect x={0} y={0} width={WR * 2} height={h} fill="#E9EAE6" />
      <Path d={d.minor} stroke="#6E7478" strokeWidth={0.8} fill="none" />
      <Path d={d.major} stroke={INK} strokeWidth={1.9} fill="none" />
      {speeds.map((v) => (
        <G key={v}>
          <Rect x={WR - 23} y={y0 - v * s.k - 12} width={46} height={24} fill="#E9EAE6" />
          <Text x={WR} y={y0 - v * s.k + 8} fontSize={23} fontWeight="700" fontFamily={FONT} fill={INK} textAnchor="middle">{v}</Text>
        </G>
      ))}
      {s.degAt.map((v) => [-30, -25, -20, -15, -10, -5, 5, 10, 15, 20, 25, 30].map((a) => {
        const x = WR + v * s.k * Math.sin(a * RAD);
        const y = y0 - v * s.k * Math.cos(a * RAD);
        if (x < 20 || x > WR * 2 - 20) return null;
        return (
          <G key={`${v}${a}`} transform={`translate(${f1(x)} ${f1(y)}) rotate(${a})`}>
            <Rect x={-15} y={-10} width={30} height={20} fill="#E9EAE6" />
            <Text x={0} y={7} fontSize={19} fontFamily={FONT} fontWeight="600" fill={C.red} textAnchor="middle">{Math.abs(a)}</Text>
          </G>
        );
      }))}
    </>
  );
});
const WindFrame = memo(function WindFrame() {
  const t = useMemo(() => {
    let d = '';
    for (let a = -50; a <= 50; a++) d += tick(462, a % 10 === 0 ? 474 : a % 5 === 0 ? 470 : 467, a);
    return d;
  }, []);
  return (
    <>
      <Path d={`M4 500A496 496 0 1 1 996 500A496 496 0 1 1 4 500Z${band(1, WR, 0, 180)}${band(1, WR, 180, 360)}`} fill={ALU} fillRule="evenodd" />
      <Path d={band(462, 490, -56, 56) + band(462, 490, 124, 236)} fill={INK} />
      <Path d={t} stroke={PAPER} strokeWidth={1.5} />
      {[-50, -40, -30, -20, -10, 10, 20, 30, 40, 50].map((a) => <Lab key={a} r={482} a={a} s={String(Math.abs(a))} size={15} fill={PAPER} bold />)}
      <Arc r={482} a={0} s="TRUE INDEX" size={13} fill={PAPER} bold k={0.62} />
      <Polygon points="500,40 489,24 511,24" fill={C.amber} />
    </>
  );
});
const POINTS: [number, string][] = [
  [22.5, 'NNE'], [45, 'NE'], [67.5, 'ENE'], [112.5, 'ESE'], [135, 'SE'], [157.5, 'SSE'], [202.5, 'SSW'], [225, 'SW'], [247.5, 'WSW'],
  [292.5, 'WNW'], [315, 'NW'], [337.5, 'NNW'],
];
const Rose = memo(function Rose({ mark, k }: { mark: WindState['mark']; k: number }) {
  return (
    <>
      <RoseFace />
      {mark && <>
        <Line x1={500} y1={500} x2={px(mark.spd * k, mark.dir)} y2={py(mark.spd * k, mark.dir)} stroke={C.red} strokeWidth={2} strokeDasharray="6 5" />
        <Circle cx={px(mark.spd * k, mark.dir)} cy={py(mark.spd * k, mark.dir)} r={8} fill="none" stroke={C.red} strokeWidth={3} />
        <Circle cx={px(mark.spd * k, mark.dir)} cy={py(mark.spd * k, mark.dir)} r={2.5} fill={C.red} />
      </>}
    </>
  );
});
const RoseFace = memo(function RoseFace() {
  const t = useMemo(() => {
    let d = '';
    for (let a = 0; a < 360; a++) d += tick(461, a % 10 === 0 ? 444 : a % 5 === 0 ? 449 : 453, a);
    return d;
  }, []);
  return (
    <>
      <Path d={band(WR, 461, 0, 180) + band(WR, 461, 180, 360)} fill={ALU} />
      <Circle cx={500} cy={500} r={461} stroke={INK} strokeWidth={1.5} fill="none" />
      <Circle cx={500} cy={500} r={WR} stroke={INK} strokeWidth={2.5} fill="none" />
      <Path d={t} stroke={INK} strokeWidth={1.6} />
      {Array.from({ length: 36 }, (_, i) => i * 10).map((a) => a % 90 === 0
        ? <Lab key={a} r={424} a={a} s={'NESW'[a / 90]} size={36} fill={INK} bold />
        : <Lab key={a} r={431} a={a} s={String(a)} size={20} fill={INK} bold />)}
      {POINTS.map(([a, s]) => <Lab key={s} r={402} a={a} s={s} size={14} fill={C.red} bold />)}
    </>
  );
});

// --- Dokunma + yakınlaştırma ---
// Tarayıcı aletin üstünde sayfayı kaydırmasın / yakınlaştırmasın
const WEB_TOUCH = Platform.OS === 'web' ? ({ touchAction: 'none' } as object) : null;
type Pt = { x: number; y: number; dx: number; dy: number };
const dist = (t: readonly { pageX: number; pageY: number }[]) => Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY);
/** Tek parmak: aleti kullanır. İki parmak: yakınlaştırır ve gezdirir. */
function Stage({ size, onStart, onDrag, onTap, children }: {
  size: number; onStart: (p: Pt) => void; onDrag: (p: Pt) => void; onTap?: (p: Pt) => void; children: React.ReactNode;
}) {
  const [v, setV] = useState({ z: 1, x: 0, y: 0 });
  const live = useRef({ v, size, onStart, onDrag, onTap });
  live.current = { v, size, onStart, onDrag, onTap };
  const g = useRef({ x0: 0, y0: 0, pinch: null as null | { d: number; cx: number; cy: number; z: number; x: number; y: number }, multi: false });
  const clampView = (z: number, x: number, y: number) => {
    const m = (live.current.size * (z - 1)) / 2;
    return { z, x: Math.max(-m, Math.min(m, x)), y: Math.max(-m, Math.min(m, y)) };
  };
  // ekran -> 1000'lik çizim birimi
  const conv = (x: number, y: number) => {
    const { v: w, size: s } = live.current;
    return { x: (((x - s / 2 - w.x) / w.z + s / 2) / s) * 1000, y: (((y - s / 2 - w.y) / w.z + s / 2) / s) * 1000 };
  };
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (e) => {
      g.current = { x0: e.nativeEvent.locationX, y0: e.nativeEvent.locationY, pinch: null, multi: false };
      live.current.onStart({ ...conv(g.current.x0, g.current.y0), dx: 0, dy: 0 });
    },
    onPanResponderMove: (e, s) => {
      const t = e.nativeEvent.touches;
      const cur = live.current.v;
      if (t && t.length >= 2) {
        const cx = (t[0].pageX + t[1].pageX) / 2;
        const cy = (t[0].pageY + t[1].pageY) / 2;
        g.current.multi = true;
        const p = (g.current.pinch ??= { d: dist(t), cx, cy, ...cur });
        const z = Math.max(1, Math.min(4, (p.z * dist(t)) / p.d));
        setV(clampView(z, (p.x * z) / p.z + cx - p.cx, (p.y * z) / p.z + cy - p.cy));
        return;
      }
      if (g.current.multi) return;
      const u = 1000 / live.current.size / cur.z;
      live.current.onDrag({ ...conv(g.current.x0 + s.dx, g.current.y0 + s.dy), dx: s.dx * u, dy: s.dy * u });
    },
    onPanResponderRelease: (_, s) => {
      if (!g.current.multi && Math.hypot(s.dx, s.dy) < 5) live.current.onTap?.({ ...conv(g.current.x0, g.current.y0), dx: 0, dy: 0 });
    },
  }), []);
  return (
    <View style={[{ width: size, height: size, overflow: 'hidden' }, WEB_TOUCH]}>
      <View {...pan.panHandlers} testID="stage" style={[StyleSheet.absoluteFill, WEB_TOUCH]}>
        <View style={{ width: size, height: size, pointerEvents: 'none', transform: [{ translateX: v.x }, { translateY: v.y }, { scale: v.z }] }}>
          {children}
        </View>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={v.z > 1 ? 'Uzaklaştır' : 'Yakınlaştır'}
        hitSlop={8}
        onPress={() => setV(v.z > 1 ? { z: 1, x: 0, y: 0 } : clampView(2.4, 0, size))}
        style={styles.zoom}>
        <RNText style={styles.zoomT}>{v.z > 1 ? '1×' : '2.4×'}</RNText>
      </Pressable>
    </View>
  );
}
/** SVG'yi iki kat çözünürlükte çizer, yakınlaşınca çizgiler net kalır */
function Layer({ size, rot = 0, children }: { size: number; rot?: number; children: React.ReactNode }) {
  return (
    <View style={{ position: 'absolute', left: -size / 2, top: -size / 2, width: size * 2, height: size * 2, transform: [{ scale: 0.5 }, { rotate: `${rot}deg` }] }}>
      <Svg width={size * 2} height={size * 2} viewBox="0 0 1000 1000">{children}</Svg>
    </View>
  );
}
const angleAt = (p: Pt) => Math.atan2(p.x - 500, 500 - p.y) / RAD;

export function FrontFace({ size, r, onChange }: { size: number; r: number; onChange: (r: number) => void }) {
  const last = useRef(0);
  return (
    <Stage
      size={size}
      onStart={(p) => { last.current = angleAt(p); }}
      onDrag={(p) => {
        const a = angleAt(p);
        const d = norm180(a - last.current);
        last.current = a;
        onChange(mod(r + d, 360));
      }}>
      <Layer size={size}><FrontBase /></Layer>
      <Layer size={size} rot={r}><FrontDisc /></Layer>
    </Stage>
  );
}

export function WindFace({ size, w, onChange }: { size: number; w: WindState; onChange: (w: WindState) => void }) {
  const st = useRef({ ring: false, last: 0, gs: 0 });
  const s = SIDES[w.side];
  const u = size / 1000;
  const { h, bottom } = cardSize(w.side);
  // Merkezde w.gs olacak şekilde kartın üst kenarı
  const top = 500 - (h - (w.gs - bottom) * s.k);
  return (
    <Stage
      size={size}
      onStart={(p) => { st.current = { ring: Math.hypot(p.x - 500, p.y - 500) > WR - 30, last: angleAt(p), gs: w.gs }; }}
      onDrag={(p) => {
        if (st.current.ring) {
          const a = angleAt(p);
          const d = norm180(a - st.current.last);
          st.current.last = a;
          onChange({ ...w, az: hdg(w.az - d) });
        } else onChange({ ...w, gs: Math.max(s.min, Math.min(s.max, st.current.gs + p.dy / s.k)) });
      }}
      onTap={(p) => {
        const d = Math.hypot(p.x - 500, p.y - 500);
        if (d < WR - 30 && d > 6) onChange({ ...w, mark: { dir: hdg(w.az + angleAt(p)), spd: d / s.k } });
      }}>
      <View style={{ position: 'absolute', left: (500 - WR) * u, top: (500 - WR) * u, width: WR * 2 * u, height: WR * 2 * u, borderRadius: WR * u, overflow: 'hidden', backgroundColor: '#8B9092' }}>
        <View style={{ position: 'absolute', left: 0, top: (top - (500 - WR)) * u, width: WR * 2 * u, height: h * u }}>
          <View style={{ position: 'absolute', left: -WR * u * 0.5, top: -h * u * 0.25, width: WR * 3 * u, height: h * 1.5 * u, transform: [{ scale: 2 / 3 }] }}>
            <Svg width={WR * 3 * u} height={h * 1.5 * u} viewBox={`0 0 ${WR * 2} ${h}`}><Card side={w.side} /></Svg>
          </View>
        </View>
      </View>
      <Layer size={size}><WindFrame /></Layer>
      <Layer size={size} rot={-w.az}><Rose mark={w.mark} k={s.k} /></Layer>
      <Layer size={size}>
        <Circle cx={500} cy={500} r={7} fill="none" stroke={C.red} strokeWidth={2.5} />
        <Circle cx={500} cy={500} r={1.8} fill={C.red} />
      </Layer>
    </Stage>
  );
}
const styles = StyleSheet.create({
  zoom: { position: 'absolute', right: 2, top: 2, minWidth: 44, height: 36, borderRadius: 18, backgroundColor: C.panel, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  zoomT: { color: C.text, fontSize: 14, fontWeight: '600' },
});
