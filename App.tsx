import React, { useEffect, useState } from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from '@expo/vector-icons/Ionicons';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ask } from './src/Ask';
import { Calc } from './src/Calc';
import { InstrumentPanel, describe } from './src/InstrumentPanel';
import { Learn } from './src/Learn';
import { type InstState, type Progress, START, recordResult } from './src/lessons';
import { C } from './src/theme';
import { Segment, T } from './src/ui';

const TABS = [
  ['inst', 'Alet', 'compass-outline'], ['calc', 'Hesapla', 'calculator-outline'], ['learn', 'Öğren', 'school-outline'], ['ask', 'Sor', 'chatbubble-outline'],
] as const;
type Tab = (typeof TABS)[number][0];
const STORE = 'progress.v1';

function Main() {
  const inset = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
  const aside = W >= 900 && W > H; // yatay tablet / bilgisayar
  const [tab, setTab] = useState<Tab>('inst');
  const [face, setFace] = useState<'front' | 'wind'>('front');
  const [st, setSt] = useState<InstState>(START);
  const [progress, setProgress] = useState<Progress>({});
  const [draft, setDraft] = useState('');
  const [home, setHome] = useState(0);
  useEffect(() => {
    AsyncStorage.getItem(STORE).then((s) => { if (s) setProgress(JSON.parse(s)); }).catch(() => {});
  }, []);
  const onResult = (id: string, ok: boolean) => setProgress((p) => {
    const n = recordResult(p, id, ok);
    AsyncStorage.setItem(STORE, JSON.stringify(n)).catch(() => {});
    return n;
  });
  const free = H - inset.top - inset.bottom - 56;
  const size = aside ? Math.min(free - 16, W - 400) : Math.min(W - 12, free - 330);
  const lessonSize = aside ? Math.min(free - 70, W - 460) : Math.min(W - 24, Math.max(340, free * 0.6));
  const faces = <Segment items={[['front', 'Hesap yüzü'], ['wind', 'Rüzgâr yüzü']]} value={face} onChange={setFace} />;
  // Sekmeler açık kalır: girilen değerler ve sohbet kaybolmaz
  const pane = (k: Tab, el: React.ReactNode) => <View key={k} style={{ flex: 1, display: tab === k ? 'flex' : 'none' }}>{el}</View>;
  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: inset.top }}>
      <StatusBar style="light" />
      <View style={{ flex: 1 }}>
        {!(aside && tab === 'inst') && <Text accessibilityRole="header" style={[T.h1, { paddingHorizontal: 16, paddingVertical: 8 }]}>{TABS.find((t) => t[0] === tab)![1]}</Text>}
        {pane('inst',
          <View style={{ flex: 1, paddingHorizontal: 6 }}>
            <InstrumentPanel st={st} set={setSt} face={face} size={size} aside={aside} top={aside ? faces : <View style={{ paddingHorizontal: 10 }}>{faces}</View>} />
          </View>)}
        {pane('calc', <Calc />)}
        {pane('learn', <Learn progress={progress} onResult={onResult} size={lessonSize} aside={aside} reset={home} onAsk={(c) => { setDraft(c); setTab('ask'); }} />)}
        {pane('ask', <Ask context={`Ön yüz: ${describe(st, 'front')}. Rüzgâr yüzü: ${describe(st, 'wind')}`} draft={draft} clearDraft={() => setDraft('')} bottom={inset.bottom + 56} />)}
      </View>
      <View style={{ flexDirection: 'row', alignSelf: 'stretch', backgroundColor: C.panel, paddingBottom: inset.bottom }}>
        {TABS.map(([k, label, icon]) => (
          <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} style={{ flex: 1, height: 56, alignItems: 'center', justifyContent: 'center', gap: 2 }}
            onPress={() => { if (k === 'learn' && tab === 'learn') setHome((h) => h + 1); setTab(k); }}>
            <Ionicons name={icon} size={23} color={tab === k ? C.amber : C.dim} />
            <Text style={{ fontSize: 12, color: tab === k ? C.amber : C.dim }}>{label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
export default function App() {
  return <SafeAreaProvider><Main /></SafeAreaProvider>;
}
