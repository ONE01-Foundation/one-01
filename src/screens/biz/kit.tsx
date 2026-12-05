/** kit — the small set of parts ONE לעסקים is built from. Calm paper, one green, amber only for "waiting for you". */
import React, { useState } from 'react';
import { Image, Pressable, TextInput, View, type PressableProps, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { haptic } from '../../utils/haptics';
import { isWeb, rtlProps, rtlStyle, T, useFace } from '../now/ui';
import type { RepFact } from '../../services/rep';

/** `act`: what a main button is painted with — black, like ONE. Green stays for "it worked" and "live". */
export const B = {
  ground: '#F4F3EF', paper: '#FFFFFF', ink: '#111111', soft: '#5E5E5B', line: '#E4E2DC', act: '#111111',
  green: '#0B6B4F', greenWash: '#E1F0EA', amber: '#8A5A00', amberWash: '#FFF0CF', red: '#A63A2B',
};
export const SWATCHES = ['#0B6B4F', '#1F4E8C', '#7A3E9D', '#B03A48', '#9A5B13', '#2B2F36'];

export function Action({ label, kind = 'main', style, ...p }: Omit<PressableProps, 'style'> & { label: string; kind?: 'main' | 'side' | 'text' | 'danger'; style?: StyleProp<ViewStyle> }) {
  const bg = kind === 'main' ? B.act : kind === 'danger' ? B.red : kind === 'side' ? B.paper : 'transparent';
  const fg = kind === 'main' || kind === 'danger' ? '#fff' : B.ink;
  return (
    <Pressable accessibilityRole="button" {...p}
      style={({ pressed }) => [{
        minHeight: 46, paddingHorizontal: kind === 'text' ? 4 : 20, paddingVertical: 10, borderRadius: kind === 'text' ? 8 : 23, alignItems: 'center', justifyContent: 'center',
        backgroundColor: bg, borderWidth: kind === 'side' ? 1 : 0, borderColor: B.line, opacity: p.disabled ? 0.45 : pressed ? 0.75 : 1,
      }, style]}>
      <T w="500" style={[{ color: fg, fontSize: 16, lineHeight: 22, textAlign: 'center' }, kind === 'text' ? { textDecorationLine: 'underline', textDecorationColor: B.line } : null]}>{label}</T>
    </Pressable>
  );
}

export function CopyAction({ value, label, done = 'הועתק', kind = 'side', style }: { value: string; label: string; done?: string; kind?: 'main' | 'side' | 'text'; style?: StyleProp<ViewStyle> }) {
  const [ok, setOk] = useState(false);
  return (
    <Action kind={kind} style={style} label={ok ? done : label} onPress={() => {
      haptic.select();
      void Clipboard.setStringAsync(value).then(() => { setOk(true); setTimeout(() => setOk(false), 2200); }).catch(() => undefined);
    }} />
  );
}

export function Field({ label, hint, style, ...p }: TextInputProps & { label: string; hint?: string }) {
  const face = useFace('400');
  return (
    <View style={{ gap: 4 }}>
      <T w="500" style={{ color: B.ink, fontSize: 15, lineHeight: 21 }}>{label}</T>
      <TextInput {...rtlProps} placeholderTextColor="#75828D" accessibilityLabel={label} {...p}
        style={[{
          color: B.ink, backgroundColor: B.paper, borderWidth: 1, borderColor: B.line, borderRadius: 12, fontSize: 17, lineHeight: 24,
          paddingHorizontal: 14, paddingVertical: 11, minHeight: 48, textAlignVertical: 'top',
        }, p.multiline ? { minHeight: 98 } : null, face, rtlStyle, isWeb && p.multiline ? ({ resize: 'vertical' } as object) : null, style]} />
      {!!hint && <T style={{ color: B.soft, fontSize: 14, lineHeight: 20 }}>{hint}</T>}
    </View>
  );
}

export const Panel = ({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) => (
  <View style={[{ backgroundColor: B.paper, borderRadius: 22, padding: 18 }, style]}>{children}</View>
);
export const H = ({ children, size = 20 }: { children: React.ReactNode; size?: number }) => (
  <T w="600" accessibilityRole="header" style={{ color: B.ink, fontSize: size, lineHeight: Math.round(size * 1.3) }}>{children}</T>
);
export const Small = ({ children, color = B.soft }: { children: React.ReactNode; color?: string }) => (
  <T style={{ color, fontSize: 15, lineHeight: 22 }}>{children}</T>
);
export const Oops = ({ text }: { text: string | null }) =>
  text ? <View accessibilityLiveRegion="polite" style={{ backgroundColor: '#FBE9E6', borderRadius: 12, padding: 12 }}><T style={{ color: B.red, fontSize: 15, lineHeight: 22 }}>{text}</T></View> : null;

export function Tick({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <Pressable onPress={() => { haptic.select(); onChange(!on); }} accessibilityRole="checkbox" accessibilityState={{ checked: on }} style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start', paddingVertical: 8 }}>
      <View style={{ width: 24, height: 24, borderRadius: 7, borderWidth: 2, borderColor: on ? B.act : '#8E8D88', backgroundColor: on ? B.act : B.paper, alignItems: 'center', justifyContent: 'center' }}>
        {on && <T w="600" style={{ color: '#fff', fontSize: 14, lineHeight: 18 }}>✓</T>}
      </View>
      <T style={{ flex: 1, color: B.ink, fontSize: 16, lineHeight: 24 }}>{label}</T>
    </Pressable>
  );
}

export function Choice<V extends string>({ value, onChange, options }: { value: V; onChange: (v: V) => void; options: { v: V; label: string }[] }) {
  return (
    <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map((o) => {
        const on = o.v === value;
        return (
          <Pressable key={o.v} onPress={() => { haptic.select(); onChange(o.v); }} accessibilityRole="radio" accessibilityState={{ checked: on }}
            style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 22, justifyContent: 'center', borderWidth: 1.5, borderColor: on ? B.act : B.line, backgroundColor: B.paper }}>
            <T w={on ? '500' : '400'} style={{ color: on ? B.ink : B.soft, fontSize: 16 }}>{o.label}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

/** What the representative knows. Each item is either answered alone or always checked with the owner. */
export function Facts({ facts, onChange }: { facts: RepFact[]; onChange: (f: RepFact[]) => void }) {
  const set = (id: string, p: Partial<RepFact>) => onChange(facts.map((f) => (f.id === id ? { ...f, ...p } : f)));
  return (
    <View style={{ gap: 10 }}>
      {facts.map((f) => (
        <Panel key={f.id} style={{ gap: 10, borderWidth: 1, borderColor: B.line }}>
          {!!f.src && <Small>נקרא מ-{f.src.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]}</Small>}
          <Field label="נושא" value={f.topic} onChangeText={(v) => set(f.id, { topic: v })} maxLength={60} placeholder="לדוגמה: מחיר שיעור" />
          <Field label={f.tier === 'open' ? 'מה לענות' : 'הערה לעצמך (לא נאמרת ללקוח)'} value={f.text} onChangeText={(v) => set(f.id, { text: v })} multiline maxLength={600} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <Choice value={f.tier} onChange={(tier) => set(f.id, { tier })} options={[{ v: 'open', label: 'עונה לבד' }, { v: 'ask', label: 'שואל אותי' }]} />
            <Action kind="text" label="מחיקה" onPress={() => onChange(facts.filter((x) => x.id !== f.id))} />
          </View>
        </Panel>
      ))}
      <Action kind="side" label="להוסיף מידע" onPress={() => onChange([...facts, { id: `n${Date.now().toString(36)}`, topic: '', text: '', tier: 'open' }])} />
    </View>
  );
}

/** `logo`: a picture pulled from a site, shown whole on white instead of cropped to the circle. */
export function Face({ color, size = 48, src, logo }: { color: string; size?: number; src?: string; logo?: boolean }) {
  if (src) {
    return (
      <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: logo ? '#fff' : B.line, borderWidth: logo ? 1 : 0, borderColor: B.line, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
        <Image source={{ uri: src }} resizeMode={logo ? 'contain' : 'cover'} style={{ width: logo ? '74%' : '100%', height: logo ? '74%' : '100%' }} />
      </View>
    );
  }
  const eye = { width: size * 0.13, height: size * 0.22, borderRadius: size * 0.1, backgroundColor: '#fff' };
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: size * 0.17 }}>
      <View style={eye} /><View style={eye} />
    </View>
  );
}

export function ago(iso: string): string {
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'עכשיו';
  if (m < 60) return `לפני ${m} דק׳`;
  if (m < 1440) return `לפני ${Math.floor(m / 60)} שע׳`;
  const d = Math.floor(m / 1440);
  return d === 1 ? 'אתמול' : `לפני ${d} ימים`;
}
