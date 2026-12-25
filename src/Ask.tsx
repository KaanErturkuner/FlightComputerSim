import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Linking, Platform, ScrollView, type ScrollViewInstance, Text, TextInput, View } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { type History, ask, errorText } from './claude';
import { C } from './theme';
import { Btn, T } from './ui';

const KEY = 'anthropic_key';
type Msg = { me: boolean; text: string; err?: boolean };
const EXAMPLES = ['Aletteki şu anki ayar ne anlama geliyor?', 'Rüzgâr 240/20, rota 180, TAS 110. Nasıl bulurum?', 'Yoğunluk irtifası neden önemli?'];
const input = { backgroundColor: C.panel, color: C.text, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, fontSize: 16 } as const;

export function Ask({ context, draft, clearDraft, bottom }: { context: string; draft: string; clearDraft: () => void; bottom: number }) {
  const [key, setKey] = useState<string | null | undefined>(undefined);
  const [keyIn, setKeyIn] = useState('');
  const [keyErr, setKeyErr] = useState('');
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const hist = useRef<History>([]);
  const abort = useRef<AbortController | null>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  useEffect(() => { SecureStore.getItemAsync(KEY).then(setKey, () => setKey(null)); return () => abort.current?.abort(); }, []);

  const saveKey = async () => {
    const k = keyIn.trim();
    if (!k.startsWith('sk-ant-')) return setKeyErr('Anahtar “sk-ant-” ile başlamalı.');
    try {
      await SecureStore.setItemAsync(KEY, k, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
    } catch { return setKeyErr('Anahtar bu cihaza kaydedilemedi.'); }
    setKey(k); setKeyIn(''); setKeyErr('');
  };
  const dropKey = async () => { await SecureStore.deleteItemAsync(KEY).catch(() => {}); setKey(null); };
  const send = async (q: string) => {
    if (!q.trim() || busy || !key) return;
    const about = draft ? `\n[Ders] ${draft}` : '';
    setText(''); clearDraft(); setBusy(true);
    setMsgs((m) => [...m, { me: true, text: q }, { me: false, text: '' }]);
    const put = (t: string, err?: boolean) => setMsgs((m) => [...m.slice(0, -1), { me: false, text: t, err }]);
    const ctl = (abort.current = new AbortController());
    try {
      hist.current = await ask(key, hist.current, `[Alet] ${context}${about}\n\n${q}`, (t) => put(t), ctl.signal);
    } catch (e) {
      if (ctl.signal.aborted) put('Durduruldu.');
      else { put(errorText(e), true); setText(q); }
    } finally { setBusy(false); }
  };

  if (key === undefined) return <View style={{ flex: 1 }} />;
  if (!key) return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 14 }}>
      <Text style={T.h2}>Claude’u bağla</Text>
      <Text style={T.p}>Soru sorabilmek için kendi Anthropic API anahtarın gerekiyor. Anahtar yalnızca bu telefonun Anahtar Zinciri’nde saklanır ve doğrudan Anthropic’e gönderilir. Kullanım ücreti kendi hesabından düşer.</Text>
      <TextInput accessibilityLabel="API anahtarı" value={keyIn} onChangeText={setKeyIn} placeholder="sk-ant-…" placeholderTextColor={C.dim} secureTextEntry autoCapitalize="none" autoCorrect={false} style={input} />
      {!!keyErr && <Text style={{ color: C.bad, fontSize: 15 }}>{keyErr}</Text>}
      <Btn title="Kaydet" kind="main" disabled={!keyIn.trim()} onPress={saveKey} />
      <Btn title="Anahtar oluştur (Claude Console)" onPress={() => Linking.openURL('https://platform.claude.com/settings/keys')} />
    </ScrollView>
  );
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={-bottom}>
      <ScrollView ref={scroll} keyboardDismissMode="interactive" keyboardShouldPersistTaps="handled" onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })} contentContainerStyle={{ padding: 16, gap: 12 }}>
        {!msgs.length && <>
          <Text style={T.p}>Aletin şu anki ayarını görüyorum. Bir şey sor ya da örneklerden birini seç.</Text>
          {EXAMPLES.map((e) => <Btn key={e} title={e} onPress={() => send(e)} style={{ paddingVertical: 10 }} />)}
          <Btn title="API anahtarını kaldır" onPress={dropKey} style={{ backgroundColor: 'transparent' }} />
        </>}
        {msgs.map((m, i) => (
          <View key={i} style={m.me ? { alignSelf: 'flex-end', maxWidth: '85%', backgroundColor: C.line, borderRadius: 14, padding: 12 } : undefined}>
            <Text selectable style={[T.p, m.err && { color: C.bad }, !m.text && { color: C.dim }]}>{m.text.replace(/\*\*/g, '') || 'Düşünüyor…'}</Text>
          </View>
        ))}
        {!!msgs.length && !busy && (
          <View style={T.row}>
            <Btn title="Yeni sohbet" onPress={() => { setMsgs([]); hist.current = []; }} />
            {msgs[msgs.length - 1].err && <Btn title="Anahtarı değiştir" onPress={dropKey} />}
          </View>
        )}
      </ScrollView>
      <View style={{ padding: 12, gap: 8, borderTopWidth: 1, borderColor: C.line }}>
        {!!draft && <View style={T.row}>
          <Text style={[T.dim, { flex: 1 }]} numberOfLines={2}>{draft}</Text>
          <Btn title="Kaldır" onPress={clearDraft} />
        </View>}
        <View style={[T.row, { alignItems: 'flex-end' }]}>
          <TextInput accessibilityLabel="Sorun" value={text} onChangeText={setText} multiline placeholder="Sorunu yaz" placeholderTextColor={C.dim} style={[input, { flex: 1, maxHeight: 120 }]} />
          {busy ? <Btn title="Durdur" onPress={() => abort.current?.abort()} /> : <Btn title="Gönder" kind="main" disabled={!text.trim()} onPress={() => send(text)} />}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
