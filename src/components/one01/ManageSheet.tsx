/**
 * ManageSheet — the developer/admin surface for a product inside ONE01 (the factory).
 *
 * This is the "back office" the owner reaches from a product's page: a host for
 * ADD-ONS (תוספים) that manage the live product. The first real add-on is the
 * News Banner — an editor whose output IS what the product's home banner reads
 * (via one01PlatformStore.bannerSlides). Install an add-on, edit it here, publish,
 * and the live product reflects it. Other add-ons are listed as "Soon".
 */
import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, TextInput, type NativeSyntheticEvent, type NativeScrollEvent, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  One01Mark, OneMark, WinziMark, MixStarMark, ExitIcon,
} from './brand';
import { PRODUCTS, FEATURED_SLIDES, type ShellTheme, type ShellHero, type MarkId, type ProductId } from '../../data/one01/platform';
import { tr, type Lang } from '../../data/one01/i18n';
import { useOne01PlatformStore } from '../../stores/one01PlatformStore';
import { haptic } from '../../utils/haptics';

function Mark({ mark, size }: { mark: MarkId; size: number }) {
  switch (mark) {
    case 'one': return <OneMark size={size} color="#FFFFFF" eye="#0A0A0A" />;
    case 'winzi': return <WinziMark size={size} />;
    case 'mixstar': return <MixStarMark size={size} />;
    case 'one01': default: return <One01Mark size={size} color="#FFFFFF" />;
  }
}

/** The add-on catalog. Only `live` ones do something today; the rest read as "Soon". */
const ADDONS: { id: string; emoji: string; title: string; desc: string; live: boolean }[] = [
  { id: 'news-banner', emoji: '📰', title: 'News Banner', desc: 'Edit the slides on your home', live: true },
  { id: 'website', emoji: '🌐', title: 'Website', desc: 'A landing page for your product', live: true },
  { id: 'marketplace', emoji: '🏪', title: 'Marketplace', desc: 'List templates & items', live: false },
  { id: 'pitch-deck', emoji: '📑', title: 'Pitch deck', desc: 'Investor deck to share', live: false },
  { id: 'branding', emoji: '🎨', title: 'Branding kit', desc: 'Logo, colors & assets', live: false },
];

const blankSlide = (): ShellHero => ({ badge: 'News', title: '', subtitle: '', ctaLabel: 'Open', art: '✨' });

export function ManageSheet({ productId, th, lang, close, onScroll, onToast, onOpenSite }: {
  productId: ProductId;
  th: ShellTheme;
  lang: Lang;
  close: () => void;
  onScroll?: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  onToast: (m: string) => void;
  onOpenSite?: (productId: ProductId) => void;
}) {
  const insets = useSafeAreaInsets();
  const product = PRODUCTS[productId];
  const accentFg = product.accent === '#F9D800' ? '#000' : '#fff';

  const addonsMap = useOne01PlatformStore((s) => s.productAddons);
  const install = useOne01PlatformStore((s) => s.installAddon);
  const remove = useOne01PlatformStore((s) => s.removeAddon);
  const installed = addonsMap[productId] ?? [];

  const [view, setView] = useState<'home' | 'news'>('home');

  const addonRow = (a: (typeof ADDONS)[number], isOn: boolean) => (
    <View key={a.id} style={[styles.card, { backgroundColor: th.surface, borderColor: isOn ? th.accent : th.border }]}>
      <View style={[styles.cardEmoji, { backgroundColor: th.surface2 }]}><Text style={{ fontSize: 20 }}>{a.emoji}</Text></View>
      <View style={styles.flex}>
        <Text style={[styles.cardTitle, { color: th.text }]}>{tr(lang, a.title)}</Text>
        <Text style={[styles.cardSub, { color: th.muted }]}>{a.live ? tr(lang, a.desc) : tr(lang, 'Soon')}</Text>
      </View>
      {!a.live ? (
        <View style={[styles.pill, { backgroundColor: th.surface2, borderColor: th.border }]}><Text style={[styles.pillTxt, { color: th.muted }]}>{tr(lang, 'Soon')}</Text></View>
      ) : isOn ? (
        <Pressable onPress={() => { haptic.tap(); if (a.id === 'website') onOpenSite?.(productId); else setView('news'); }} style={({ pressed }) => [styles.pill, { backgroundColor: th.accent, borderColor: th.accent }, pressed && { opacity: 0.85 }]}>
          <Text style={[styles.pillTxt, { color: accentFg }]}>{tr(lang, a.id === 'website' ? 'Open' : 'Edit')}</Text>
        </Pressable>
      ) : (
        <Pressable onPress={() => { haptic.success(); install(productId, a.id); onToast(`${tr(lang, a.title)} ✓`); }} style={({ pressed }) => [styles.pill, { backgroundColor: th.text, borderColor: th.text }, pressed && { opacity: 0.85 }]}>
          <Text style={[styles.pillTxt, { color: th.bg }]}>{tr(lang, 'Add')}</Text>
        </Pressable>
      )}
    </View>
  );

  return (
    <View style={styles.flex}>
      <View style={styles.topRow}>
        {view === 'news' ? (
          <Pressable onPress={() => setView('home')} hitSlop={10} style={[styles.round, { backgroundColor: th.surface }]}><Text style={[styles.chev, { color: th.text }]}>‹</Text></Pressable>
        ) : (
          <View style={[styles.round, { backgroundColor: th.surface2 }]}><Mark mark={product.mark} size={18} /></View>
        )}
        <View style={{ marginLeft: 10 }}>
          <Text style={[styles.topTitle, { color: th.text }]}>{view === 'news' ? tr(lang, 'News Banner') : tr(lang, 'Manage')}</Text>
          <Text style={[styles.topSub, { color: th.muted }]}>{product.name} · {tr(lang, 'on ONE01')}</Text>
        </View>
        <View style={styles.flex} />
        <Pressable onPress={close} hitSlop={10} style={[styles.round, { backgroundColor: th.surface }]}><ExitIcon size={13} color={th.text} /></Pressable>
      </View>

      {view === 'home' ? (
        <ScrollView onScroll={onScroll} scrollEventThrottle={16} contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: insets.bottom + 30 }} showsVerticalScrollIndicator={false}>
          <Text style={[styles.lead, { color: th.muted }]}>{tr(lang, 'Add tools that manage what your live product shows. Installed tools edit the real thing.')}</Text>
          {installed.length > 0 && (
            <>
              <Text style={[styles.secTitle, { color: th.muted }]}>{tr(lang, 'Installed')}</Text>
              <View style={{ gap: 10 }}>{ADDONS.filter((a) => installed.includes(a.id)).map((a) => addonRow(a, true))}</View>
            </>
          )}
          <Text style={[styles.secTitle, { color: th.muted }]}>{tr(lang, 'Add-ons')}</Text>
          <View style={{ gap: 10 }}>{ADDONS.filter((a) => !installed.includes(a.id)).map((a) => addonRow(a, false))}</View>
        </ScrollView>
      ) : (
        <NewsBannerEditor productId={productId} th={th} lang={lang} onToast={onToast} onScroll={onScroll} onRemove={() => { remove(productId, 'news-banner'); setView('home'); }} />
      )}
    </View>
  );
}

/* ───────────────────────────── News Banner editor ───────────────────────────── */

function NewsBannerEditor({ productId, th, lang, onToast, onScroll, onRemove }: {
  productId: ProductId;
  th: ShellTheme;
  lang: Lang;
  onToast: (m: string) => void;
  onScroll?: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  onRemove: () => void;
}) {
  const insets = useSafeAreaInsets();
  const product = PRODUCTS[productId];
  const accentFg = product.accent === '#F9D800' ? '#000' : '#fff';
  const override = useOne01PlatformStore((s) => s.bannerSlides);
  const publish = useOne01PlatformStore((s) => s.setBannerSlides);

  // seed from the live override, else the product's default slides
  const seed = useMemo(() => override[productId] ?? FEATURED_SLIDES[productId] ?? [], [productId]); // eslint-disable-line react-hooks/exhaustive-deps
  const [slides, setSlides] = useState<ShellHero[]>(() => seed.map((s) => ({ ...s })));
  const [dirty, setDirty] = useState(false);

  const update = (i: number, patch: Partial<ShellHero>) => { setSlides((prev) => prev.map((s, j) => (j === i ? { ...s, ...patch } : s))); setDirty(true); };
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= slides.length) return;
    setSlides((prev) => { const n = [...prev]; const t = n[i]; n[i] = n[j]; n[j] = t; return n; });
    setDirty(true); haptic.tap();
  };
  const del = (i: number) => { setSlides((prev) => prev.filter((_, j) => j !== i)); setDirty(true); haptic.tap(); };
  const add = () => { setSlides((prev) => [...prev, blankSlide()]); setDirty(true); haptic.tap(); };

  const onPublish = () => {
    const clean = slides.map((s) => ({ ...s, title: s.title.trim(), subtitle: s.subtitle.trim(), badge: (s.badge || 'News').trim(), ctaLabel: (s.ctaLabel || 'Open').trim() })).filter((s) => s.title || s.subtitle);
    publish(productId, clean);
    setSlides(clean.map((s) => ({ ...s })));
    setDirty(false); haptic.success();
    onToast(`${tr(lang, 'Published — live on')} ${product.name}`);
  };
  const onReset = () => { publish(productId, []); setSlides((FEATURED_SLIDES[productId] ?? []).map((s) => ({ ...s }))); setDirty(false); haptic.tap(); onToast(tr(lang, 'Reset to default')); };

  const preview = slides[0];

  return (
    <View style={styles.flex}>
      <ScrollView onScroll={onScroll} scrollEventThrottle={16} contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: insets.bottom + 92 }} showsVerticalScrollIndicator={false}>
        {/* live preview of the first slide, as the product's home shows it */}
        <Text style={[styles.secTitle, { color: th.muted }]}>{tr(lang, 'Live preview')}</Text>
        <View style={[styles.preview, { backgroundColor: th.surface, borderColor: th.border }]}>
          {preview ? (
            <>
              <View style={styles.previewTop}>
                <View style={[styles.badge, { backgroundColor: product.accent }]}><Text style={[styles.badgeTxt, { color: accentFg }]}>{preview.badge || 'News'}</Text></View>
                <View style={styles.flex} />
                <Text style={{ fontSize: 26 }}>{preview.art || '✨'}</Text>
              </View>
              <Text style={[styles.previewTitle, { color: th.text }]} numberOfLines={2}>{preview.title || tr(lang, 'Headline')}</Text>
              <Text style={[styles.previewSub, { color: th.muted }]} numberOfLines={2}>{preview.subtitle || tr(lang, 'Supporting text for this slide.')}</Text>
              <View style={[styles.previewCta, { backgroundColor: product.accent }]}><Text style={[styles.previewCtaTxt, { color: accentFg }]}>{preview.ctaLabel || 'Open'}</Text></View>
            </>
          ) : (
            <Text style={[styles.cardSub, { color: th.muted, textAlign: 'center', paddingVertical: 20 }]}>{tr(lang, 'No slides — add one below.')}</Text>
          )}
        </View>

        <View style={styles.secRow}>
          <Text style={[styles.secTitle, { color: th.muted, marginTop: 0 }]}>{tr(lang, 'Slides')} · {slides.length}</Text>
          <View style={styles.flex} />
          <Pressable onPress={onReset} hitSlop={8}><Text style={[styles.resetTxt, { color: th.muted }]}>{tr(lang, 'Reset to default')}</Text></Pressable>
        </View>

        <View style={{ gap: 14 }}>
          {slides.map((s, i) => (
            <View key={i} style={[styles.slide, { backgroundColor: th.surface, borderColor: th.border }]}>
              <View style={styles.slideHead}>
                <Text style={[styles.slideNo, { color: th.muted }]}>#{i + 1}</Text>
                <View style={styles.flex} />
                <Pressable onPress={() => move(i, -1)} disabled={i === 0} hitSlop={6} style={[styles.ctl, { backgroundColor: th.surface2, opacity: i === 0 ? 0.4 : 1 }]}><Text style={[styles.ctlTxt, { color: th.text }]}>↑</Text></Pressable>
                <Pressable onPress={() => move(i, 1)} disabled={i === slides.length - 1} hitSlop={6} style={[styles.ctl, { backgroundColor: th.surface2, opacity: i === slides.length - 1 ? 0.4 : 1 }]}><Text style={[styles.ctlTxt, { color: th.text }]}>↓</Text></Pressable>
                <Pressable onPress={() => del(i)} hitSlop={6} style={[styles.ctl, { backgroundColor: th.surface2 }]}><Text style={[styles.ctlTxt, { color: '#E5484D' }]}>✕</Text></Pressable>
              </View>
              <View style={styles.fieldRow}>
                <Field th={th} label={tr(lang, 'Badge')} value={s.badge} onChangeText={(t) => update(i, { badge: t })} style={{ width: 96 }} />
                <Field th={th} label={tr(lang, 'Icon')} value={s.art ?? ''} onChangeText={(t) => update(i, { art: t })} style={{ width: 64 }} />
                <Field th={th} label={tr(lang, 'Button')} value={s.ctaLabel} onChangeText={(t) => update(i, { ctaLabel: t })} style={styles.flex} />
              </View>
              <Field th={th} label={tr(lang, 'Headline')} value={s.title} onChangeText={(t) => update(i, { title: t })} />
              <Field th={th} label={tr(lang, 'Text')} value={s.subtitle} onChangeText={(t) => update(i, { subtitle: t })} multiline />
            </View>
          ))}
        </View>

        <Pressable onPress={add} style={({ pressed }) => [styles.addSlide, { borderColor: th.border }, pressed && { opacity: 0.7 }]}>
          <Text style={[styles.addSlideTxt, { color: th.text }]}>＋ {tr(lang, 'Add slide')}</Text>
        </Pressable>

        <Pressable onPress={onRemove} hitSlop={8} style={{ alignSelf: 'center', marginTop: 18 }}>
          <Text style={[styles.removeTxt, { color: th.muted }]}>{tr(lang, 'Remove add-on')}</Text>
        </Pressable>
      </ScrollView>

      {/* docked publish */}
      <View style={[styles.dock, { backgroundColor: th.bg, borderTopColor: th.border, paddingBottom: insets.bottom + 12 }]}>
        <Pressable onPress={onPublish} disabled={!dirty} style={({ pressed }) => [styles.publish, { backgroundColor: dirty ? product.accent : th.surface2 }, pressed && { opacity: 0.88 }]}>
          <Text style={[styles.publishTxt, { color: dirty ? accentFg : th.muted }]}>{dirty ? `${tr(lang, 'Publish')} · ${product.name}` : tr(lang, 'Published')}</Text>
        </Pressable>
      </View>
    </View>
  );
}

function Field({ th, label, value, onChangeText, multiline, style }: { th: ShellTheme; label: string; value: string; onChangeText: (t: string) => void; multiline?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ gap: 5, marginTop: 10 }, style]}>
      <Text style={[styles.fieldLabel, { color: th.muted }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        multiline={multiline}
        placeholder="…"
        placeholderTextColor={th.muted}
        style={[styles.input, { backgroundColor: th.surface2, color: th.text, borderColor: th.border }, multiline && { minHeight: 64, textAlignVertical: 'top', paddingTop: 10 }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  topRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingTop: 10, paddingBottom: 12 },
  round: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  chev: { fontSize: 22, fontWeight: '700', marginTop: -2 },
  topTitle: { fontSize: 17, fontWeight: '800' },
  topSub: { fontSize: 12, marginTop: 1 },
  lead: { fontSize: 13, lineHeight: 19, marginTop: 4, marginBottom: 4 },
  secTitle: { fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.4, marginTop: 22, marginBottom: 10 },
  secRow: { flexDirection: 'row', alignItems: 'center' },
  resetTxt: { fontSize: 12, fontWeight: '600', textDecorationLine: 'underline' },

  card: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, padding: 12 },
  cardEmoji: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontSize: 15, fontWeight: '700' },
  cardSub: { fontSize: 12.5, marginTop: 2 },
  pill: { paddingHorizontal: 16, height: 32, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  pillTxt: { fontSize: 13, fontWeight: '800' },

  preview: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 18, padding: 16 },
  previewTop: { flexDirection: 'row', alignItems: 'center' },
  badge: { paddingHorizontal: 10, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  badgeTxt: { fontSize: 11, fontWeight: '800' },
  previewTitle: { fontSize: 19, fontWeight: '800', marginTop: 12, lineHeight: 24 },
  previewSub: { fontSize: 13, lineHeight: 19, marginTop: 6 },
  previewCta: { alignSelf: 'flex-start', marginTop: 14, paddingHorizontal: 18, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  previewCtaTxt: { fontSize: 13.5, fontWeight: '800' },

  slide: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, padding: 14 },
  slideHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  slideNo: { fontSize: 13, fontWeight: '800' },
  ctl: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  ctlTxt: { fontSize: 14, fontWeight: '800' },
  fieldRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-end' },
  fieldLabel: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.3 },
  input: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 10, paddingHorizontal: 12, height: 42, fontSize: 14 },

  addSlide: { marginTop: 14, borderWidth: StyleSheet.hairlineWidth, borderStyle: 'dashed', borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  addSlideTxt: { fontSize: 14, fontWeight: '700' },
  removeTxt: { fontSize: 12.5, fontWeight: '600', textDecorationLine: 'underline' },

  dock: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 18, paddingTop: 12 },
  publish: { height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center' },
  publishTxt: { fontSize: 15, fontWeight: '800' },
});
