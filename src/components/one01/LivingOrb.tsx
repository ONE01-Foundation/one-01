/**
 * LivingOrb — the ONE figure as a living, pseudo-3D presence for the ONE01 Platform.
 *
 * Unlike the canonical ONE app Orb (a flat black SVG face, kept black by design),
 * this one reads as a real lit SPHERE and takes the COLOUR of whatever product it
 * sits in: a radial gradient from a bright tint (top-left light) to a deep shade
 * (bottom-right terminator), a glossy specular highlight, a soft rim light, and a
 * grounded contact shadow. It is alive — it floats, breathes, blinks, and glances
 * around on its own (and follows the mouse on web) — so ONE feels present in every
 * shell, wearing that shell's colour.
 *
 * Cross-platform (react-native-svg + Reanimated), no WebGL dependency.
 */
import React, { useEffect, useRef, useId } from 'react';
import { View, StyleSheet, Platform } from 'react-native';
import Svg, { Defs, RadialGradient, Stop, Circle, Ellipse, G } from 'react-native-svg';
import Animated, {
  useAnimatedProps, useAnimatedStyle, useSharedValue,
  withRepeat, withSequence, withTiming, withDelay, Easing,
} from 'react-native-reanimated';

const AEllipse = Animated.createAnimatedComponent(Ellipse);
const AG = Animated.createAnimatedComponent(G);

/* ── colour helpers ── */
const clamp = (n: number) => Math.max(0, Math.min(255, n));
function hexToRgb(hex: string) {
  const h = hex.replace('#', '');
  const v = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(v || '000000', 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}
const toHex = (r: number, g: number, b: number) => '#' + [r, g, b].map((x) => clamp(Math.round(x)).toString(16).padStart(2, '0')).join('');
function lighten(hex: string, amt: number) { const { r, g, b } = hexToRgb(hex); return toHex(r + (255 - r) * amt, g + (255 - g) * amt, b + (255 - b) * amt); }
function darken(hex: string, amt: number) { const { r, g, b } = hexToRgb(hex); return toHex(r * (1 - amt), g * (1 - amt), b * (1 - amt)); }

// viewBox geometry (100×100). Sphere a little above centre so the contact shadow has room.
const CX = 50, CY = 46, R = 33;
const EYE_CX_L = 40, EYE_CX_R = 60, EYE_CY = 46;
const EYE_RX = 6.2, EYE_RY_OPEN = 7.4, EYE_RY_BLINK = 0.6;

export interface LivingOrbProps {
  size: number;
  /** The product colour this ONE wears (shell accent / glow). */
  color: string;
  /** Eye colour — defaults to white; pass a dark colour for very light spheres. */
  eyeColor?: string;
  /** Autonomous glances + mouse-follow (web). Default true. */
  alive?: boolean;
  /** Web: eyes follow the pointer. Default true. */
  trackPointer?: boolean;
  /** Render a mouth that animates as if ONE is speaking (chat/typing). Default false. */
  mouth?: boolean;
}

export function LivingOrb({ size, color, eyeColor = '#FFFFFF', alive = true, trackPointer = true, mouth = false }: LivingOrbProps) {
  const light = lighten(color, 0.6);
  const mid = lighten(color, 0.08);
  const deep = darken(color, 0.52);
  const rim = lighten(color, 0.3);
  // unique gradient ids per instance — on web every inline <svg> shares the DOM, so a
  // reused id like "orbBody" makes all orbs paint with whichever gradient resolves first
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const BODY = `orbBody-${uid}`;
  const GLOSS = `orbGloss-${uid}`;

  // float (up/down) + breathe (scale) — two independent slow loops
  const floatY = useSharedValue(0);
  const breathe = useSharedValue(0);
  // blink height + autonomous gaze
  const ry = useSharedValue(EYE_RY_OPEN);
  const lookX = useSharedValue(0);
  const lookY = useSharedValue(0);
  // pointer (web)
  const ptrX = useSharedValue(0);
  const ptrY = useSharedValue(0);
  const ptrAct = useSharedValue(0);
  // speaking mouth
  const mouthRy = useSharedValue(1);
  const ref = useRef<React.ComponentRef<typeof View>>(null);

  useEffect(() => {
    floatY.value = withRepeat(withTiming(1, { duration: 2200, easing: Easing.inOut(Easing.sin) }), -1, true);
    breathe.value = withRepeat(withTiming(1, { duration: 2600, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [floatY, breathe]);

  // blink on a randomised cadence
  useEffect(() => {
    const initial = 1500 + Math.random() * 2200;
    const period = 4200 + Math.random() * 2800;
    ry.value = withDelay(initial, withRepeat(withSequence(
      withTiming(EYE_RY_BLINK, { duration: 70, easing: Easing.in(Easing.cubic) }),
      withTiming(EYE_RY_OPEN, { duration: 110, easing: Easing.out(Easing.cubic) }),
      withTiming(EYE_RY_OPEN, { duration: period }),
    ), -1, false));
    return () => { ry.value = EYE_RY_OPEN; };
  }, [ry]);

  // autonomous glance (blended out while the pointer is active)
  useEffect(() => {
    if (!alive) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const glance = () => {
      if (!live) return;
      const dx = (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random() * 0.5);
      const dy = (Math.random() - 0.5) * 0.7;
      lookX.value = withSequence(withTiming(dx, { duration: 480, easing: Easing.inOut(Easing.quad) }), withDelay(800 + Math.random() * 1200, withTiming(0, { duration: 480, easing: Easing.inOut(Easing.quad) })));
      lookY.value = withSequence(withTiming(dy, { duration: 480, easing: Easing.inOut(Easing.quad) }), withDelay(800 + Math.random() * 1200, withTiming(0, { duration: 480, easing: Easing.inOut(Easing.quad) })));
      timer = setTimeout(glance, 2600 + Math.random() * 3200);
    };
    timer = setTimeout(glance, 1200 + Math.random() * 1600);
    return () => { live = false; clearTimeout(timer); lookX.value = 0; lookY.value = 0; };
  }, [alive, lookX, lookY]);

  // pointer follow (web, mouse only)
  useEffect(() => {
    if (!trackPointer || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const REF = 220;
    let raf = 0;
    const onMove = (e: PointerEvent) => {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = ref.current as unknown as { getBoundingClientRect?: () => DOMRect } | null;
        const rect = el?.getBoundingClientRect?.();
        if (!rect) return;
        const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
        ptrX.value = withTiming(Math.max(-1, Math.min(1, (e.clientX - cx) / REF)), { duration: 180, easing: Easing.out(Easing.quad) });
        ptrY.value = withTiming(Math.max(-1, Math.min(1, (e.clientY - cy) / REF)), { duration: 180, easing: Easing.out(Easing.quad) });
        ptrAct.value = withSequence(withTiming(1, { duration: 120 }), withDelay(1400, withTiming(0, { duration: 700, easing: Easing.inOut(Easing.quad) })));
      });
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => { window.removeEventListener('pointermove', onMove); cancelAnimationFrame(raf); ptrAct.value = withTiming(0, { duration: 300 }); };
  }, [trackPointer, ptrX, ptrY, ptrAct]);

  // talking mouth — ry oscillates on an irregular loop so it reads like speech
  useEffect(() => {
    if (!mouth) { mouthRy.value = withTiming(1, { duration: 120 }); return; }
    mouthRy.value = withRepeat(withSequence(
      withTiming(4.2, { duration: 150, easing: Easing.inOut(Easing.quad) }),
      withTiming(1.4, { duration: 130, easing: Easing.inOut(Easing.quad) }),
      withTiming(3.4, { duration: 170, easing: Easing.inOut(Easing.quad) }),
      withTiming(1.1, { duration: 120, easing: Easing.inOut(Easing.quad) }),
      withTiming(2.8, { duration: 150, easing: Easing.inOut(Easing.quad) }),
    ), -1, false);
    return () => { mouthRy.value = 1; };
  }, [mouth, mouthRy]);
  const mouthProps = useAnimatedProps(() => { 'worklet'; return { ry: mouthRy.value }; });

  // breathe scales the whole figure a touch
  const containerStyle = useAnimatedStyle(() => {
    'worklet';
    const s = 1 + breathe.value * 0.035;
    return { transform: [{ scale: s }] };
  });
  // the ball floats; the shadow stays grounded and reacts (smaller/fainter when the ball is up)
  const ballProps = useAnimatedProps(() => { 'worklet'; return { transform: [{ translateY: -floatY.value * 4 }] }; });
  const shadowProps = useAnimatedProps(() => {
    'worklet';
    const up = floatY.value; // 0..1
    return { rx: 26 - up * 5, ry: 5.2 - up * 1.4, opacity: 0.22 - up * 0.08 };
  });
  // eyes carry gaze (pointer blended with autonomous glance) + blink
  const gazeProps = useAnimatedProps(() => {
    'worklet';
    const a = ptrAct.value;
    const gx = ptrX.value * a + lookX.value * (1 - a);
    const gy = ptrY.value * a + lookY.value * (1 - a);
    return { transform: [{ translateX: gx * 3.4 }, { translateY: gy * 2.6 }] };
  });
  const eyeProps = useAnimatedProps(() => { 'worklet'; return { ry: ry.value }; });
  // the specular highlight parallaxes slightly opposite the gaze, which sells the volume
  const glossProps = useAnimatedProps(() => {
    'worklet';
    const a = ptrAct.value;
    const gx = ptrX.value * a + lookX.value * (1 - a);
    return { transform: [{ translateX: -gx * 1.6 }, { translateY: -floatY.value * 3 }] };
  });

  return (
    <Animated.View ref={ref} style={[{ width: size, height: size }, containerStyle]}>
      <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityLabel="ONE">
        <Defs>
          <RadialGradient id={BODY} cx="0.36" cy="0.32" r="0.85">
            <Stop offset="0" stopColor={light} />
            <Stop offset="0.5" stopColor={mid} />
            <Stop offset="1" stopColor={deep} />
          </RadialGradient>
          <RadialGradient id={GLOSS} cx="0.5" cy="0.5" r="0.5">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0.9" />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
          </RadialGradient>
        </Defs>

        {/* grounded contact shadow */}
        <AEllipse animatedProps={shadowProps} cx={CX} cy={84} fill="#000000" />

        {/* the floating ball */}
        <AG animatedProps={ballProps}>
          {/* sphere body */}
          <Circle cx={CX} cy={CY} r={R} fill={`url(#${BODY})`} />
          {/* rim light on the lit side */}
          <Circle cx={CX} cy={CY} r={R} fill="none" stroke={rim} strokeWidth={0.8} strokeOpacity={0.5} />
          {/* glossy specular highlight (parallaxes with gaze) */}
          <AG animatedProps={glossProps}>
            <Ellipse cx={CX - 9} cy={CY - 12} rx={11} ry={8} fill={`url(#${GLOSS})`} />
            <Ellipse cx={CX - 13} cy={CY - 16} rx={2.6} ry={2} fill="#FFFFFF" opacity={0.85} />
          </AG>
          {/* eyes — track the gaze together, blink in sync */}
          <AG animatedProps={gazeProps}>
            <AEllipse animatedProps={eyeProps} cx={EYE_CX_L} cy={EYE_CY} rx={EYE_RX} fill={eyeColor} />
            <AEllipse animatedProps={eyeProps} cx={EYE_CX_R} cy={EYE_CY} rx={EYE_RX} fill={eyeColor} />
          </AG>
          {/* speaking mouth */}
          {mouth ? <AEllipse animatedProps={mouthProps} cx={CX} cy={64} rx={6.5} fill={eyeColor} /> : null}
        </AG>
      </Svg>
    </Animated.View>
  );
}

// (kept for callers that want a plain non-animated shadow wrapper)
export const livingOrbStyles = StyleSheet.create({ wrap: { alignItems: 'center', justifyContent: 'center' } });
