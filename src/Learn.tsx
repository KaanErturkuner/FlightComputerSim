import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { InstrumentPanel } from './InstrumentPanel';
import { type InstState, LESSONS, type Lesson, type Progress, START, dueIn, fmtAnswer, isRight } from './lessons';
import { hdg, norm180 } from './math';
import { C } from './theme';
import { Btn, COLUMN, Field, Segment, T, parse } from './ui';

const box = { backgroundColor: C.panel, borderRadius: 14, padding: 16, gap: 10 } as const;

export function Learn({ progress, onResult, size, aside, onAsk, reset }: {
  progress: Progress; onResult: (id: string, ok: boolean) => void; size: number; aside: boolean; onAsk: (ctx: string) => void; reset: number;
}) {
  const [open, setOpen] = useState<Lesson | null>(null);
  useEffect(() => setOpen(null), [reset]);
  if (open) return <Player key={open.id} lesson={open} onBack={() => setOpen(null)} onResult={onResult} size={size} aside={aside} onAsk={onAsk} />;
  const due = LESSONS.filter((l) => progress[l.id] && dueIn(progress[l.id]) <= 0);
  const next = due[0] ?? LESSONS.find((l) => !progress[l.id]) ?? null;
  return (
    <ScrollView contentContainerStyle={[COLUMN, { padding: 16, paddingTop: 4, gap: 14 }]}>
      <View style={box}>
        <Text style={T.h2}>{due.length ? `${due.length} konunun tekrar zamanı geldi` : next ? 'Sıradaki ders' : 'Bugünlük tekrarın yok'}</Text>
        <Text style={T.dim}>
          {next ? next.title : 'Hepsi taze. İstersen aşağıdan bir konu seçip yine de çalış.'}
        </Text>
        {next && <Btn title={due.length ? 'Tekrara başla' : 'Başla'} kind="main" onPress={() => setOpen(next)} />}
      </View>
      <View style={{ backgroundColor: C.panel, borderRadius: 14, overflow: 'hidden' }}>
        {LESSONS.map((l, i) => {
          const p = progress[l.id];
          const d = p ? dueIn(p) : null;
          return (
            <Pressable key={l.id} accessibilityRole="button" onPress={() => setOpen(l)}
              style={({ pressed }) => [{ minHeight: 56, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: i ? 1 : 0, borderColor: C.bg }, pressed && { opacity: 0.6 }]}>
              <Text style={[T.p, { flex: 1 }]}>{l.title}</Text>
              <Text style={{ fontSize: 14, color: d === null ? C.dim : d <= 0 ? C.amber : C.good }}>
                {d === null ? 'Yeni' : d <= 0 ? 'Tekrar et' : `${d} gün sonra`}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={T.dim}>Doğru çözdükçe tekrar aralığı 1, 3, 7, 14, 30 ve 60 güne açılır. Yanlışta başa döner.</Text>
    </ScrollView>
  );
}

function Player({ lesson, onBack, onResult, size, aside, onAsk }: {
  lesson: Lesson; onBack: () => void; onResult: (id: string, ok: boolean) => void; size: number; aside: boolean; onAsk: (ctx: string) => void;
}) {
  const [mode, setMode] = useState<'guide' | 'solo'>('guide');
  const [prob, setProb] = useState(() => lesson.make());
  const [st, setSt] = useState<InstState>(START);
  const [i, setI] = useState(0);
  const [ans, setAns] = useState<string[]>([]);
  const [done, setDone] = useState<boolean[] | null>(null);
  const raf = useRef(0);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  const fresh = (m = mode) => {
    cancelAnimationFrame(raf.current);
    setMode(m); setProb(lesson.make()); setSt(START); setI(0); setAns([]); setDone(null);
  };
  const step = prob.steps[i];
  const ok = !step?.check || step.check(st);
  // Aleti hedefe yumuşakça götürür
  const demo = () => {
    if (!step?.demo) return;
    const a = st, b = step.demo(st), t0 = Date.now();
    const run = () => {
      const k = Math.min(1, (Date.now() - t0) / 900);
      const e = k * k * (3 - 2 * k);
      if (k >= 1) return setSt(b);
      setSt({
        r: a.r + norm180(b.r - a.r) * e,
        wind: { ...a.wind, side: b.wind.side, az: hdg(a.wind.az + norm180(b.wind.az - a.wind.az) * e), gs: a.wind.gs + (b.wind.gs - a.wind.gs) * e },
      });
      raf.current = requestAnimationFrame(run);
    };
    cancelAnimationFrame(raf.current);
    run();
  };
  const vals = prob.asks.map((_, k) => parse(ans[k] ?? ''));
  const check = () => {
    const res = prob.asks.map((a, k) => vals[k] !== null && isRight(a, vals[k]!));
    setDone(res);

    onResult(lesson.id, res.every(Boolean));
  };
  const guiding = mode === 'guide' && i < prob.steps.length;
  const top = (
    <>
      <View style={T.row}>
        <Btn title="‹ Dersler" onPress={onBack} />
        <Text style={[T.h2, { flex: 1 }]} numberOfLines={2}>{lesson.title}</Text>
      </View>
      <Segment items={[['guide', 'Adım adım'], ['solo', 'Kendin çöz']]} value={mode} onChange={fresh} />
      {mode === 'guide' && i === 0 && <Text style={T.p}>{lesson.intro}</Text>}
      <View style={box}>
        <Text style={[T.p, { fontWeight: '700' }]}>{prob.text}</Text>
        {guiding && (
          <>
            <Text style={T.dim}>Adım {i + 1} / {prob.steps.length}</Text>
            <Text style={T.p}>{step.text}</Text>
            {step.check && <Text style={{ color: ok ? C.good : C.dim, fontSize: 15 }}>{ok ? 'Tamam, doğru konumda.' : 'Aleti ayarla; doğru konuma gelince haber veririm.'}</Text>}
            <View style={T.row}>
              {step.demo && !ok && <Btn title="Bana göster" onPress={demo} />}
              <Btn title="Devam" kind="main" disabled={!ok} onPress={() => setI(i + 1)} style={{ flex: 1 }} />
            </View>
          </>
        )}
      </View>
    </>
  );
  const bottom = (
    <>
      {!guiding && (
        <View style={box}>
          {prob.asks.map((a, k) => (
            <View key={a.label}>
              <Field label={a.label} unit={a.unit} signs={a.kind === 'signed' ? ['R +', 'L −'] : undefined} value={ans[k] ?? ''}
                onChange={(v) => { if (!done) setAns((o) => Object.assign([...o], { [k]: v })); }} />
              {done && <Text style={{ color: done[k] ? C.good : C.bad, fontSize: 15, marginTop: 4 }}>{done[k] ? 'Doğru' : 'Yanlış'}: {fmtAnswer(a)}</Text>}
            </View>
          ))}
          {!done ? <Btn title="Kontrol et" kind="main" disabled={vals.some((v) => v === null)} onPress={check} /> : (
            <>
              <Text style={T.p}>{prob.why}</Text>
              {mode === 'solo' && done.includes(false) && prob.steps.map((x, k) => <Text key={k} style={T.dim}>{k + 1}. {x.text}</Text>)}
              <View style={T.row}>
                <Btn title="Yeni soru" kind="main" onPress={() => fresh()} style={{ flex: 1 }} />
                {mode === 'guide' && <Btn title="Kendin çöz" onPress={() => fresh('solo')} />}
              </View>
            </>
          )}
        </View>
      )}
      <Btn title="Bunu Claude’a sor" onPress={() => onAsk(`Ders: ${lesson.title}. Soru: ${prob.text}${done ? ` Benim cevabım: ${ans.join(', ')}. Doğrusu: ${prob.why}` : ''}`)} />
    </>
  );
  const body = lesson.face === 'none' ? <>{top}{bottom}</>
    : <InstrumentPanel st={st} set={setSt} face={lesson.face} size={size} compact aside={aside} top={top} bottom={bottom} />;
  if (aside && lesson.face !== 'none') return body;
  return (
    <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets contentContainerStyle={[lesson.face === 'none' && COLUMN, { padding: 12, paddingTop: 0, gap: 12 }]}>
      {body}
    </ScrollView>
  );
}
