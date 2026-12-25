import {
  type WindState, densityAltitude, findWind, fmtHdg, hdg, isaTempC, norm180, readMark, rotationFor,
  rotationForAlt, rotationForTas, tasFromCas, trueAltitude, windTriangle,
} from './math.ts';

export type InstState = { r: number; wind: WindState };
export type Step = {
  text: string;
  /** Alet bu adımın istediği konumda mı? Yoksa yalnız okuma adımıdır. */
  check?: (s: InstState) => boolean;
  /** Aleti doğru konuma getirir */
  demo?: (s: InstState) => InstState;
};
export type Ask = { label: string; answer: number; tol: number; unit: string; kind: 'num' | 'hdg' | 'signed' };
export type Problem = { text: string; steps: Step[]; asks: Ask[]; why: string };
export type Lesson = { id: string; title: string; face: 'front' | 'wind' | 'none'; intro: string; make: () => Problem };

export const START: InstState = { r: 0, wind: { az: 360, gs: 120, side: 'low', mark: null } };

const pick = (lo: number, hi: number, step = 1) => lo + step * Math.floor(Math.random() * ((hi - lo) / step + 1));
const n0 = (x: number) => String(Math.round(x));
const num = (label: string, answer: number, unit: string, rel = 0.02): Ask => ({
  label, answer, unit, tol: Math.max(Math.abs(answer) * rel, 0.5), kind: 'num',
});
const EW = (v: number) => `${Math.abs(Math.round(v))}°${v === 0 ? '' : v > 0 ? 'E' : 'W'}`;
const LR = (v: number) => `${Math.abs(Math.round(v))}°${v === 0 ? '' : v > 0 ? 'R' : 'L'}`;

const turn = (text: string, r: number): Step => ({
  text,
  check: (s) => Math.abs(norm180(s.r - r)) < 0.8,
  demo: (s) => ({ ...s, r }),
});
const windStep = (text: string, ok: (w: WindState) => boolean, to: (w: WindState) => WindState): Step => ({
  text,
  check: (s) => ok(s.wind),
  demo: (s) => ({ ...s, wind: to(s.wind) }),
});
const near = (a: number, b: number, t = 1.2) => Math.abs(norm180(a - b)) <= t;

export const LESSONS: Lesson[] = [
  {
    id: 'scale', title: 'Ölçeği okumak', face: 'front',
    intro:
      'Dış ve iç halkada aynı logaritmik ölçek var. Rakamlar yalnızca basamakları verir: “12” yazısı 1,2 de olabilir, 12, 120 ya da 1200 de. Virgülün yerini sen, kabaca tahmin ederek koyarsın. Kutu içindeki 10 başlangıç noktasıdır. Çarpma için iç 10’u birinci sayının altına getir; ikinci sayıyı içte bul, sonucu dışta oku.',
    make: () => {
      const a = pick(12, 24);
      const b = pick(3, 8) * 5;
      return {
        text: `${a} × ${b} kaç eder?`,
        steps: [
          turn(`Diski çevir: içteki 10, dıştaki ${a} ile hizalansın.`, rotationFor(a, 10)),
          { text: `İç ölçekte ${b} sayısını bul ve tam karşısındaki dış değeri oku. Kabaca tahmin ederek virgülü yerleştir.` },
        ],
        asks: [num('Sonuç', a * b, '')],
        why: `${a} × ${b} = ${a * b}. Oran hiç değişmez: ${a}/10 = sonuç/${b}.`,
      };
    },
  },
  {
    id: 'time', title: 'Süre bulmak', face: 'front',
    intro:
      'Siyah büyük ok 60 dakikadır, yani hız oku. Oku dış ölçekte yer hızına getirince bütün cetvel o hız için kurulmuş olur: dışta mesafe, içte dakika.',
    make: () => {
      const gs = pick(80, 180, 5);
      const d = pick(20, 150, 5);
      return {
        text: `Yer hızı ${gs} kt, mesafe ${d} NM. Kaç dakika sürer?`,
        steps: [
          turn(`Siyah hız okunu (iç 60) dıştaki ${gs} değerine getir.`, rotationFor(gs, 60)),
          { text: `Dışta ${d} değerini bul, altındaki iç ölçekten dakikayı oku.` },
        ],
        asks: [num('Süre', (d / gs) * 60, 'dk')],
        why: `${d} ÷ ${gs} × 60 = ${n0((d / gs) * 60)} dk.`,
      };
    },
  },
  {
    id: 'speed', title: 'Yer hızı bulmak', face: 'front',
    intro: 'Bu kez mesafe ve süre biliniyor. İkisini karşılıklı getirirsin, hız oku sana yer hızını gösterir.',
    make: () => {
      const t = pick(8, 40);
      const gs = pick(80, 180, 2);
      const d = Math.max(5, Math.round((gs * t) / 60));
      const ans = (d / t) * 60;
      return {
        text: `İki nokta arası ${d} NM, ${t} dakikada geçtin. Yer hızın kaç?`,
        steps: [
          turn(`İçteki ${t} dakikayı dıştaki ${d} mesafesinin altına getir.`, rotationFor(d, t)),
          { text: 'Siyah hız okunun gösterdiği dış değeri oku.' },
        ],
        asks: [num('Yer hızı', ans, 'kt')],
        why: `${d} ÷ ${t} × 60 = ${n0(ans)} kt.`,
      };
    },
  },
  {
    id: 'fuel', title: 'Yakıt hesabı', face: 'front',
    intro:
      'Süre hesabının aynısı; mesafe yerine yakıt, hız yerine saatlik sarfiyat koyarsın. Bir saatten uzun sürelerde en içteki saat halkası (1:30, 2:00…) işini kolaylaştırır.',
    make: () => {
      const f = pick(6, 14);
      const t = pick(60, 210, 5);
      const hm = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
      return {
        text: `Sarfiyat ${f} gal/saat, uçuş süresi ${hm}. Kaç galon yakarsın?`,
        steps: [
          turn(`Siyah oku dıştaki ${f} değerine getir.`, rotationFor(f, 60)),
          { text: `İçte ${t} dakikayı (saat halkasında ${hm}) bul, karşısındaki dış değeri oku.` },
        ],
        asks: [{ ...num('Yakıt', (f * t) / 60, 'gal'), tol: Math.max(0.3, (f * t) / 60 * 0.02) }],
        why: `${f} × ${t} ÷ 60 = ${((f * t) / 60).toFixed(1)} gal.`,
      };
    },
  },
  {
    id: 'convert', title: 'NM → km dönüşümü', face: 'front',
    intro:
      'Dış ölçekte küçük oklar var: NAUT (66), STAT (76) ve KM (122). Elindeki değeri içte kendi okunun altına getirirsin, diğer oklardan karşılıklarını okursun. LITERS, U.S. GAL ve IMP. GAL okları da aynı mantıkla çalışır.',
    make: () => {
      const d = pick(20, 95, 5);
      return {
        text: `${d} NM kaç km ve kaç statute mile eder?`,
        steps: [
          turn(`İçteki ${d} değerini dıştaki NAUT okunun altına getir.`, rotationFor(66, d)),
          { text: 'Dıştaki KM okunun altındaki iç değeri oku: km.' },
          { text: 'Dıştaki STAT okunun altındaki iç değeri oku: statute mile.' },
        ],
        asks: [num('Kilometre', d * 1.852, 'km'), num('Statute mile', d * 1.15078, 'SM')],
        why: `1 NM = 1,852 km = 1,151 SM. ${d} NM = ${n0(d * 1.852)} km = ${n0(d * 1.15078)} SM.`,
      };
    },
  },
  {
    id: 'tas', title: 'TAS ve yoğunluk irtifası', face: 'front',
    intro:
      'Sağdaki pencereyi kullan (FOR TRUE AIRSPEED). Hava sıcaklığını basınç irtifasının karşısına getir. Aynı anda iki sonuç çıkar: ortadaki pencerede yoğunluk irtifası, ölçekte ise CAS’ın (iç) karşısında TAS (dış).',
    make: () => {
      const pa = pick(2, 10) * 1000;
      const t = Math.round((isaTempC(pa) + pick(-10, 20, 5)) / 5) * 5;
      const cas = pick(90, 160, 5);
      const da = densityAltitude(pa, t);
      return {
        text: `Basınç irtifası ${pa} ft, OAT ${t}°C, CAS ${cas} kt. TAS ve yoğunluk irtifası?`,
        steps: [
          turn(`Sağ pencerede ${t}°C çizgisini ${pa / 1000} (bin ft) çizgisinin karşısına getir.`, rotationForTas(pa, t)),
          { text: 'Ortadaki DENSITY ALTITUDE penceresinde okun gösterdiği değeri oku (bin ft).' },
          { text: `İçte CAS ${cas} değerini bul, karşısındaki dış değer TAS’tır.` },
        ],
        asks: [
          num('TAS', tasFromCas(cas, pa, t), 'kt'),
          { label: 'Yoğunluk irtifası', answer: da, tol: 500, unit: 'ft', kind: 'num' },
        ],
        why: `TAS ≈ ${n0(tasFromCas(cas, pa, t))} kt, yoğunluk irtifası ≈ ${n0(da / 100) + '00'} ft. Kaba kontrol: TAS her 1000 ft’te yaklaşık %2 artar.`,
      };
    },
  },
  {
    id: 'alt', title: 'Gerçek irtifa', face: 'front',
    intro:
      'Soldaki pencere (FOR ALTITUDE COMPUTATIONS). Hava standarttan soğuksa gerçekte altimetrenin gösterdiğinden daha alçaktasın. Sıcaklığı basınç irtifasının karşısına getir; içte kalibre irtifa, dışta gerçek irtifa okunur.',
    make: () => {
      const pa = pick(6, 18) * 1000;
      const ca = pa + pick(-1, 1) * 500;
      const t = Math.round((isaTempC(pa) + pick(-20, 15, 5)) / 5) * 5;
      const ta = trueAltitude(ca, pa, t);
      return {
        text: `Basınç irtifası ${pa} ft, OAT ${t}°C, kalibre irtifa ${ca} ft. Gerçek irtifa? (İstasyon deniz seviyesinde)`,
        steps: [
          turn(`Sol pencerede ${t}°C çizgisini ${pa / 1000} (bin ft) çizgisinin karşısına getir.`, rotationForAlt(pa, t)),
          { text: `İçte ${ca / 1000} (CAL. ALT.) değerini bul, karşısındaki dış değer gerçek irtifadır (TRUE ALT.).` },
        ],
        asks: [num('Gerçek irtifa', ta, 'ft', 0.015)],
        why: `ISA sıcaklığı ${n0(isaTempC(pa))}°C. Her 10°C sapma yaklaşık %4 fark yapar; sonuç ≈ ${n0(ta / 10) + '0'} ft.`,
      };
    },
  },
  {
    id: 'wind', title: 'Rüzgâr üçgeni: GS ve WCA', face: 'wind',
    intro:
      'Arka yüz. Sıra hep aynı: rüzgâr yönü → işaret koy → rota → işareti TAS yayına kaydır → oku. Merkez delik yer hızını, işaretin merkez hattına uzaklığı rüzgâr düzeltme açısını (WCA) verir. İşaret sağdaysa WCA sağa (+), soldaysa sola (−).',
    make: () => {
      let tc = 0, wd = 0, ws = 0, tas = 0;
      let res: ReturnType<typeof windTriangle> = null;
      while (!res || Math.abs(res.wca) < 2) {
        tc = pick(5, 360, 5); wd = pick(10, 360, 10); ws = pick(10, 40, 5); tas = pick(100, 160, 5);
        res = windTriangle(tc, tas, wd, ws);
      }
      const { wca, gs, th } = res;
      const marked = (w: WindState) => !!w.mark && near(w.mark.dir, wd) && Math.abs(w.mark.spd - ws) <= 1;
      return {
        text: `Gerçek rota ${fmtHdg(tc)}°, TAS ${tas} kt, rüzgâr ${fmtHdg(wd)}°/${ws} kt. Yer hızı, WCA ve gerçek baş?`,
        steps: [
          windStep(`Çemberi çevir: ${fmtHdg(wd)}° TRUE INDEX’in altına gelsin.`, (w) => near(w.az, wd) || marked(w), (w) => ({ ...w, az: wd })),
          windStep(`Rüzgâr hızını ${ws} kt yap ve “İşaretle”ye bas. Nokta merkezin ${ws} kt yukarısına konur.`, marked,
            (w) => ({ ...w, az: wd, mark: { dir: wd, spd: ws } })),
          windStep(`Çemberi çevir: rota ${fmtHdg(tc)}° TRUE INDEX’in altına gelsin.`, (w) => near(w.az, tc), (w) => ({ ...w, az: tc })),
          windStep(`Kartı kaydır: işaret ${tas} kt yayının üstüne otursun.`,
            (w) => { const m = readMark(w); return !!m && near(w.az, tc) && Math.abs(m.tas - tas) <= 1.2; },
            (w) => ({ ...w, side: 'low', az: tc, gs })),
          { text: 'Merkez deliğin altındaki sürat yer hızıdır. İşaretle merkez hattı arasındaki açı WCA’dır.' },
          { text: 'Gerçek baş = rota + WCA (sağ +, sol −).' },
        ],
        asks: [
          { label: 'Yer hızı', answer: gs, tol: 2.5, unit: 'kt', kind: 'num' },
          { label: 'WCA (sol −)', answer: wca, tol: 1.2, unit: '°', kind: 'signed' },
          { label: 'Gerçek baş', answer: th, tol: 1.7, unit: '°', kind: 'hdg' },
        ],
        why: `GS ${n0(gs)} kt, WCA ${LR(wca)}, baş ${fmtHdg(th)}°.`,
      };
    },
  },
  {
    id: 'findwind', title: 'Havada rüzgârı bulmak', face: 'wind',
    intro:
      'Üçgenin tersi. Rotanı, başını, TAS’ı ve yer hızını biliyorsun; rüzgârı arıyorsun. Rotayı indekse, yer hızını merkeze getir; TAS yayı ile WCA çizgisinin kesiştiği yer rüzgâr işaretidir. Çemberi, işaret merkez hattının üst tarafına gelene kadar çevirip yönü ve hızı okursun.',
    make: () => {
      let tc = 0, th = 0, tas = 0, gs = 0, w = { dir: 0, spd: 0 };
      do {
        tc = pick(5, 360, 5); tas = pick(100, 150, 5);
        th = hdg(tc + pick(3, 10) * (Math.random() < 0.5 ? -1 : 1));
        gs = tas + pick(-20, 20, 5);
        w = findWind(tc, th, tas, gs);
      } while (w.spd < 12 || w.spd > 40);
      const wca = norm180(th - tc);
      return {
        text: `Rota ${fmtHdg(tc)}°, gerçek baş ${fmtHdg(th)}°, TAS ${tas} kt, yer hızı ${gs} kt. Rüzgâr nereden, kaç kt?`,
        steps: [
          windStep(`Rota ${fmtHdg(tc)}° değerini TRUE INDEX’in altına getir.`, (s) => near(s.az, tc), (s) => ({ ...s, az: tc })),
          windStep(`Kartı kaydır: merkezin altında ${gs} kt olsun.`, (s) => Math.abs(s.gs - gs) <= 1.2, (s) => ({ ...s, side: 'low', gs })),
          windStep(
            `WCA = baş − rota = ${LR(wca)}. ${tas} kt yayı ile ${Math.abs(wca)}° ${wca > 0 ? 'sağ' : 'sol'} çizgisinin kesiştiği yere dokunarak işaret koy.`,
            (s) => { const m = readMark(s); return !!m && near(s.az, tc) && Math.abs(m.tas - tas) <= 2.5 && Math.abs(m.wca - wca) <= 1.2; },
            (s) => ({ ...s, side: 'low', az: tc, gs, mark: { ...w } })),
          windStep('Çemberi çevir: işaret merkez hattının üst kısmına gelsin.',
            (s) => !!s.mark && near(s.az, s.mark.dir, 2) && near(s.mark.dir, w.dir, 10), (s) => ({ ...s, az: w.dir, mark: { ...w } })),
          { text: 'İndeksin altındaki yön rüzgâr yönü, merkezden işarete kadar olan sürat farkı rüzgâr hızıdır.' },
        ],
        asks: [
          { label: 'Rüzgâr yönü', answer: w.dir, tol: 7, unit: '°', kind: 'hdg' },
          { label: 'Rüzgâr hızı', answer: w.spd, tol: 3, unit: 'kt', kind: 'num' },
        ],
        why: `Rüzgâr ${fmtHdg(w.dir)}°/${n0(w.spd)} kt.`,
      };
    },
  },
  {
    id: 'cdmvt', title: 'C D M V T', face: 'none',
    intro:
      'Pusuladan gerçeğe: Compass → Deviation → Magnetic → Variation → True. Bu yönde giderken doğu (E) eklenir, batı (W) çıkarılır. Gerçekten pusulaya dönerken tam tersi: E çıkar, W ekle (“East is least, West is best”).',
    make: () => {
      const v = pick(-12, 12);
      const d = pick(-4, 4);
      const rev = Math.random() < 0.5;
      const a = pick(1, 360);
      const c = rev ? hdg(a - v - d) : a;
      const m = hdg(c + d);
      const t = hdg(m + v);
      return rev
        ? {
            text: `Gerçek baş ${fmtHdg(t)}°, varyasyon ${EW(v)}, deviasyon ${EW(d)}. Manyetik ve pusula başı?`,
            steps: [{ text: 'M = T − V (E çıkar, W ekle)' }, { text: 'C = M − D (E çıkar, W ekle)' }],
            asks: [
              { label: 'Manyetik', answer: m, tol: 0.5, unit: '°', kind: 'hdg' },
              { label: 'Pusula', answer: c, tol: 0.5, unit: '°', kind: 'hdg' },
            ],
            why: `T ${fmtHdg(t)} → V ${EW(v)} → M ${fmtHdg(m)} → D ${EW(d)} → C ${fmtHdg(c)}`,
          }
        : {
            text: `Pusula başı ${fmtHdg(c)}°, deviasyon ${EW(d)}, varyasyon ${EW(v)}. Manyetik ve gerçek baş?`,
            steps: [{ text: 'M = C + D (E ekle, W çıkar)' }, { text: 'T = M + V (E ekle, W çıkar)' }],
            asks: [
              { label: 'Manyetik', answer: m, tol: 0.5, unit: '°', kind: 'hdg' },
              { label: 'Gerçek', answer: t, tol: 0.5, unit: '°', kind: 'hdg' },
            ],
            why: `C ${fmtHdg(c)} → D ${EW(d)} → M ${fmtHdg(m)} → V ${EW(v)} → T ${fmtHdg(t)}`,
          };
    },
  },
  {
    id: 'drift', title: 'T D DC T: baş, sürüklenme, rota', face: 'none',
    intro:
      'Rüzgâr uçağı başının gösterdiği yönden kaydırır; bu kayma sürüklenmedir (Drift). Gerçek baş + sürüklenme = gerçek rota (sağ +, sol −). Sürüklenme düzeltmesi (DC) aynı açının ters işaretlisidir: gerçek rota + DC = gerçek baş.',
    make: () => {
      const d = pick(2, 15) * (Math.random() < 0.5 ? -1 : 1);
      const th = pick(1, 360);
      const tt = hdg(th + d);
      return Math.random() < 0.5
        ? {
            text: `Gerçek baş ${fmtHdg(th)}°, sürüklenme ${LR(d)}. Gerçek rota ve düzeltme açısı (DC)?`,
            steps: [{ text: 'Rota = baş + sürüklenme (R ekle, L çıkar)' }, { text: 'DC = sürüklenmenin ters işaretlisi' }],
            asks: [
              { label: 'Gerçek rota', answer: tt, tol: 0.5, unit: '°', kind: 'hdg' },
              { label: 'DC (sol −)', answer: -d, tol: 0.5, unit: '°', kind: 'signed' },
            ],
            why: `${fmtHdg(th)} ${d > 0 ? '+' : '−'} ${Math.abs(d)} = ${fmtHdg(tt)}. DC ${LR(-d)}.`,
          }
        : {
            text: `İstenen gerçek rota ${fmtHdg(tt)}°, beklenen sürüklenme ${LR(d)}. DC ve uçulacak gerçek baş?`,
            steps: [{ text: 'DC = sürüklenmenin ters işaretlisi' }, { text: 'Baş = rota + DC (R ekle, L çıkar)' }],
            asks: [
              { label: 'DC (sol −)', answer: -d, tol: 0.5, unit: '°', kind: 'signed' },
              { label: 'Gerçek baş', answer: th, tol: 0.5, unit: '°', kind: 'hdg' },
            ],
            why: `DC ${LR(-d)}. ${fmtHdg(tt)} ${d < 0 ? '+' : '−'} ${Math.abs(d)} = ${fmtHdg(th)}.`,
          };
    },
  },
];

export const isRight = (a: Ask, v: number) =>
  a.kind === 'hdg' ? Math.abs(norm180(v - a.answer)) <= a.tol : Math.abs(v - a.answer) <= a.tol;
export const fmtAnswer = (a: Ask) =>
  a.kind === 'hdg' ? `${fmtHdg(a.answer)}°`
    : a.kind === 'signed' ? LR(a.answer)
      : `${a.answer < 20 ? a.answer.toFixed(1) : n0(a.answer)} ${a.unit}`;

// --- Aralıklı tekrar: doğru yaptıkça ara açılır, yanlışta başa döner ---
export type Progress = Record<string, { level: number; last: number }>;
export const GAPS = [1, 3, 7, 14, 30, 60];
const DAY = 86400000;
export const recordResult = (p: Progress, id: string, ok: boolean, now = Date.now()): Progress => {
  const cur = p[id];
  if (!ok) return { ...p, [id]: { level: 0, last: now } };
  // Aynı oturumda üst üste çözmek arayı açmasın
  const due = !cur || dueIn(cur, now) <= 0;
  return due ? { ...p, [id]: { level: cur ? Math.min(cur.level + 1, GAPS.length - 1) : 0, last: now } } : p;
};
/** Tekrara kalan gün (<=0: zamanı geldi) */
export const dueIn = (e: { level: number; last: number }, now = Date.now()) =>
  Math.ceil((e.last + GAPS[e.level] * DAY - now) / DAY);
