import React, { useState } from 'react';
import { ScrollView, Text, View, useWindowDimensions } from 'react-native';
import {
  type Chain, UNITS, cToF, casFromTas, densityAltitude, fToC, findWind, fmtHdg, pressureAltitude, solveChain,
  tasFromCas, trueAltitude, windComponents, windTriangle,
} from './math';
import { C } from './theme';
import { Btn, Field, Result, Segment, T, parse } from './ui';

type Vals = Record<string, string>;
const n = (x: number, d = 0) => x.toFixed(d).replace('.', ',');
const lr = (x: number) => (Math.abs(x) < 0.05 ? '0°' : `${n(Math.abs(x), 1).replace(',0', '')}° ${x > 0 ? 'R' : 'L'}`);
const ew = (x: number) => (Math.abs(x) < 0.05 ? '0°' : `${n(Math.abs(x), 1).replace(',0', '')}° ${x > 0 ? 'E' : 'W'}`);

// Yalnız yan yana dizilişte esner; telefonda dikey yığında yüksekliği bozmasın
const useCard = () => (useWindowDimensions().width >= 744 ? { flexGrow: 1, flexShrink: 1, flexBasis: 330, maxWidth: 820 } : null);
function Card({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <View style={{ backgroundColor: C.panel, borderRadius: 14, padding: 16, gap: 4, ...useCard() }}>
      <Text style={T.h2}>{title}</Text>
      {note && <Text style={T.dim}>{note}</Text>}
      {children}
    </View>
  );
}
const useVals = () => {
  const [v, set] = useState<Vals>({});
  const f = (k: string) => ({ value: v[k] ?? '', onChange: (t: string) => set((o) => ({ ...o, [k]: t })) });
  return { v, set, f, num: (k: string) => parse(v[k] ?? '') };
};
const Err = ({ s }: { s: string }) => <Text style={{ color: C.bad, fontSize: 15, marginTop: 6 }}>{s}</Text>;
const badHdg = (...a: (number | null)[]) => a.some((x) => x !== null && (x < 0 || x > 360));

function ChainCard({ title, note, names, signs }: {
  title: string; note: string; names: [string, string, string, string, string]; signs: [string, string];
}) {
  const { set, f, num } = useVals();
  const keys = ['a', 'd1', 'b', 'd2', 'c'] as const;
  const inp = Object.fromEntries(keys.map((k) => [k, num(k)])) as Chain;
  const out = solveChain(inp);
  const bad = badHdg(inp.a, inp.b, inp.c);
  const solved = keys.filter((k) => inp[k] === null && out[k] !== null);
  return (
    <Card title={title} note={note}>
      {keys.map((k, i) => <Field key={k} label={names[i]} unit="°" signs={i % 2 ? signs : undefined} {...f(k)} />)}
      {bad ? <Err s="Yönler 0–360 arasında olmalı." />
        : out.conflict ? <Err s="Girdiğin değerler birbiriyle çelişiyor. Birini sil, ben hesaplayayım." />
          : solved.map((k) => (
            <Result key={k} label={names[keys.indexOf(k)]} value={k[0] === 'd' ? (signs[0] === 'E' ? ew : lr)(out[k]!) : `${fmtHdg(out[k]!)}°`} />
          ))}
      <Btn title="Temizle" onPress={() => set({})} style={{ marginTop: 8 }} />
    </Card>
  );
}
function DriftCard() {
  const { set, f, num } = useVals();
  // DC, sürüklenmenin ters işaretlisi: DC girilirse sürüklenmeye çevrilir
  const dcIn = num('dc');
  const dIn = num('d');
  const d = dIn ?? (dcIn === null ? null : -dcIn);
  const inp = { a: num('th'), d1: d, b: num('tt'), d2: null, c: null };
  const o = solveChain(inp);
  const clash = o.conflict || (dIn !== null && dcIn !== null && Math.abs(dIn + dcIn) > 0.01);
  return (
    <Card title="T D DC T" note="Gerçek baş → sürüklenme → düzeltme → gerçek rota. Bildiğin iki değeri gir. R sağ, L sol.">
      <Field label="T  Gerçek baş (TH)" unit="°" {...f('th')} />
      <Field label="D  Sürüklenme (drift)" signs={['R', 'L']} {...f('d')} />
      <Field label="DC  Sürüklenme düzeltmesi" signs={['R', 'L']} {...f('dc')} />
      <Field label="T  Gerçek rota (TT)" unit="°" {...f('tt')} />
      {badHdg(inp.a, inp.b) ? <Err s="Yönler 0–360 arasında olmalı." />
        : clash ? <Err s="Girdiğin değerler çelişiyor. DC, sürüklenmenin ters yönlüsü olmalı." /> : (
          <>
            {inp.a === null && o.a !== null && <Result label="Gerçek baş" value={`${fmtHdg(o.a)}°`} />}
            {dIn === null && o.d1 !== null && <Result label="Sürüklenme" value={lr(o.d1)} />}
            {dcIn === null && o.d1 !== null && <Result label="Düzeltme (DC)" value={lr(-o.d1)} />}
            {inp.b === null && o.b !== null && <Result label="Gerçek rota" value={`${fmtHdg(o.b)}°`} />}
          </>
        )}
      <Btn title="Temizle" onPress={() => set({})} style={{ marginTop: 8 }} />
    </Card>
  );
}
function WindCard() {
  const { f, num } = useVals();
  const [tc, tas, wd, ws, v, d] = ['tc', 'tas', 'wd', 'ws', 'v', 'd'].map(num);
  const ok = tc !== null && tas !== null && wd !== null && ws !== null;
  const r = ok ? windTriangle(tc, tas, wd, ws) : null;
  const mh = r && v !== null ? r.th - v : null;
  return (
    <Card title="Rüzgâr üçgeni" note="Rota ve rüzgâr aynı referansta olmalı (ikisi de gerçek).">
      <Field label="Gerçek rota" unit="°" {...f('tc')} />
      <Field label="TAS" unit="kt" {...f('tas')} />
      <Field label="Rüzgâr yönü (geldiği)" unit="°" {...f('wd')} />
      <Field label="Rüzgâr hızı" unit="kt" {...f('ws')} />
      <Field label="Varyasyon (isteğe bağlı)" signs={['E', 'W']} {...f('v')} />
      <Field label="Deviasyon (isteğe bağlı)" signs={['E', 'W']} {...f('d')} />
      {badHdg(tc, wd) ? <Err s="Yönler 0–360 arasında olmalı." /> : ok && !r ? <Err s="Bu rüzgârda bu rota uçulamaz: rüzgâr TAS’a göre çok kuvvetli." /> : r && (
        <>
          <Result label="Yer hızı" value={`${n(r.gs)} kt`} />
          <Result label="WCA" value={lr(r.wca)} />
          <Result label="Gerçek baş" value={`${fmtHdg(r.th)}°`} />
          {mh !== null && <Result label="Manyetik baş" value={`${fmtHdg(mh)}°`} />}
          {mh !== null && d !== null && <Result label="Pusula başı" value={`${fmtHdg(mh - d)}°`} />}
        </>
      )}
    </Card>
  );
}
function FindWindCard() {
  const { f, num } = useVals();
  const [tc, th, tas, gs] = ['tc', 'th', 'tas', 'gs'].map(num);
  const ok = tc !== null && th !== null && tas !== null && gs !== null;
  const w = ok ? findWind(tc, th, tas, gs) : null;
  return (
    <Card title="Rüzgârı bul">
      <Field label="Gerçek rota" unit="°" {...f('tc')} />
      <Field label="Gerçek baş" unit="°" {...f('th')} />
      <Field label="TAS" unit="kt" {...f('tas')} />
      <Field label="Yer hızı" unit="kt" {...f('gs')} />
      {badHdg(tc, th) ? <Err s="Yönler 0–360 arasında olmalı." /> : w && <Result label="Rüzgâr" value={w.spd < 0.5 ? 'Sakin' : `${fmtHdg(w.dir)}° / ${n(w.spd)} kt`} />}
    </Card>
  );
}
function CrossCard() {
  const { f, num } = useVals();
  const [rw, wd, ws] = ['rw', 'wd', 'ws'].map(num);
  const c = rw !== null && wd !== null && ws !== null ? windComponents(rw, wd, ws) : null;
  return (
    <Card title="Pist rüzgâr bileşenleri">
      <Field label="Pist yönü" unit="°" placeholder="050" {...f('rw')} />
      <Field label="Rüzgâr yönü" unit="°" {...f('wd')} />
      <Field label="Rüzgâr hızı" unit="kt" {...f('ws')} />
      {badHdg(rw, wd) ? <Err s="Yönler 0–360 arasında olmalı. Pist 05 için 050 yaz." /> : c && (
        <>
          <Result label={c.head >= -0.05 ? 'Karşı rüzgâr' : 'Kuyruk rüzgârı'} value={`${n(Math.abs(c.head), 1)} kt`} />
          <Result label="Yan rüzgâr" value={`${n(Math.abs(c.cross), 1)} kt${Math.abs(c.cross) < 0.05 ? '' : c.cross > 0 ? ' sağdan' : ' soldan'}`} />
        </>
      )}
    </Card>
  );
}
function TimeCard() {
  const { f, num } = useVals();
  const [d, t, g, ff, fuel] = ['d', 't', 'g', 'ff', 'fuel'].map(num);
  const time = t ?? (d !== null && g ? (d / g) * 60 : null);
  const given = [d, t, g].filter((x) => x !== null).length;
  const hm = (m: number) => `${Math.floor(Math.round(m) / 60)}:${String(Math.round(m) % 60).padStart(2, '0')}`;
  return (
    <Card title="Zaman, hız, mesafe, yakıt" note="Mesafe, süre ve hızdan ikisini gir; üçüncüsü hesaplanır.">
      <Field label="Mesafe" unit="NM" {...f('d')} />
      <Field label="Süre" unit="dk" {...f('t')} />
      <Field label="Yer hızı" unit="kt" {...f('g')} />
      <Field label="Sarfiyat (saatlik)" unit="/saat" {...f('ff')} />
      <Field label="Eldeki yakıt" unit="" {...f('fuel')} />
      {given === 3 ? <Err s="Üç değer de dolu. Hesaplanmasını istediğini sil." /> : (
        <>
          {d === null && t !== null && g !== null && <Result label="Mesafe" value={`${n((g * t) / 60, 1)} NM`} />}
          {t === null && time !== null && <Result label="Süre" value={`${n(time, 1)} dk (${hm(time)})`} />}
          {g === null && d !== null && !!t && <Result label="Yer hızı" value={`${n((d / t) * 60)} kt`} />}
          {ff !== null && time !== null && <Result label="Yakılan yakıt" value={n((ff * time) / 60, 1)} />}
          {!!ff && fuel !== null && <Result label="Havada kalış" value={hm((fuel / ff) * 60)} />}
        </>
      )}
    </Card>
  );
}
function AltCard() {
  const { f, num } = useVals();
  const [alt, qnh, pa0, t, cas, tas, st] = ['alt', 'qnh', 'pa', 't', 'cas', 'tas', 'st'].map(num);
  const pa = pa0 ?? (alt !== null && qnh ? pressureAltitude(alt, qnh) : null);
  const ok = pa !== null && t !== null && t > -100 && pa < 65000;
  return (
    <Card title="TAS, yoğunluk ve gerçek irtifa" note="Basınç irtifasını bilmiyorsan irtifa ve QNH gir.">
      <Field label="Gösterge irtifası" unit="ft" {...f('alt')} />
      <Field label="QNH" unit="hPa" {...f('qnh')} />
      <Field label="Basınç irtifası" unit="ft" {...f('pa')} />
      <Field label="Dış hava sıcaklığı °C" signs={['+', '−']} {...f('t')} />
      <Field label="CAS" unit="kt" {...f('cas')} />
      <Field label="TAS (CAS bulmak için)" unit="kt" {...f('tas')} />
      <Field label="QNH istasyonu rakımı" unit="ft" placeholder="0" {...f('st')} />
      {pa0 === null && pa !== null && <Result label="Basınç irtifası" value={`${n(pa)} ft`} />}
      {ok && (
        <>
          <Result label="Yoğunluk irtifası" value={`${n(densityAltitude(pa, t))} ft`} />
          {cas !== null && <Result label="TAS" value={`${n(tasFromCas(cas, pa, t), 1)} kt`} />}
          {tas !== null && <Result label="Gereken CAS" value={`${n(casFromTas(tas, pa, t), 1)} kt`} />}
          {alt !== null && <Result label="Gerçek irtifa" value={`${n(trueAltitude(alt, pa, t, st ?? 0))} ft`} />}
        </>
      )}
      <Text style={T.dim}>Mekanik alet gibi sıkıştırılabilirlik düzeltmesi içermez; yaklaşık 200 kt CAS üstünde TAS biraz yüksek çıkar.</Text>
    </Card>
  );
}
type Q = keyof typeof UNITS;
function UnitCard() {
  const { f, num } = useVals();
  const [q, setQ] = useState<Q | 'Sıcaklık'>('Mesafe');
  const [from, setFrom] = useState('NM');
  const x = num('x');
  const table = q === 'Sıcaklık' ? null : (UNITS[q] as Record<string, number>);
  const names = table ? Object.keys(table) : ['°C', '°F'];
  const conv = (to: string) => (table ? (x! * table[from]) / table[to] : to === '°F' ? cToF(x!) : fToC(x!));
  const all = [...Object.keys(UNITS), 'Sıcaklık'] as (Q | 'Sıcaklık')[];
  const pick = (k: typeof q) => { setQ(k); setFrom(k === 'Sıcaklık' ? '°C' : Object.keys(UNITS[k])[0]); };
  return (
    <Card title="Birim çevirme">
      <View style={{ gap: 6, marginVertical: 8 }}>
        <Segment items={all.slice(0, 3).map((k) => [k, k])} value={q} onChange={pick} />
        <Segment items={all.slice(3).map((k) => [k, k])} value={q} onChange={pick} />
      </View>
      <Segment items={names.map((k) => [k, k])} value={from} onChange={setFrom} />
      <Field label="Değer" unit={from} signs={q === 'Sıcaklık' ? ['+', '−'] : undefined} {...f('x')} />
      {x !== null && names.filter((k) => k !== from).map((k) => {
        const y = conv(k);
        return <Result key={k} label={k} value={n(y, Math.abs(y) < 100 ? 2 : 1)} />;
      })}
    </Card>
  );
}

type Tab = 'hdg' | 'wind' | 'nav' | 'air' | 'unit';
export function Calc() {
  const [tab, setTab] = useState<Tab>('hdg');
  const cols = useWindowDimensions().width >= 744; // tablette kartlar yan yana
  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: 16, paddingBottom: 10, width: '100%', maxWidth: 852, alignSelf: 'center' }}>
        <Segment<Tab> items={[['hdg', 'Baş'], ['wind', 'Rüzgâr'], ['nav', 'Seyir'], ['air', 'Hava'], ['unit', 'Birim']]} value={tab} onChange={setTab} />
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets contentContainerStyle={[{ padding: 16, paddingTop: 4, gap: 14 }, cols && { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'center' }]}>
        {tab === 'hdg' && <>
          <ChainCard title="C D M V T" note="Bildiklerini gir (örneğin C, D, V ya da T, V, D); kalanlar iki yönde de hesaplanır. E doğu, W batı."
            names={['C  Pusula (compass)', 'D  Deviasyon', 'M  Manyetik', 'V  Varyasyon', 'T  Gerçek (true)']} signs={['E', 'W']} />
          <DriftCard />
        </>}
        {tab === 'wind' && <><WindCard /><FindWindCard /><CrossCard /></>}
        {tab === 'nav' && <TimeCard />}
        {tab === 'air' && <AltCard />}
        {tab === 'unit' && <UnitCard />}
      </ScrollView>
    </View>
  );
}
