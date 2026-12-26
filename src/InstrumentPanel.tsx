import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { FrontFace, SIDES, WindFace } from './Instruments';
import type { InstState } from './lessons';
import { daAtRotation, fmtHdg, hdg, mod, outerOver, readMark, type WindState } from './math';
import { Btn, Segment, Stepper, T } from './ui';

const g3 = (v: number) => v.toFixed(1);
/** Aletin o anki okumaları; hem ekranda hem Claude'a bağlam olarak kullanılır */
export function describe(st: InstState, face: 'front' | 'wind') {
  if (face === 'front') {
    const da = daAtRotation(st.r);
    return `Hız oku (60) → ${g3(outerOver(st.r, 60))} · iç 10 → ${g3(outerOver(st.r, 10))} · DA ${da > -12000 && da < 45000 ? `${Math.round(da / 100) * 100} ft` : '–'}`;
  }
  const m = readMark(st.wind);
  return `İndeks ${fmtHdg(st.wind.az)}° · merkez ${Math.round(st.wind.gs)} kt` +
    (m ? ` · işaret ${Math.round(m.tas)} kt yayında, ${Math.abs(m.wca).toFixed(1)}° ${m.wca >= 0 ? 'sağda' : 'solda'}` : ' · işaret yok');
}

export function InstrumentPanel({ st, set, face, size, compact, aside, top, bottom }: {
  st: InstState; set: (s: InstState) => void; face: 'front' | 'wind'; size: number; compact?: boolean;
  /** Yatay tablet: alet solda, geri kalan her şey sağ sütunda */
  aside?: boolean; top?: React.ReactNode; bottom?: React.ReactNode;
}) {
  const [show, setShow] = useState(false);
  const [ws, setWs] = useState(20);
  const w = st.wind;
  const setW = (p: Partial<WindState>) => set({ ...st, wind: { ...w, ...p } });
  const lim = SIDES[w.side];
  const instrument = (
      <View style={{ alignItems: 'center' }}>
        {face === 'front'
          ? <FrontFace size={size} r={st.r} onChange={(r) => set({ ...st, r })} />
          : <WindFace size={size} w={w} onChange={(wind) => set({ ...st, wind })} />}
      </View>
  );
  const controls = (
    <View style={{ gap: 10 }}>
      {face === 'front' ? (
        <View style={[T.row, { justifyContent: 'center' }]}>
          <Btn title="↺ ince" label="Saat yönünün tersine ince ayar" onPress={() => set({ ...st, r: mod(st.r - 0.25, 360) })} />
          <Btn title={show ? 'Değerleri gizle' : 'Değerleri göster'} onPress={() => setShow(!show)} />
          <Btn title="ince ↻" label="Saat yönünde ince ayar" onPress={() => set({ ...st, r: mod(st.r + 0.25, 360) })} />
        </View>
      ) : (
        <>
          <View style={{ flexDirection: 'row' }}>
            <Stepper label="Çember" value={`${fmtHdg(w.az)}°`} step={1} onStep={(d) => setW({ az: hdg(Math.round(w.az + d)) })} />
            <Stepper label="Merkez kt" value={String(Math.round(w.gs))} step={1}
              onStep={(d) => setW({ gs: Math.max(lim.min, Math.min(lim.max, Math.round(w.gs + d))) })} />
            <Stepper label="Rüzgâr kt" value={String(ws)} step={1} onStep={(d) => setWs(Math.max(1, Math.min(140, ws + d)))} />
          </View>
          <View style={[T.row, { justifyContent: 'center' }]}>
            <Btn title="İşaretle" kind="main" label="Rüzgâr işaretini merkezin üstüne koy" onPress={() => setW({ mark: { dir: w.az, spd: ws } })} />
            <Btn title="Sil" label="İşareti sil" disabled={!w.mark} onPress={() => setW({ mark: null })} />
            <Btn title={show ? 'Değerleri gizle' : 'Değerleri göster'} onPress={() => setShow(!show)} />
          </View>
          {!compact && (
            <Segment items={[['low', SIDES.low.name], ['high', SIDES.high.name]]} value={w.side}
              onChange={(side) => setW({ side, gs: Math.max(SIDES[side].min, Math.min(SIDES[side].max, w.gs)) })} />
          )}
        </>
      )}
      {show && <Text style={[T.dim, { textAlign: 'center' }]}>{describe(st, face)}</Text>}
    </View>
  );
  if (aside) return (
    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, gap: 16 }}>
      {instrument}
      <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets style={{ flex: 1, alignSelf: 'stretch' }}
        contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', gap: 14, paddingVertical: 14, paddingRight: 8 }}>
        {top}{controls}{bottom}
      </ScrollView>
    </View>
  );
  return <View style={{ gap: 12 }}>{top}{instrument}{controls}{bottom}</View>;
}
