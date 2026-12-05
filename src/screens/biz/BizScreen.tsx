/**
 * BizScreen — ONE לעסקים. A digital representative for a business or a person: it answers only what was
 * approved, asks the owner about the rest, books and takes orders, and hands ready customers to WhatsApp.
 *
 * The app: a dot that becomes ONE, a welcome, a representative made in a talk with ONE, then the shell —
 * home (running the representative), the network, and ONE in the middle of the bar.
 * Reached from Settings (homeMode 'biz') and, on the web, directly at /biz.
 * Customers never see this screen; theirs is public/r/index.html.
 */
import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { applyWebHead } from '../../utils/webHead';
import { useBizStore } from '../../stores/bizStore';
import { useMvpStore } from '../../stores/mvpStore';
import { FontGate } from '../now/fonts';
import { isWeb, rtlProps } from '../now/ui';
import { Admin } from './Admin';
import { Build } from './Build';
import { Claim, claimInUrl, dropClaimFromUrl } from './Claim';
import { Create } from './Create';
import { B } from './kit';
import { Layer } from './look';
import { Shell } from './Shell';
import { Connect, Splash, Welcome } from './Welcome';

/** /biz?new=demo opens the builder for someone else's business. */
const newDemo = () => isWeb && typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('new') === 'demo';

/** True when the browser is at /biz — the address a business owner is sent to. */
export const atBizUrl = () => isWeb && typeof window !== 'undefined' && window.location.pathname.replace(/\/+$/, '') === '/biz';

export function BizScreen() {
  const hydrated = useBizStore((s) => s.hydrated);
  return <FontGate ground={B.ground} ready={hydrated}><Body /></FontGate>;
}

type Mode = 'app' | 'net' | 'create' | 'build' | 'admin' | 'claim';

function Body() {
  const reps = useBizStore((s) => s.reps);
  const current = useBizStore((s) => s.current);
  const setCurrent = useBizStore((s) => s.setCurrent);
  const operator = useBizStore((s) => s.operator);
  const [claim, setClaim] = useState(claimInUrl);
  const [mode, setMode] = useState<Mode>(() => (claimInUrl() ? 'claim' : newDemo() ? 'build' : 'app'));
  const [connect, setConnect] = useState(false);
  const me = reps.find((r) => r.slug === current) ?? reps[0] ?? null;
  const open = (slug: string) => { setCurrent(slug); setConnect(false); setMode('app'); };
  useEffect(() => {
    applyWebHead(B.ground);
    if (!isWeb || document.querySelector('link[rel=manifest]')) return;
    // iPhone allows alerts only for a site installed from a page with a manifest
    const l = document.createElement('link');
    l.rel = 'manifest'; l.href = '/biz.webmanifest';
    document.head.appendChild(l);
  }, []);

  const shell = (
    <Shell me={mode === 'net' ? null : me} startNet={mode === 'net'} acts={{
      onCreate: () => setMode('create'),
      onAdmin: () => setMode('admin'),
      onWelcome: () => setMode('app'),
      onExit: atBizUrl() ? undefined : () => useMvpStore.getState().setHomeMode('classic'),
    }} />
  );
  return (
    <View {...rtlProps} style={[{ flex: 1, backgroundColor: B.ground }, isWeb ? null : { direction: 'rtl' }]}>
      <StatusBar style="dark" />
      {mode === 'claim' && claim ? <Page><Claim link={claim} onBack={() => { dropClaimFromUrl(); setClaim(null); setMode('app'); }} onDone={(s) => { dropClaimFromUrl(); setClaim(null); open(s); }} /></Page>
        : mode === 'admin' && operator ? <Page><Admin op={operator} onBack={() => setMode('app')} /></Page>
          : mode === 'build' ? <Page><Build demo={newDemo() || !!operator} onDone={() => setMode(me ? 'app' : 'create')} onOpen={open} /></Page>
            : mode === 'create' ? <Create demo={!!operator} onDone={() => setMode('app')} onOpen={open} onSite={() => setMode('build')} />
              : me || mode === 'net' ? <Splash>{shell}</Splash>
                : (
                  <Splash>
                    <View style={{ flex: 1 }}>
                      <Welcome onCreate={() => setMode('create')} onConnect={() => setConnect(true)} onNet={() => setMode('net')} />
                      {connect && <Layer title="התחברות" onClose={() => setConnect(false)}><Connect onOpen={open} onAdmin={() => { setConnect(false); setMode('admin'); }} /></Layer>}
                    </View>
                  </Splash>
                )}
    </View>
  );
}

/** The older screens (taking over a page, building from a site, the operator) keep their plain page. */
function Page({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ width: '100%', maxWidth: 680, alignSelf: 'center', paddingTop: insets.top + 20, paddingBottom: insets.bottom + 48, paddingHorizontal: 18 }}>
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
