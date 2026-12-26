import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type ViewStyle } from 'react-native';
import { C } from './theme';

/** Metin ağırlıklı ekranlar tablette okunur genişlikte ortalanır */
export const COLUMN = { width: '100%', maxWidth: 820, alignSelf: 'center' } as const;
export const T = StyleSheet.create({
  h1: { color: C.text, fontSize: 28, fontWeight: '700' },
  h2: { color: C.text, fontSize: 18, fontWeight: '700' },
  p: { color: C.text, fontSize: 16, lineHeight: 23 },
  dim: { color: C.dim, fontSize: 14, lineHeight: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
export function Btn({ title, onPress, kind = 'soft', disabled, style, label }: {
  title: string; onPress: () => void; kind?: 'main' | 'soft'; disabled?: boolean; style?: ViewStyle; label?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={label ?? title} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [s.btn, kind === 'main' && { backgroundColor: C.amber }, (pressed || disabled) && { opacity: 0.5 }, style]}>
      <Text style={[s.btnT, kind === 'main' && { color: C.ink }]}>{title}</Text>
    </Pressable>
  );
}
export function Segment<K extends string>({ items, value, onChange }: { items: [K, string][]; value: K; onChange: (k: K) => void }) {
  return (
    <View style={s.seg}>
      {items.map(([k, t]) => (
        <Pressable key={k} accessibilityRole="button" accessibilityState={{ selected: k === value }} onPress={() => onChange(k)}
          style={[s.segI, k === value && { backgroundColor: C.amber }]}>
          <Text style={{ color: k === value ? C.ink : C.text, fontWeight: '600', fontSize: 14 }}>{t}</Text>
        </Pressable>
      ))}
    </View>
  );
}
/** Basılı tutunca hızlanan − / + düğmeleri */
export function Stepper({ label, value, step, onStep }: { label: string; value: string; step: number; onStep: (d: number) => void }) {
  const fn = useRef(onStep);
  fn.current = onStep;
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const stop = () => clearInterval(timer.current);
  useEffect(() => stop, []);
  const b = (d: number, t: string) => (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label} ${d > 0 ? 'artır' : 'azalt'}`} hitSlop={4}
      onPress={() => fn.current(d)} delayLongPress={300} onPressOut={stop}
      onLongPress={() => { stop(); timer.current = setInterval(() => fn.current(d), 60); }}
      style={({ pressed }) => [s.step, pressed && { opacity: 0.5 }]}>
      <Text style={s.btnT}>{t}</Text>
    </Pressable>
  );
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Text style={[T.dim, { fontSize: 13 }]} numberOfLines={1}>{label}</Text>
      <View style={[T.row, { gap: 4 }]}>
        {b(-step, '−')}
        <Text style={s.stepV}>{value}</Text>
        {b(step, '+')}
      </View>
    </View>
  );
}
/** Türkçe klavye virgülü dahil; boş ya da geçersizse null */
export const parse = (t: string) => {
  const x = t.trim().replace(',', '.').replace('−', '-');
  return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(x) ? Number(x) : null;
};
/** signs verilirse [pozitif, negatif] harfli işaret düğmesi çıkar, ör. ['E','W'] */
export function Field({ label, unit, value, onChange, signs, placeholder }: {
  label: string; unit?: string; value: string; onChange: (v: string) => void; signs?: [string, string]; placeholder?: string;
}) {
  // İşaret, rakam girilmeden de seçilebilsin
  const [neg, setNeg] = useState(value.startsWith('-'));
  useEffect(() => { if (value) setNeg(value.startsWith('-')); }, [value]);
  const body = value.replace('-', '');
  return (
    <View style={s.field}>
      <Text style={[T.p, { flex: 1, fontSize: 15 }]}>{label}</Text>
      <TextInput
        accessibilityLabel={label} value={body} placeholder={placeholder ?? '–'} placeholderTextColor={C.dim}
        onChangeText={(t) => { const b = t.replace(/[^0-9.,]/g, ''); onChange(b && signs && neg ? `-${b}` : b); }}
        keyboardType="decimal-pad" style={s.input} />
      {signs ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`${label} yönü ${neg ? signs[1] : signs[0]}`}
          onPress={() => { setNeg(!neg); if (body) onChange(neg ? body : `-${body}`); }} style={s.sign}>
          <Text style={{ color: C.amber, fontWeight: '700', fontSize: 16 }}>{neg ? signs[1] : signs[0]}</Text>
        </Pressable>
      ) : <Text style={[T.dim, { width: 48 }]}>{unit}</Text>}
    </View>
  );
}
export function Result({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.res}>
      <Text style={[T.p, { flex: 1 }]}>{label}</Text>
      <Text style={{ color: C.amber, fontSize: 21, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{value}</Text>
    </View>
  );
}
const s = StyleSheet.create({
  btn: { minHeight: 44, borderRadius: 10, backgroundColor: C.line, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  btnT: { color: C.text, fontSize: 16, fontWeight: '600' },
  seg: { flexDirection: 'row', backgroundColor: C.panel, borderRadius: 10, padding: 3 },
  segI: { flex: 1, minHeight: 38, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  step: { width: 36, height: 40, borderRadius: 8, backgroundColor: C.line, alignItems: 'center', justifyContent: 'center' },
  stepV: { color: C.text, fontSize: 16, fontWeight: '700', minWidth: 38, textAlign: 'center', fontVariant: ['tabular-nums'] },
  field: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 50, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  input: { width: 96, height: 40, borderRadius: 8, backgroundColor: C.bg, color: C.text, fontSize: 18, textAlign: 'right', paddingHorizontal: 10, fontVariant: ['tabular-nums'] },
  sign: { width: 48, height: 40, borderRadius: 8, backgroundColor: C.line, alignItems: 'center', justifyContent: 'center' },
  res: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
});
