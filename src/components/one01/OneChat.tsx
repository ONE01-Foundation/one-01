/**
 * OneChat — the ONE gateway. Tap the living figure and ONE opens a short chat: you ask
 * for what you want ("a game", "something hot", "teach me") and ONE PULLS it from whatever
 * product it lives in (Winzi, Xit, Sodex, MixStar, ONE) and hands it back as one simple
 * card — the user never has to know which product it came from. ONE speaks in its own
 * voice. This is the "simple ONE product": one surface, every product underneath it.
 */
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, ScrollView, TextInput, StyleSheet, type NativeSyntheticEvent, type NativeScrollEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming, Easing, type SharedValue } from 'react-native-reanimated';
import { HOME, PRODUCTS, type ShellTheme, type HomeItem, type ProductId } from '../../data/one01/platform';
import { dayChangePct } from '../../stores/one01PlatformStore';
import { invokeAiChat } from '../../services/aiChat';
import type { DetailKind } from './DetailPage';
import { LivingOrb } from './LivingOrb';
import { haptic } from '../../utils/haptics';

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** ONE's spoken hand-off line for a pulled item — real AI voice, canned fallback on failure. */
async function aiHandoffLine(text: string, pull: Pull): Promise<string> {
  try {
    const ctrl = new AbortController();
    const to = setTimeout(() => ctrl.abort(), 4500);
    const sys = 'You are ONE — a living gateway inside the ONE01 app. The user asks for something and you have already found it inside one of its products (Winzi games, Xit tokens, Sodex knowledge, MixStar shows, ONE processes). Reply in ONE short, warm, confident sentence (max 16 words) that hands the item over. No preamble, no explanation, no emojis, no quotes.';
    const user = `User said: "${text}". You're pulling "${pull.item.title}"${pull.item.subtitle ? ` (${pull.item.subtitle})` : ''} from ${PRODUCTS[pull.productId].name}. Hand it over in one sentence.`;
    const out = await invokeAiChat([{ role: 'system', content: sys }, { role: 'user', content: user }], { maxTokens: 60, temperature: 0.85, signal: ctrl.signal });
    clearTimeout(to);
    return out?.trim() || pull.line;
  } catch { return pull.line; }
}

type ScrollHandler = (e: NativeSyntheticEvent<NativeScrollEvent>) => void;

/* which product answers which kind of ask, and how ONE frames the hand-off */
const BUCKETS: { product: ProductId; kind: DetailKind; verb: string; keys: string[]; line: string }[] = [
  { product: 'winzi', kind: 'game', verb: 'Play', line: "Say less — here's one from Winzi. Play it right here.", keys: ['game', 'play', 'fun', 'bored', 'win', 'compete', 'arcade', 'משחק', 'לשחק', 'כיף', 'משעמם'] },
  { product: 'xit', kind: 'project', verb: 'Trade', line: "This one's moving on Xit right now — want in?", keys: ['hot', 'trend', 'trending', 'coin', 'token', 'trade', 'money', 'invest', 'pump', 'meme', 'חם', 'טוקן', 'מסחר', 'כסף', 'להשקיע'] },
  { product: 'sodex', kind: 'knowledge', verb: 'Learn', line: "Here's a living card from Sodex — learn it, or teach it.", keys: ['learn', 'teach', 'know', 'study', 'history', 'idea', 'understand', 'who', 'ללמוד', 'ללמד', 'לדעת', 'היסטוריה', 'להבין'] },
  { product: 'mixstar', kind: 'show', verb: 'Watch', line: "Pulled from MixStar — watch, and your calls move the story.", keys: ['watch', 'show', 'tv', 'series', 'drama', 'vote', 'לצפות', 'תוכנית', 'סדרה'] },
  { product: 'one', kind: 'process', verb: 'Open', line: "I'll handle this for you — here's the process.", keys: ['help', 'handle', 'renew', 'license', 'deal', 'car', 'represent', 'process', 'form', 'book', 'תעודה', 'רישיון', 'לחדש', 'עזרה', 'לטפל'] },
];

function hashStr(s: string): number { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }

function pickItem(items: HomeItem[], text: string): HomeItem {
  const words = text.toLowerCase().split(/\s+/).filter((w) => w.length > 3);
  const hit = items.find((it) => words.some((w) => `${it.title} ${it.subtitle ?? ''} ${it.blurb ?? ''} ${it.cat ?? ''}`.toLowerCase().includes(w)));
  return hit ?? items[hashStr(text) % items.length];
}

interface Pull { productId: ProductId; kind: DetailKind; verb: string; line: string; item: HomeItem; }

function pullForRequest(text: string): Pull {
  const t = text.toLowerCase();
  const bucket = BUCKETS.find((b) => b.keys.some((k) => t.includes(k))) ?? BUCKETS[0];
  const items = HOME[bucket.product]?.items ?? [];
  const base = pickItem(items, text);
  return { productId: bucket.product, kind: bucket.kind, verb: bucket.verb, line: bucket.line, item: { ...base, product: bucket.product } };
}

/** A real cross-product nudge so ONE opens like it's been watching — the top mover on Xit. */
function contextOpener(): string | null {
  const tokens = HOME.xit?.items ?? [];
  if (!tokens.length) return null;
  let best = tokens[0];
  let bestAbs = Math.abs(dayChangePct(best.id));
  for (const t of tokens) { const a = Math.abs(dayChangePct(t.id)); if (a > bestAbs) { best = t; bestAbs = a; } }
  const chg = dayChangePct(best.id);
  if (Math.abs(chg) < 1.2) return null;
  return `Heads up — ${best.title} is ${chg >= 0 ? 'up' : 'down'} ${Math.abs(chg).toFixed(1)}% on Xit right now. Want me to pull it?`;
}

function Dot({ sv, phase, color }: { sv: SharedValue<number>; phase: number; color: string }) {
  const st = useAnimatedStyle(() => {
    'worklet';
    const t = (sv.value + phase) % 1;
    const s = Math.max(0, Math.sin(t * Math.PI));
    return { opacity: 0.25 + 0.75 * s, transform: [{ translateY: -2.5 * s }] };
  });
  return <Animated.View style={[styles.dot, { backgroundColor: color }, st]} />;
}

function TypingBubble({ th }: { th: ShellTheme }) {
  const sv = useSharedValue(0);
  useEffect(() => { sv.value = withRepeat(withTiming(1, { duration: 950, easing: Easing.linear }), -1, false); }, [sv]);
  return (
    <View style={[styles.bubble, styles.typing, { backgroundColor: th.surface }]}>
      <Dot sv={sv} phase={0} color={th.muted} />
      <Dot sv={sv} phase={0.33} color={th.muted} />
      <Dot sv={sv} phase={0.66} color={th.muted} />
    </View>
  );
}

interface Msg { id: string; role: 'one' | 'you'; text?: string; pull?: Pull; }

const CHIPS = [
  { label: '🎮 A game', q: 'a game' },
  { label: '🔥 Something hot', q: 'something hot trending' },
  { label: '📚 Teach me', q: 'teach me something' },
  { label: '📺 A show', q: 'a show to watch' },
  { label: '🪪 Handle something', q: 'help me handle something' },
];

export function OneChat({ th, close, onScroll, onPull }: {
  th: ShellTheme; close: () => void; onScroll?: ScrollHandler;
  onPull: (kind: DetailKind, item: HomeItem, themeId: ProductId) => void;
}) {
  const insets = useSafeAreaInsets();
  const [msgs, setMsgs] = useState<Msg[]>([
    { id: 'g', role: 'one', text: "I'm ONE. Tell me what you're in the mood for — I'll pull it from wherever it lives. A game? Something trending? A topic to learn?" },
  ]);
  const [draft, setDraft] = useState('');
  const [speaking, setSpeaking] = useState(false);
  const scRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const seq = useRef(0);
  const scrollEnd = () => requestAnimationFrame(() => scRef.current?.scrollToEnd({ animated: true }));

  // ONE opens like it's been watching across products — a real nudge, spoken after a beat
  useEffect(() => {
    const line = contextOpener();
    if (!line) return;
    setSpeaking(true);
    const t = setTimeout(() => { setMsgs((m) => [...m, { id: 'ctx', role: 'one', text: line }]); setSpeaking(false); scrollEnd(); }, 1200);
    return () => clearTimeout(t);
  }, []);

  const send = async (text: string) => {
    const t = text.trim();
    if (!t || speaking) return;
    const pull = pullForRequest(t);
    const n = (seq.current += 2);
    setMsgs((m) => [...m, { id: `u${n}`, role: 'you', text: t }]);
    setDraft('');
    haptic.tap();
    setSpeaking(true);
    scrollEnd();
    // ONE really answers (AI voice), with a minimum typing beat so it never feels instant
    const [line] = await Promise.all([aiHandoffLine(t, pull), sleep(650)]);
    setMsgs((m) => [...m, { id: `o${n}`, role: 'one', text: line, pull }]);
    setSpeaking(false);
    scrollEnd();
  };

  return (
    <View style={styles.flex}>
      {/* header — ONE, alive */}
      <View style={[styles.head, { borderBottomColor: th.border }]}>
        <LivingOrb size={40} color={th.accent} trackPointer={false} mouth={speaking} />
        <View style={styles.flex}>
          <Text style={[styles.title, { color: th.text }]}>ONE</Text>
          <Text style={[styles.sub, { color: th.muted }]}>your gateway to everything</Text>
        </View>
        <Pressable onPress={close} hitSlop={10} style={[styles.x, { backgroundColor: th.surface }]}>
          <Text style={[styles.xTxt, { color: th.text }]}>✕</Text>
        </Pressable>
      </View>

      <ScrollView
        ref={scRef}
        style={styles.flex}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{ padding: 16, paddingBottom: 12, gap: 12 }}
        showsVerticalScrollIndicator={false}
      >
        {msgs.map((m) => (
          <View key={m.id} style={{ gap: 10 }}>
            {m.text ? (
              <View style={[styles.bubble, m.role === 'you' ? { backgroundColor: th.accent, alignSelf: 'flex-end' } : { backgroundColor: th.surface, alignSelf: 'flex-start' }]}>
                <Text style={[styles.bubbleTxt, { color: m.role === 'you' ? (th.accent === '#F9D800' ? '#000' : '#fff') : th.text }]}>{m.text}</Text>
              </View>
            ) : null}
            {m.pull ? <PullCard th={th} pull={m.pull} onOpen={() => { onPull(m.pull!.kind, m.pull!.item, m.pull!.productId); }} /> : null}
          </View>
        ))}
        {speaking ? <TypingBubble th={th} /> : null}
      </ScrollView>

      {/* quick asks */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll} contentContainerStyle={styles.chipRow}>
        {CHIPS.map((c) => (
          <Pressable key={c.label} onPress={() => { haptic.select(); send(c.q); }} style={[styles.chip, { borderColor: th.border, backgroundColor: th.surface }]}>
            <Text style={[styles.chipTxt, { color: th.text }]}>{c.label}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {/* composer */}
      <View style={[styles.composer, { borderTopColor: th.border, paddingBottom: insets.bottom + 10 }]}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder="Ask ONE for anything…"
          placeholderTextColor={th.muted}
          onSubmitEditing={() => send(draft)}
          returnKeyType="send"
          style={[styles.input, { backgroundColor: th.surface, color: th.text, borderColor: th.border }]}
        />
        <Pressable onPress={() => send(draft)} disabled={!draft.trim()} style={[styles.sendBtn, { backgroundColor: th.accent }, !draft.trim() && { opacity: 0.4 }]}>
          <Text style={[styles.sendTxt, { color: th.accent === '#F9D800' ? '#000' : '#fff' }]}>↑</Text>
        </Pressable>
      </View>
    </View>
  );
}

/* the hand-off card — one clear item, tinted to the product it was pulled from */
function PullCard({ th, pull, onOpen }: { th: ShellTheme; pull: Pull; onOpen: () => void }) {
  const p = PRODUCTS[pull.productId];
  const fg = p.accent === '#F9D800' ? '#000' : '#fff';
  return (
    <Pressable onPress={() => { haptic.select(); onOpen(); }} style={({ pressed }) => [styles.card, { backgroundColor: th.surface, borderColor: th.border }, pressed && { opacity: 0.85 }]}>
      <View style={[styles.cardArt, { backgroundColor: `${p.accent}22` }]}>
        <Text style={styles.cardEmoji} allowFontScaling={false}>{pull.item.emoji ?? '●'}</Text>
      </View>
      <View style={styles.flex}>
        <View style={[styles.fromChip, { backgroundColor: `${p.accent}22` }]}>
          <View style={[styles.fromDot, { backgroundColor: p.accent }]} />
          <Text style={[styles.fromTxt, { color: p.accent }]}>from {p.name}</Text>
        </View>
        <Text style={[styles.cardTitle, { color: th.text }]} numberOfLines={1}>{pull.item.title}</Text>
        {pull.item.subtitle ? <Text style={[styles.cardSub, { color: th.muted }]} numberOfLines={1}>{pull.item.subtitle}</Text> : null}
      </View>
      <View style={[styles.cardCta, { backgroundColor: p.accent }]}>
        <Text style={[styles.cardCtaTxt, { color: fg }]}>{pull.verb}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  title: { fontSize: 17, fontWeight: '800' },
  sub: { fontSize: 12.5, marginTop: 1 },
  x: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  xTxt: { fontSize: 13, fontWeight: '700' },

  bubble: { maxWidth: '86%', borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10 },
  bubbleTxt: { fontSize: 14.5, lineHeight: 20 },
  typing: { alignSelf: 'flex-start', flexDirection: 'row', gap: 5, paddingVertical: 14, alignItems: 'center' },
  dot: { width: 7, height: 7, borderRadius: 4 },

  card: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, padding: 12 },
  cardArt: { width: 52, height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  cardEmoji: { fontSize: 28 },
  fromChip: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, marginBottom: 5 },
  fromDot: { width: 6, height: 6, borderRadius: 3 },
  fromTxt: { fontSize: 11, fontWeight: '800' },
  cardTitle: { fontSize: 15.5, fontWeight: '800' },
  cardSub: { fontSize: 12.5, marginTop: 1 },
  cardCta: { borderRadius: 999, paddingHorizontal: 16, paddingVertical: 8 },
  cardCtaTxt: { fontSize: 13.5, fontWeight: '800' },

  chipScroll: { flexGrow: 0, flexShrink: 0 },
  chipRow: { gap: 8, paddingHorizontal: 16, paddingVertical: 10, alignItems: 'center' },
  chip: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 999, paddingHorizontal: 13, paddingVertical: 8 },
  chipTxt: { fontSize: 13, fontWeight: '700' },

  composer: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
  input: { flex: 1, borderWidth: StyleSheet.hairlineWidth, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 10, fontSize: 14.5 },
  sendBtn: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  sendTxt: { fontSize: 20, fontWeight: '800' },
});
