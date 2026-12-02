/** Pictures — the representative's profile picture and banner, as customers see them. */
import React, { useCallback, useEffect, useState } from 'react';
import { Image, View } from 'react-native';
import { haptic } from '../../utils/haptics';
import { pickPicture } from '../../utils/pickShot';
import { call } from '../../services/rep';
import type { ManagedRep } from '../../stores/bizStore';
import { Action, B, Face, Field, H, Oops, Panel, Small } from './kit';

export interface RepMedia { avatar?: string; banner?: string; logo?: boolean }
type Kind = 'avatar' | 'banner';

export function useMedia(slug: string) {
  const [media, setMedia] = useState<RepMedia>({});
  const load = useCallback(async () => {
    try { setMedia((await call<{ media: Record<string, RepMedia> }>('media', { action: 'info', slugs: [slug] })).media[slug] ?? {}); } catch { /* the face is shown instead */ }
  }, [slug]);
  useEffect(() => { void load(); }, [load]);
  return { media, load };
}

export function Pictures({ me, accent, media, load }: { me: ManagedRep; accent: string; media: RepMedia; load: () => Promise<void> }) {
  const [busy, setBusy] = useState<Kind | 'site' | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const change = async (kind: Kind, clear = false) => {
    setErr(null); setBusy(kind);
    try {
      const image = clear ? null : await pickPicture(kind);
      if (clear || image) {
        await call('media', { action: clear ? 'clear' : 'set', slug: me.slug, key: me.key, kind, image });
        await load();
        haptic.success();
      }
    } catch (e) { haptic.warning(); setErr(e instanceof Error ? e.message : String(e)); }
    setBusy(null);
  };
  const fromSite = async () => {
    setErr(null); setBusy('site');
    try {
      const got = await call<RepMedia>('media', { action: 'pull', slug: me.slug, key: me.key, url: url?.trim() ?? '', replace: true });
      await load();
      if (got.avatar || got.banner) { haptic.success(); setUrl(null); } else setErr('לא מצאתי באתר לוגו או תמונה בגודל מתאים. אפשר להעלות ידנית.');
    } catch (e) { haptic.warning(); setErr(e instanceof Error ? e.message : String(e)); }
    setBusy(null);
  };
  return (
    <Panel style={{ gap: 12 }}>
      <H size={17}>תמונות</H>
      <View>
        <View style={{ width: '100%', aspectRatio: 3, borderRadius: 12, backgroundColor: accent, overflow: 'hidden' }}>
          {!!media.banner && <Image source={{ uri: media.banner }} accessibilityLabel="הבאנר" style={{ width: '100%', height: '100%' }} resizeMode="cover" />}
        </View>
        <View style={{ marginTop: -34, marginHorizontal: 14, alignSelf: 'flex-start', borderWidth: 4, borderColor: B.paper, borderRadius: 40 }}>
          <Face color={accent} size={64} src={media.avatar} logo={media.logo} />
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Action kind="side" label={busy === 'avatar' ? 'מעלה…' : media.avatar ? 'להחליף תמונת פרופיל' : 'תמונת פרופיל'} disabled={!!busy} onPress={() => { void change('avatar'); }} />
        <Action kind="side" label={busy === 'banner' ? 'מעלה…' : media.banner ? 'להחליף באנר' : 'באנר'} disabled={!!busy} onPress={() => { void change('banner'); }} />
      </View>
      {url === null ? <Action kind="text" label="להביא מהאתר של העסק" disabled={!!busy} onPress={() => setUrl('')} style={{ alignSelf: 'flex-start' }} /> : (
        <View style={{ gap: 8 }}>
          <Field label="האתר של העסק" value={url} onChangeText={setUrl} autoCapitalize="none" autoCorrect={false} keyboardType="url" maxLength={500} placeholder="https://" hint="מחליף את הלוגו ואת תמונת הנושא שמוצגים עכשיו, אם יימצאו מתאימים." />
          <Action kind="side" label={busy === 'site' ? 'מביא…' : 'להביא'} disabled={!!busy || url.trim().length < 5} onPress={() => { void fromSite(); }} style={{ alignSelf: 'flex-start' }} />
        </View>
      )}
      {(!!media.avatar || !!media.banner) && (
        <View style={{ flexDirection: 'row', gap: 18 }}>
          {!!media.avatar && <Action kind="text" label="להסיר תמונה" disabled={!!busy} onPress={() => { void change('avatar', true); }} />}
          {!!media.banner && <Action kind="text" label="להסיר באנר" disabled={!!busy} onPress={() => { void change('banner', true); }} />}
        </View>
      )}
      <Oops text={err} />
      <Small>רק תמונות שמותר לך להשתמש בהן. הן גלויות לכל מי שיש לו את הקישור. מיקום ופרטי מצלמה נמחקים מהן.</Small>
    </Panel>
  );
}
