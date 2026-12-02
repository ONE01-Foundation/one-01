/**
 * MvpStack — the new minimal navigation for the rebuilt ONE MVP.
 *
 * Splash + onboarding (Welcome / FirstConversation / SaveYourONE) were
 * removed: Home is the entry point. HomeScreen itself adapts to the
 * user's state (first-time / signed-in / not-signed-in) via the
 * persisted `hasCompletedOnboarding` flag. Sign-in is a bottom sheet
 * triggered by the "Already have ONE? Sign in" link under the Home
 * input bar (no longer a separate stack route).
 *
 * Overlays mounted on Home:
 *   • UnitProfileSheet       (tap on a Unit card)
 *   • IdentitySwitchSheet    (long-press on the Orb / tap on the top header)
 *   • OneProfileSheet        (tap on the Orb)
 *   • SettingsSheet          (from inside OneProfileSheet)
 *   • CreateProcessSheet     (+ icon in the input capsule)
 *   • CreateIdentitySheet    (+ Add Identity inside IdentitySwitchSheet)
 *   • SignInSheet            ("Already have ONE? Sign in")
 */

import React, { useState } from 'react';
import { useSharedValue } from 'react-native-reanimated';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SignInSheet } from '../screens/mvp/SignInSheet';
import { HomeScreen } from '../screens/mvp/HomeScreen';
import { HomeFocus } from '../screens/mvp/HomeFocus';
import { MeetOne } from '../screens/mvp/MeetOne';
import { One01Studio } from '../screens/mvp/One01Studio';
import { One01Platform } from '../screens/mvp/One01Platform';
import { OneRep } from '../screens/one/OneRep';
import { NowScreen } from '../screens/now/NowScreen';
import { atBizUrl, BizScreen } from '../screens/biz/BizScreen';
import { ProfileFocus } from '../screens/mvp/ProfileFocus';
import { UnitProfileSheet } from '../screens/mvp/UnitProfileSheet';
import { IdentitySwitchSheet } from '../screens/mvp/IdentitySwitchSheet';
import { OneProfileSheet } from '../screens/mvp/OneProfileSheet';
import { GlobalSheet } from '../screens/mvp/GlobalSheet';
import { JoinSharedSheet } from '../screens/mvp/JoinSharedSheet';
import { useSharedReplyNotifications } from '../hooks/useSharedReplyNotifications';
import { BusinessSheet } from '../screens/mvp/BusinessSheet';
import { CreateBusinessSheet } from '../screens/mvp/CreateBusinessSheet';
import { DIRECTORY } from '../utils/businessDirectory';
import { useBusinessStore } from '../stores/businessStore';
import { SettingsSheet } from '../screens/mvp/SettingsSheet';
import { CreateProcessSheet } from '../screens/mvp/CreateProcessSheet';
import { CreateIdentitySheet } from '../screens/mvp/CreateIdentitySheet';
import { QuickActionsSheet } from '../screens/mvp/QuickActionsSheet';
import { DeleteAccountSheet } from '../screens/mvp/DeleteAccountSheet';
import { LegalSheet, type LegalDoc } from '../screens/mvp/LegalSheet';
import { useMvpStore } from '../stores/mvpStore';
import { NotificationToast } from '../components/mvp/NotificationToast';
import { SubscriptionPanel } from '../screens/mvp/SubscriptionPanel';
import { CompletionCelebration } from '../components/mvp/CompletionCelebration';
import { useDueReminderWatcher } from '../hooks/useDueReminderWatcher';

export type MvpStackParamList = {
  Home: undefined;
};

const Stack = createNativeStackNavigator<MvpStackParamList>();

export function MvpStack() {
  return (
    <Stack.Navigator
      initialRouteName="Home"
      screenOptions={{ headerShown: false, animation: 'slide_from_right' }}
    >
      <Stack.Screen name="Home">
        {() => <HomeWithOverlays />}
      </Stack.Screen>
    </Stack.Navigator>
  );
}

/**
 * Overlay state shared by Home. Keeps all sheets co-located so they can
 * chain (e.g. ONE Profile → Settings, IdentitySwitch → CreateIdentity).
 */
function useOverlayState() {
  const [openUnitId, setOpenUnitId] = useState<string | null>(null);
  const [identityOpen, setIdentityOpen] = useState(false);
  const [oneProfileOpen, setOneProfileOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [createProcessOpen, setCreateProcessOpen] = useState(false);
  const [createIdentityOpen, setCreateIdentityOpen] = useState(false);
  const [quickActionsOpen, setQuickActionsOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [legalDoc, setLegalDoc] = useState<LegalDoc>(null);
  const [signInOpen, setSignInOpen] = useState(false);
  const [globalOpen, setGlobalOpen] = useState(false);
  // Mirrors Home's voice-call state up so the ONE profile sheet (opened over Home
  // mid-call) can show the call ring on its own orb.
  const [callActive, setCallActive] = useState(false);
  const [businessId, setBusinessId] = useState<string | null>(null);
  const [createBusinessOpen, setCreateBusinessOpen] = useState(false);
  // The pricing / upgrade sheet (opened from the home "שדרג" line).
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  // The clean focus-mode profile (orb tap in focus mode).
  const [profileFocusOpen, setProfileFocusOpen] = useState(false);

  return {
    openUnitId, setOpenUnitId,
    identityOpen, setIdentityOpen,
    oneProfileOpen, setOneProfileOpen,
    settingsOpen, setSettingsOpen,
    createProcessOpen, setCreateProcessOpen,
    createIdentityOpen, setCreateIdentityOpen,
    quickActionsOpen, setQuickActionsOpen,
    deleteOpen, setDeleteOpen,
    legalDoc, setLegalDoc,
    signInOpen, setSignInOpen,
    globalOpen, setGlobalOpen,
    callActive, setCallActive,
    businessId, setBusinessId,
    createBusinessOpen, setCreateBusinessOpen,
    upgradeOpen, setUpgradeOpen,
    profileFocusOpen, setProfileFocusOpen,
  };
}

// Sheet identifiers we may want to "open next" after closing the current one.
type PendingSheet =
  | 'settings'
  | 'identity'
  | 'createIdentity'
  | 'createProcess'
  | 'createBusiness'
  | 'joinShared'
  | 'delete'
  | { legal: NonNullable<LegalDoc> }
  | { unit: string }
  | { business: string };

function HomeWithOverlays() {
  const s = useOverlayState();

  // ONE's heartbeat: surface reminders the moment they come due (toast +
  // timeline + badge), on launch, on foreground, and on a slow interval.
  useDueReminderWatcher();

  // Keep all communication flowing through ONE: live-listen to shared processes
  // and surface the other side's replies as notifications.
  useSharedReplyNotifications();

  // Live cloud businesses (created on this device or on the web). Refresh once
  // on mount so the BusinessSheet + chat discovery see the shared directory.
  const cloudBiz = useBusinessStore((st) => st.cloud);
  const activeIdentityName = useMvpStore(
    (st) => st.identities.find((i) => i.id === st.activeIdentityId)?.name ?? '',
  );
  React.useEffect(() => {
    void useBusinessStore.getState().refresh();
  }, []);

  // Which Home layout to render — switched from Settings → "מסך הבית".
  const homeMode = useMvpStore((st) => st.homeMode);
  // First-run is the MeetOne conversation (early-returned below). Gated on
  // `metOne` (NOT hasCompletedOnboarding, which an anonymous auth sign-in flips
  // on its own). Reactive so the stack swaps to the home the moment it completes.
  const metOne = useMvpStore((st) => st.metOne);
  // Keep the two onboarding flags from ever disagreeing: if the user has met ONE
  // (or was grandfathered past it), they are onboarded — otherwise the classic
  // home would fall back to its old inline "discovery" state. One-time repair.
  React.useEffect(() => {
    if (metOne && !useMvpStore.getState().hasCompletedOnboarding) {
      useMvpStore.getState().markOnboardingComplete();
    }
  }, [metOne]);

  // Live animated index of the ONE profile sheet, shared between the sheet
  // (which writes it as it slides) and HomeScreen (which reads it to bring
  // the home orb back in sync with the close drag). -1 = closed … 1 = full.
  const profileSheetIndex = useSharedValue(-1);
  // Same live-index bridge for the sign-in sheet: SignInSheet writes it as it
  // slides, HomeScreen reads it to drop/return the orb + connect line in sync
  // with the drag (no delayed timer on close). -1 = closed … 0 = open.
  const signInSheetIndex = useSharedValue(-1);
  // Same live-index bridge for ONE01 Global: HomeScreen reads it to fade its
  // input dock back in sync with the Global close drag (no delay).
  const globalSheetIndex = useSharedValue(-1);

  // Bumped when the Timeline is chosen from ONE's profile menu. The timeline
  // itself lives on HomeScreen (it reads the cross-profile history); we close
  // the profile sheet, then bump this so Home raises the drawer.
  const [timelineSignal, setTimelineSignal] = React.useState(0);

  // Demo: fire a small SEQUENCE of unit events so the user sees the toast
  // → card badge → home-aggregate flow naturally without a real backend.
  // Each entry: delay in ms (from Home mount), unit id, message. Skips
  // Demo toast sequence (Instructor Eli / Workout / Movers) was removed
  // once the AI-driven attention broadcast went live. The Home broadcast
  // now surfaces what's hot/stuck/waiting based on real unit state, and
  // notifications fire from real intent events (extract_task, decision,
  // update_process). When a real backend event stream lands, push
  // straight from there into useMvpStore.pushUnitNotification.

  // ── Daily digest ────────────────────────────────────────────────────
  // First open of the day for a signed-in user with at least one unit:
  // ONE drops a "Here's what's waiting" message into the home chat as
  // its first turn. Uses invokeAttentionLines so the digest is
  // grounded in real state. Fires at most once per calendar day.
  React.useEffect(() => {
    const fire = async () => {
      const state = useMvpStore.getState();
      if (!state.hasCompletedOnboarding) return;
      const today = new Date().toISOString().slice(0, 10);
      if (state.lastDigestDate === today) return;
      const activeId = state.activeIdentityId;
      const activeUnits = state.units.filter(
        (u) => u.identityId === activeId,
      );
      if (activeUnits.length === 0) return;
      try {
        const { invokeAttentionLines } = await import('../services/aiChat');
        const { useLocaleStore } = await import('../stores/localeStore');
        const lang = useLocaleStore.getState().language;
        const lines = await invokeAttentionLines({
          identityName: state.identities.find((i) => i.id === activeId)?.name,
          lang,
          units: activeUnits.slice(0, 8).map((u) => ({
            title: u.title,
            emoji: u.emoji,
            latest: u.latestBroadcastText?.[0],
          })),
        });
        if (lines.length === 0) return;
        const top = lines.slice(0, 3).map((l, i) => `${i + 1}. ${l}`).join('\n');
        const header =
          lang === 'he'
            ? `הינה מה שמחכה לך:\n${top}`
            : `Here's what's waiting:\n${top}`;
        const ts = Date.now();
        state.appendHomeChat({
          id: `o_digest_${ts}`,
          from: 'one',
          text: header,
          ts,
        });
        state.markDigestDelivered(today);
      } catch {
        /* network / parse fail — skip, will retry tomorrow */
      }
    };
    // Wait ~1.5s after mount so the home cascade finishes first.
    const t = setTimeout(fire, 1500);
    return () => clearTimeout(t);
  }, []);

  // iOS allows only ONE RN Modal at a time. When the user chains "open
  // Settings from inside OneProfile", we can't just close OneProfile and
  // open Settings — iOS silently drops the second present if it lands while
  // the first Modal is still releasing. The previous fix used a fixed
  // setTimeout, but the actual close duration is non-deterministic
  // (gorhom spring + Modal cleanup), so it was unreliable.
  //
  // Pattern: callers set a `pendingSheet` and close the current sheet. The
  // current sheet's onClose handler then opens the pending one — one frame
  // after the Modal has actually unmounted. A short setTimeout (40ms)
  // lets RN settle before mounting the next Modal.
  const [pendingSheet, setPendingSheet] = React.useState<PendingSheet | null>(null);
  // The "join a shared process" sheet (provider side of a shared Unit).
  const [joinOpen, setJoinOpen] = React.useState(false);
  // TRUE when the currently-open unit was reached via a card LONG-PRESS → the
  // sheet opens straight into chat with the keyboard up. A normal tap clears it.
  const [unitForceChat, setUnitForceChat] = React.useState(false);

  const openPending = React.useCallback(() => {
    if (!pendingSheet) return;
    const which = pendingSheet;
    setPendingSheet(null);
    setTimeout(() => {
      if (which === 'settings') s.setSettingsOpen(true);
      else if (which === 'joinShared') setJoinOpen(true);
      else if (which === 'identity') s.setIdentityOpen(true);
      else if (which === 'createIdentity') s.setCreateIdentityOpen(true);
      else if (which === 'delete') s.setDeleteOpen(true);
      else if (which === 'createProcess') s.setCreateProcessOpen(true);
      else if (which === 'createBusiness') s.setCreateBusinessOpen(true);
      else if (typeof which === 'object' && 'legal' in which) s.setLegalDoc(which.legal);
      else if (typeof which === 'object' && 'business' in which) s.setBusinessId(which.business);
      else if (typeof which === 'object' && 'unit' in which) {
        s.setOpenUnitId(which.unit);
        setTimeout(() => useMvpStore.getState().markUnitOpened(which.unit), 0);
      }
    }, 40);
  }, [pendingSheet, s]);

  // First run — whichever home mode — STARTS by meeting ONE: a short
  // conversation that learns who you are (person or business), sets up your
  // space, and opens your first process. Gated on `metOne` (auth-proof — anon
  // auth flips hasCompletedOnboarding too early to use here). completeMeetOne
  // flips metOne in-store, which re-renders into the real home below.
  // ONE01 Platform — an Expo port of the ONE Platform (the shared layer: ONE /
  // Winzi / MixStar apps on one set of rails). It is the DEFAULT on web
  // (app.one01.io) and has its own onboarding, so it runs BEFORE the ONE
  // first-run conversation; exiting returns to the classic ONE home.
  // ONE לעסקים — checked first so /biz works for an owner who has never opened
  // anything else here.
  if (homeMode === 'biz' || atBizUrl()) {
    return <BizScreen />;
  }

  if (homeMode === 'platform') {
    return <One01Platform onExit={() => useMvpStore.getState().setHomeMode('classic')} />;
  }

  // ONE — דבר אחד: unload everything, get one thing back. Standalone (own
  // store, own look); its way out is at the bottom of "מה אצלי".
  if (homeMode === 'now') {
    return <NowScreen />;
  }

  // ONE — the outbound representative. A clean, from-scratch product surface
  // (its own store + design system), standalone like the platform mode so it
  // isn't gated by the MeetOne first-run. Exit returns to the classic home.
  if (homeMode === 'rep') {
    return <OneRep onExit={() => useMvpStore.getState().setHomeMode('classic')} />;
  }

  if (!metOne) {
    return <MeetOne onDone={() => { /* flags flip in-store → home shows */ }} />;
  }

  // ONE01 "company" / venture-factory demo — a full-surface mode (Settings →
  // ONE01). The consumer ONE app (classic/focus) is untouched; exit returns
  // to the classic home.
  if (homeMode === 'one01') {
    return <One01Studio onExit={() => useMvpStore.getState().setHomeMode('classic')} />;
  }

  return (
    <>
      {homeMode === 'focus' ? (
        <HomeFocus
          onTapUnit={(id) => {
            s.setOpenUnitId(id);
            setTimeout(() => useMvpStore.getState().markUnitOpened(id), 0);
          }}
          onLongPressUnit={(id) => {
            setUnitForceChat(true);
            s.setOpenUnitId(id);
            setTimeout(() => useMvpStore.getState().markUnitOpened(id), 0);
          }}
          onTapOrb={() => {
            if (!useMvpStore.getState().hasCompletedOnboarding) s.setSignInOpen(true);
            else s.setProfileFocusOpen(true);
          }}
          onLongPressOrb={() => {
            if (!useMvpStore.getState().hasCompletedOnboarding) s.setSignInOpen(true);
            else s.setSettingsOpen(true);
          }}
          onTapHeader={() => {
            if (!useMvpStore.getState().hasCompletedOnboarding) s.setSignInOpen(true);
            else s.setIdentityOpen(true);
          }}
          onCreateProcess={() => s.setQuickActionsOpen(true)}
          onSignIn={() => s.setSignInOpen(true)}
          onUpgrade={() => {
            if (!useMvpStore.getState().hasCompletedOnboarding) s.setSignInOpen(true);
            else s.setUpgradeOpen(true);
          }}
        />
      ) : (
      <HomeScreen
        onTapUnit={(id) => {
          setUnitForceChat(false);
          s.setOpenUnitId(id);
          // Opening a unit "consumes" its unread updates (clears the card + Home
          // badge) — but DEFER it one tick so the sheet can still read the unread
          // flag and open straight into CHAT when there was an unseen update.
          setTimeout(() => useMvpStore.getState().markUnitOpened(id), 0);
        }}
        onLongPressUnit={(id) => {
          // Long-press → open the process straight into CHAT with the keyboard up.
          setUnitForceChat(true);
          s.setOpenUnitId(id);
          setTimeout(() => useMvpStore.getState().markUnitOpened(id), 0);
        }}
        // During onboarding, the Orb / identity row would open sheets full
        // of mock data (Ariel's identities, processes, etc.) — those make
        // no sense for a fresh visitor. Funnel them into SignIn instead.
        onTapHeader={() => {
          if (!useMvpStore.getState().hasCompletedOnboarding) {
            s.setSignInOpen(true);
          } else {
            s.setIdentityOpen(true);
          }
        }}
        onTapOrb={() => {
          if (!useMvpStore.getState().hasCompletedOnboarding) {
            s.setSignInOpen(true);
          } else {
            s.setOneProfileOpen(true);
          }
        }}
        onLongPressOrb={() => {
          if (!useMvpStore.getState().hasCompletedOnboarding) {
            s.setSignInOpen(true);
          } else {
            // Long-press the orb → ONE's Settings (identity switch still lives
            // on the identity-name chevron and inside ONE Profile).
            s.setSettingsOpen(true);
          }
        }}
        onCreateProcess={() => s.setQuickActionsOpen(true)}
        onSignIn={() => s.setSignInOpen(true)}
        onUpgrade={() => {
          if (!useMvpStore.getState().hasCompletedOnboarding) {
            s.setSignInOpen(true);
          } else {
            // "שדרג" → the pricing sheet (not Settings).
            s.setUpgradeOpen(true);
          }
        }}
        // When ONE creates a process via the home chat, open it
        // immediately so the next turn happens inside the unit.
        onCreatedFromChat={(unitId) => {
          useMvpStore.getState().markUnitOpened(unitId);
          s.setOpenUnitId(unitId);
        }}
        signInOpen={s.signInOpen}
        profileOpen={s.oneProfileOpen}
        settingsOpen={s.settingsOpen}
        quickActionsOpen={s.quickActionsOpen}
        // A process sheet is open over Home → HomeScreen drops the chat keyboard
        // on open and brings it back on close.
        unitOpen={!!s.openUnitId}
        // ANY overlay up → ONE won't doze off behind it.
        anySheetOpen={
          !!s.openUnitId ||
          s.identityOpen ||
          s.oneProfileOpen ||
          s.settingsOpen ||
          s.createProcessOpen ||
          s.createIdentityOpen ||
          s.quickActionsOpen ||
          s.deleteOpen ||
          !!s.legalDoc ||
          s.signInOpen ||
          s.globalOpen ||
          !!s.businessId ||
          s.createBusinessOpen
        }
        onCallActiveChange={s.setCallActive}
        profileSheetIndex={profileSheetIndex}
        signInSheetIndex={signInSheetIndex}
        onOpenGlobal={() => s.setGlobalOpen(true)}
        globalOpen={s.globalOpen}
        globalSheetIndex={globalSheetIndex}
        onOpenBusiness={(id) => s.setBusinessId(id)}
        openTimelineSignal={timelineSignal}
      />
      )}
      <GlobalSheet
        visible={s.globalOpen}
        onClose={() => { s.setGlobalOpen(false); openPending(); }}
        onJoinShared={() => { setPendingSheet('joinShared'); s.setGlobalOpen(false); }}
        animatedIndex={globalSheetIndex}
      />
      <JoinSharedSheet
        visible={joinOpen}
        onClose={() => setJoinOpen(false)}
        myName={activeIdentityName ?? ''}
      />
      <BusinessSheet
        visible={!!s.businessId}
        // Prefer the live cloud record (carries cloudId → follow + owner
        // dashboard); fall back to the built-in static directory.
        biz={
          cloudBiz.find((b) => b.id === s.businessId) ??
          DIRECTORY.find((b) => b.id === s.businessId) ??
          null
        }
        identityName={activeIdentityName}
        onClose={() => s.setBusinessId(null)}
        onBook={(phrase) => {
          // Hand the booking to the home ONE (same path as typing it) → it
          // creates the appointment process and confirms in chat.
          s.setBusinessId(null);
          useMvpStore.getState().setPendingHomeInput(phrase);
        }}
      />
      <CreateBusinessSheet
        visible={s.createBusinessOpen}
        onClose={() => {
          s.setCreateBusinessOpen(false);
          openPending();
        }}
        // After creating, queue opening the new business sheet — openPending
        // fires it once this Modal has actually released (iOS one-modal rule).
        onCreated={(id) => setPendingSheet({ business: id })}
      />
      <UnitProfileSheet
        unitId={s.openUnitId}
        callActive={s.callActive}
        // onClose flushes any queued sheet (e.g. CreateProcess from the + panel's
        // "New process") once the unit Modal has actually released.
        onClose={() => {
          s.setOpenUnitId(null);
          openPending();
        }}
        onOpenIdentitySwitch={() => s.setIdentityOpen(true)}
        // "New process" from the unit's + panel: close the unit, then open the
        // CreateProcess sheet once the unit Modal has released (pendingSheet).
        onNewProcess={() => {
          setPendingSheet('createProcess');
          s.setOpenUnitId(null);
        }}
      />
      <IdentitySwitchSheet
        visible={s.identityOpen}
        onClose={() => {
          s.setIdentityOpen(false);
          openPending();
        }}
        onAddIdentity={() => {
          setPendingSheet('createIdentity');
          s.setIdentityOpen(false);
        }}
      />
      <OneProfileSheet
        visible={s.oneProfileOpen}
        callActive={s.callActive}
        onClose={() => {
          s.setOneProfileOpen(false);
          // openPending fires the queued sheet (e.g. Settings) AFTER the
          // current sheet has actually slid down + the Modal has released.
          openPending();
        }}
        onOpenIdentitySwitch={() => {
          setPendingSheet('identity');
          s.setOneProfileOpen(false);
        }}
        onOpenSettings={() => {
          setPendingSheet('settings');
          s.setOneProfileOpen(false);
        }}
        onOpenUnit={(unitId) => {
          setPendingSheet({ unit: unitId });
          s.setOneProfileOpen(false);
        }}
        onAddIdentity={() => {
          setPendingSheet('createIdentity');
          s.setOneProfileOpen(false);
        }}
        onCreateBusiness={() => {
          setPendingSheet('createBusiness');
          s.setOneProfileOpen(false);
        }}
        onOpenTimeline={() => {
          // The timeline is an in-Home overlay (not a Modal), so it must appear
          // AFTER the profile sheet has slid away — otherwise it opens behind
          // it. Close first, then bump the signal once the Modal has released.
          s.setOneProfileOpen(false);
          setTimeout(() => setTimelineSignal((n) => n + 1), 340);
        }}
        animatedIndex={profileSheetIndex}
      />
      <SettingsSheet
        visible={s.settingsOpen}
        onClose={() => {
          s.setSettingsOpen(false);
          // Settings also participates in the pendingSheet queue: if the
          // user tapped a sub-sheet trigger (Delete / Legal), open it now
          // that Settings has finished sliding down.
          openPending();
        }}
        onOpenDelete={() => {
          setPendingSheet('delete');
          s.setSettingsOpen(false);
        }}
        onOpenLegal={(doc) => {
          setPendingSheet({ legal: doc });
          s.setSettingsOpen(false);
        }}
      />
      <DeleteAccountSheet
        visible={s.deleteOpen}
        onClose={() => s.setDeleteOpen(false)}
        onConfirmed={() => {
          useMvpStore.getState().reset();
          s.setDeleteOpen(false);
        }}
      />
      <LegalSheet doc={s.legalDoc} onClose={() => s.setLegalDoc(null)} />
      <CreateProcessSheet
        visible={s.createProcessOpen}
        onClose={() => s.setCreateProcessOpen(false)}
        onCreated={(unit) => {
          // After creating, jump straight into the new Unit's profile.
          s.setOpenUnitId(unit.id);
        }}
      />
      <CreateIdentitySheet
        visible={s.createIdentityOpen}
        onClose={() => s.setCreateIdentityOpen(false)}
      />
      <QuickActionsSheet
        visible={s.quickActionsOpen}
        onClose={() => s.setQuickActionsOpen(false)}
        onNewProcess={() => s.setCreateProcessOpen(true)}
      />
      <SignInSheet
        visible={s.signInOpen}
        onClose={() => s.setSignInOpen(false)}
        animatedIndex={signInSheetIndex}
        onSignedIn={() => {
          useMvpStore.getState().markOnboardingComplete();
          s.setSignInOpen(false);
        }}
      />
      {/* Top-of-screen toast: drops in when something happens in a unit
          (instructor confirmed, payment received, etc). Tapping the toast
          opens the related unit's profile sheet. Sits ABOVE all home chrome
          but BELOW modal sheets (they have their own Modal layer). */}
      <NotificationToast
        onPress={(n) => {
          // Open into the unit; defer clearing unread so the sheet opens into
          // CHAT to show the update the toast was about.
          s.setOpenUnitId(n.unitId);
          setTimeout(() => useMvpStore.getState().markUnitOpened(n.unitId), 0);
        }}
      />
      {/* The payoff moment: when a process is marked complete, ONE beams +
          confetti bursts + a warm line names what just became real. It's its
          own Modal so it overlays everything (home and any open sheet). */}
      <CompletionCelebration />
      {/* Pricing / upgrade sheet — a screen-pinned slide-up (not a Modal), so it
          overlays the home directly when the user taps "שדרג". */}
      <SubscriptionPanel visible={s.upgradeOpen} onClose={() => s.setUpgradeOpen(false)} />
      {/* Clean focus-mode profile — identity + selective disclosure. Opening
          Settings / Upgrade closes it first (it's a full-screen Modal). */}
      <ProfileFocus
        visible={s.profileFocusOpen}
        onClose={() => s.setProfileFocusOpen(false)}
        onOpenSettings={() => { s.setProfileFocusOpen(false); setTimeout(() => s.setSettingsOpen(true), 60); }}
        onUpgrade={() => { s.setProfileFocusOpen(false); setTimeout(() => s.setUpgradeOpen(true), 60); }}
      />
      {/* First-run onboarding is the Meet-ONE conversation (early-returned above
          when !metOne) — the old swipe-through OnboardingOverlay is retired. */}
    </>
  );
}

