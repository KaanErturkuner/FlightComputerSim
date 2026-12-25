// Uçuş bilgisayarının tüm matematiği. Açılar derece, doğu / sağ pozitif.
const RAD = Math.PI / 180;
export const mod = (a: number, n: number) => ((a % n) + n) % n;
/** -180..180 aralığına indirger */
export const norm180 = (a: number) => mod(a + 180, 360) - 180;
/** Pusula yönü: 1..360 (kuzey 360) */
export const hdg = (a: number) => {
  const h = mod(a, 360);
  return h === 0 ? 360 : h;
};
export const fmtHdg = (a: number) => String(hdg(Math.round(a))).padStart(3, '0');

// --- Atmosfer (ISA, irtifa ft, sıcaklık °C) ---
const T0 = 288.15;
const TROPO_FT = 11000 / 0.3048;
const T_TROPO = 216.65;
export const isaTempK = (ft: number) => (ft < TROPO_FT ? T0 - 0.0019812 * ft : T_TROPO);
export const isaTempC = (ft: number) => isaTempK(ft) - 273.15;
export const pressureRatio = (ft: number) =>
  ft < TROPO_FT
    ? Math.pow(isaTempK(ft) / T0, 5.25588)
    : Math.pow(T_TROPO / T0, 5.25588) * Math.exp(-(ft - TROPO_FT) / 20805.8);
export const isaDensityRatio = (ft: number) => (pressureRatio(ft) * T0) / isaTempK(ft);
export const densityRatio = (paFt: number, oatC: number) => (pressureRatio(paFt) * T0) / (oatC + 273.15);

/** Mekanik E6B ile aynı: sıkıştırılabilirlik düzeltmesi yok */
export const tasFromCas = (cas: number, paFt: number, oatC: number) => cas / Math.sqrt(densityRatio(paFt, oatC));
export const casFromTas = (tas: number, paFt: number, oatC: number) => tas * Math.sqrt(densityRatio(paFt, oatC));
export function densityAltitudeFromRatio(sigma: number) {
  let lo = -20000;
  let hi = 65000;
  for (let i = 0; i < 60; i++) {
    const m = (lo + hi) / 2;
    if (isaDensityRatio(m) > sigma) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
}
export const densityAltitude = (paFt: number, oatC: number) => densityAltitudeFromRatio(densityRatio(paFt, oatC));
export const pressureAltitude = (altFt: number, qnhHpa: number) =>
  altFt + (1 - Math.pow(qnhHpa / 1013.25, 0.190263)) * (T0 / 0.0019812);
/** Gerçek irtifa. Sıcaklık hatası yalnız meydan/istasyon üstündeki hava sütununa uygulanır. */
export const trueAltitude = (calFt: number, paFt: number, oatC: number, stationFt = 0) =>
  stationFt + ((calFt - stationFt) * (oatC + 273.15)) / isaTempK(paFt);

// --- Rüzgâr ---
/** Rüzgâr dirFrom'dan eser. Çözüm yoksa (rüzgâr çok kuvvetli) null. */
export function windTriangle(tc: number, tas: number, windDir: number, windSpd: number) {
  const a = (windDir - tc) * RAD;
  const x = (windSpd * Math.sin(a)) / tas;
  if (!(tas > 0) || Math.abs(x) >= 1) return null;
  const wca = Math.asin(x);
  const gs = tas * Math.cos(wca) - windSpd * Math.cos(a);
  if (gs <= 0) return null;
  return { wca: wca / RAD, th: hdg(tc + wca / RAD), gs };
}
export function findWind(tc: number, th: number, tas: number, gs: number) {
  const wca = norm180(th - tc) * RAD;
  const along = tas * Math.cos(wca) - gs;
  const across = tas * Math.sin(wca);
  return { dir: hdg(tc + Math.atan2(across, along) / RAD), spd: Math.hypot(along, across) };
}
/** Karşı rüzgâr +, sağdan yan rüzgâr + */
export function windComponents(rwy: number, windDir: number, windSpd: number) {
  const a = (windDir - rwy) * RAD;
  return { head: windSpd * Math.cos(a), cross: windSpd * Math.sin(a) };
}

// --- Baş dönüşümleri ---
export type Chain = { a: number | null; d1: number | null; b: number | null; d2: number | null; c: number | null };
/** a + d1 = b, b + d2 = c. Bilinenlerden bilinmeyenleri doldurur; girilenler çelişirse conflict. */
export function solveChain(input: Chain): Chain & { conflict: boolean } {
  const s = { ...input };
  for (let i = 0; i < 3; i++) {
    if (s.b === null && s.a !== null && s.d1 !== null) s.b = hdg(s.a + s.d1);
    if (s.a === null && s.b !== null && s.d1 !== null) s.a = hdg(s.b - s.d1);
    if (s.d1 === null && s.a !== null && s.b !== null) s.d1 = norm180(s.b - s.a);
    if (s.c === null && s.b !== null && s.d2 !== null) s.c = hdg(s.b + s.d2);
    if (s.b === null && s.c !== null && s.d2 !== null) s.b = hdg(s.c - s.d2);
    if (s.d2 === null && s.b !== null && s.c !== null) s.d2 = norm180(s.c - s.b);
  }
  const bad = (x: number | null, d: number | null, y: number | null) =>
    x !== null && d !== null && y !== null && Math.abs(norm180(x + d - y)) > 0.01;
  return { ...s, conflict: bad(s.a, s.d1, s.b) || bad(s.b, s.d2, s.c) };
}

// --- Sürgülü cetvel (dönüş r: diskin saat yönünde derecesi) ---
export const scaleAngle = (v: number) => mod(360 * Math.log10(v), 360);
export const rotationFor = (outer: number, inner: number) => mod(360 * Math.log10(outer / inner), 360);
/** 10..100 aralığına indirger */
export const mantissa = (v: number) => {
  const m = Math.pow(10, mod(Math.log10(v), 1) + 1);
  return m >= 99.9999 ? 10 : m;
};
export const outerOver = (r: number, inner: number) => mantissa(inner * Math.pow(10, r / 360));
export const innerUnder = (r: number, outer: number) => mantissa(outer * Math.pow(10, -r / 360));

// Pencere ölçekleri: temel (sabit) ve disk açılarının farkı tam olarak gereken dönüştür.
export const LEFT0 = -32;
export const RIGHT0 = 45;
export const altTempAngle = (oatC: number) => LEFT0 + 360 * Math.log10((oatC + 273.15) / T0); // sabit
export const altPaAngle = (paFt: number) => LEFT0 + 360 * Math.log10(isaTempK(paFt) / T0); // disk
export const tasPaAngle = (paFt: number) => RIGHT0 - 180 * Math.log10(pressureRatio(paFt)); // sabit
export const tasTempAngle = (oatC: number) => RIGHT0 - 180 * Math.log10((oatC + 273.15) / T0); // disk
export const daAngle = (daFt: number) => -180 * Math.log10(isaDensityRatio(daFt)); // sabit
export const rotationForTas = (paFt: number, oatC: number) => mod(tasPaAngle(paFt) - tasTempAngle(oatC), 360);
export const rotationForAlt = (paFt: number, oatC: number) => mod(altTempAngle(oatC) - altPaAngle(paFt), 360);
export const daAtRotation = (r: number) => densityAltitudeFromRatio(Math.pow(10, -norm180(r) / 180));

// --- Rüzgâr yüzü ---
export type WindState = {
  az: number; // TRUE INDEX altındaki yön
  gs: number; // merkez deliğin altındaki sürat
  side: 'low' | 'high';
  mark: { dir: number; spd: number } | null;
};
/** İşaretin kart üzerinde okunan yeri: sürat yayı ve merkez hattından açı (sağ +) */
export function readMark(w: WindState) {
  if (!w.mark) return null;
  const a = (w.mark.dir - w.az) * RAD;
  const y = w.gs + w.mark.spd * Math.cos(a);
  const x = w.mark.spd * Math.sin(a);
  return { tas: Math.hypot(x, y), wca: Math.atan2(x, y) / RAD };
}

// --- Birimler ---
export const UNITS = {
  Mesafe: { NM: 1852, km: 1000, SM: 1609.344, m: 1, ft: 0.3048 },
  Hacim: { L: 1, 'US gal': 3.785412, 'Imp gal': 4.54609 },
  Kütle: { kg: 1, lb: 0.45359237 },
  Sürat: { kt: 1.852, 'km/h': 1, mph: 1.609344, 'm/s': 3.6, 'ft/min': 0.018288 },
  Basınç: { hPa: 1, inHg: 33.86389 },
} as const;
export const cToF = (c: number) => c * 1.8 + 32;
export const fToC = (f: number) => (f - 32) / 1.8;
