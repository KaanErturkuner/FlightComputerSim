import Anthropic from '@anthropic-ai/sdk';
import { betaTool } from '@anthropic-ai/sdk/helpers/beta/json-schema';
import { fetch as expoFetch } from 'expo/fetch';
import {
  densityAltitude, findWind, fmtHdg, isaTempC, solveChain, tasFromCas, trueAltitude, windTriangle,
} from './math';

export type History = Anthropic.Beta.Messages.BetaMessageParam[];

const SYSTEM = `Sen bir uçuş öğretmenisin. Kullanıcının elinde klasik bir E6B uçuş bilgisayarı ve aynısını gösteren bir telefon uygulaması var. Aleti kullanmayı unuttuğu için hatırlamak istiyor.

Alet, ön yüz: sabit siyah dış ölçek (TAS, mesafe, yakıt, gerçek irtifa) ve dönen gümüş iç disk (dakika, CAS, kalibre irtifa). İç 60'ta siyah hız oku. İçteki sağ pencere TAS ve yoğunluk irtifası, sol pencere gerçek irtifa içindir. Dönüşüm okları: NAUT 66, STAT 76, KM 122, U.S. GAL, IMP. GAL, LITERS, FT/METERS, LBS/KG.
Alet, arka yüz: TRUE INDEX, dönen yön çemberi, merkez delik ve kayan sürat kartı. Yöntem: rüzgâr yönünü indekse getir, merkezden yukarı rüzgâr hızını işaretle, rotayı indekse getir, işareti TAS yayına kaydır, merkezde yer hızını, işaretin yanında WCA'yı oku.
Uygulama sekmeleri: Alet, Hesapla, Öğren, Sor. Alet sekmesinde "İşaretle" düğmesi rüzgâr noktasını koyar.

İşaret kuralı: E ve R artı, W ve L eksi. C + D = M, M + V = T. Gerçek baş + sürüklenme = gerçek rota.

Sayısal cevaplarda aracı çağır, kafadan hesaplama. Sonra aynı sonucu alet üzerinde nasıl bulacağını kısa, numaralı adımlarla anlat. Kullanıcının dilinde, kısa ve düz metinle yaz; tablo, başlık ve LaTeX kullanma, telefonda düz metin olarak görünüyor. Mesajın başındaki [Alet] satırı aletin o anki ayarıdır; soru onunla ilgiliyse kullan. Emin olmadığın uçak ya da mevzuat bilgisinde POH, AIP veya öğretmene yönlendir.`;

const N = { type: 'number' } as const;
const NN = { anyOf: [{ type: 'number' }, { type: 'null' }] } as const;
const out = (o: unknown) => JSON.stringify(o);
export const TOOLS = [
  betaTool({
    name: 'wind_triangle',
    description: 'Gerçek rota, TAS ve rüzgârdan (geldiği yön, gerçek) yer hızı, WCA (sağ +) ve gerçek başı hesaplar.',
    strict: true,
    inputSchema: { type: 'object', properties: { true_course: N, tas: N, wind_from: N, wind_speed: N }, required: ['true_course', 'tas', 'wind_from', 'wind_speed'], additionalProperties: false },
    run: (a) => {
      const r = windTriangle(a.true_course, a.tas, a.wind_from, a.wind_speed);
      return out(r ? { gs: +r.gs.toFixed(1), wca: +r.wca.toFixed(1), true_heading: fmtHdg(r.th) } : { error: 'Rüzgâr çok kuvvetli, çözüm yok' });
    },
  }),
  betaTool({
    name: 'find_wind',
    description: 'Gerçek rota, gerçek baş, TAS ve yer hızından rüzgârı bulur.',
    strict: true,
    inputSchema: { type: 'object', properties: { true_course: N, true_heading: N, tas: N, gs: N }, required: ['true_course', 'true_heading', 'tas', 'gs'], additionalProperties: false },
    run: (a) => { const w = findWind(a.true_course, a.true_heading, a.tas, a.gs); return out({ from: fmtHdg(w.dir), speed: +w.spd.toFixed(1) }); },
  }),
  betaTool({
    name: 'air_data',
    description: 'Basınç irtifası (ft), OAT (°C) ile yoğunluk irtifası; verilmişse CAS için TAS ve kalibre irtifa için gerçek irtifa (deniz seviyesi istasyonu).',
    strict: true,
    inputSchema: { type: 'object', properties: { pressure_altitude: N, oat_c: N, cas: NN, calibrated_altitude: NN }, required: ['pressure_altitude', 'oat_c', 'cas', 'calibrated_altitude'], additionalProperties: false },
    run: (a) => out({
      isa_c: +isaTempC(a.pressure_altitude).toFixed(1),
      density_altitude: Math.round(densityAltitude(a.pressure_altitude, a.oat_c)),
      tas: a.cas === null ? null : +tasFromCas(a.cas, a.pressure_altitude, a.oat_c).toFixed(1),
      true_altitude: a.calibrated_altitude === null ? null : Math.round(trueAltitude(a.calibrated_altitude, a.pressure_altitude, a.oat_c)),
    }),
  }),
  betaTool({
    name: 'heading_chain',
    description: 'C D M V T dönüşümü, iki yönde. Bilinmeyenlere null ver. Deviasyon ve varyasyon doğu +, batı −.',
    strict: true,
    inputSchema: { type: 'object', properties: { compass: NN, deviation: NN, magnetic: NN, variation: NN, true: NN }, required: ['compass', 'deviation', 'magnetic', 'variation', 'true'], additionalProperties: false },
    run: (a) => { const r = solveChain({ a: a.compass, d1: a.deviation, b: a.magnetic, d2: a.variation, c: a.true }); return out({ compass: r.a, deviation: r.d1, magnetic: r.b, variation: r.d2, true: r.c, conflict: r.conflict }); },
  }),
];

/** Bir soruyu sorar. history yalnız sona eklenerek büyür; dönen dizi bir sonraki soruya verilir. */
export async function ask(apiKey: string, history: History, text: string, onText: (t: string) => void, signal?: AbortSignal,
  fetchImpl: typeof fetch = expoFetch as unknown as typeof fetch): Promise<History> {
  // Anahtar kullanıcının kendisine ait ve yalnız kendi cihazında (Keychain) durur
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true, fetch: fetchImpl });
  const messages: History = [...history, { role: 'user', content: text }];
  const runner = client.beta.messages.toolRunner({
    model: 'claude-opus-5-6',
    max_tokens: 16000,
    max_iterations: 8,
    output_config: { effort: 'medium' },
    cache_control: { type: 'ephemeral' },
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system: SYSTEM,
    tools: TOOLS,
    messages,
    stream: true,
    thread: false,
  }, { signal });
  let shown = '';
  let last: Anthropic.Beta.Messages.BetaMessage | null = null;
  for await (const stream of runner) {
    if (shown) shown += '\n\n';
    for await (const ev of stream) {
      if (ev.type === 'content_block_delta' && ev.delta.type === 'text_delta') onText((shown += ev.delta.text));
    }
    last = await stream.finalMessage();
  }
  if (!last) throw new Error('empty');
  if (last.stop_reason === 'refusal') throw new Error('refusal');
  if (last.stop_reason !== 'end_turn') onText(`${shown}\n\n(Cevap yarıda kesildi.)`);
  const full = [...runner.params.messages];
  return full[full.length - 1]?.role === 'assistant' ? full : [...full, { role: 'assistant', content: last.content }];
}

export function errorText(e: unknown): string {
  if (e instanceof Anthropic.AuthenticationError) return 'API anahtarı kabul edilmedi. Anahtarı kontrol edip yeniden gir.';
  if (e instanceof Anthropic.PermissionDeniedError) return 'Bu anahtarın modele erişim izni yok.';
  if (e instanceof Anthropic.RateLimitError) return 'İstek sınırına ulaşıldı. Biraz bekleyip tekrar dene.';
  if (e instanceof Anthropic.APIConnectionError) return 'İnternete ulaşılamadı. Bağlantını kontrol edip tekrar dene.';
  if (e instanceof Anthropic.APIError) return /credit/i.test(e.message) ? 'Anthropic hesabındaki kredi yetersiz.' : `Claude şu an cevap veremedi (${e.status ?? '?'}). Tekrar dene.`;
  if (e instanceof Error && e.message === 'refusal') return 'Claude bu soruyu cevaplamadı. Farklı şekilde sormayı dene.';
  return 'Bir sorun oldu. Tekrar dene.';
}
