/**
 * One01Platform — an Expo port of the ONE Platform. ONE01 and every product
 * (ONE / Winzi / MixStar) share ONE home skeleton, responsive across phone and
 * desktop widths:
 *   • Phone  — top bar (wallet + profile) with a gradient fade, content, and a
 *              bottom bar (shop · bigger centered product mark · create) with a
 *              gradient fade. Long-press the center mark → app switcher.
 *   • Desktop — a top nav bar (wordmark + Home / Market / Creator + wallet +
 *              profile) over centered content; no bottom bar; long-press the
 *              wordmark → app switcher; profile → account dropdown.
 * Content: a Featured / News banner, category pills (with search + filter),
 * then a section (Projects for ONE01 · Games / Shows for products). Background
 * is the product's canvas with a per-product glow at the top.
 */
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  Modal,
  Animated,
  PanResponder,
  StatusBar,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Image,
  Dimensions,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import Svg, { Defs, RadialGradient, Stop, Rect } from 'react-native-svg';
import { haptic } from '../../utils/haptics';
import {
  One01Mark,
  One01Wordmark,
  OneMark,
  WinziMark,
  MixStarMark,
  XitMark,
  SodexMark,
  DargWinMark,
  WalletIcon,
  UserIcon,
  ShopIcon,
  CreateIcon,
  SearchIcon,
  FilterIcon,
  PeopleIcon,
  CalendarIcon,
  ChartIcon,
  EventIcon,
  StatsIcon,
  DepositIcon,
  WithdrawIcon,
  GiftIcon,
  ExitIcon,
  SettingsIcon,
  BoltIcon,
  ProjectsIcon,
  GamesIcon,
  ShowsIcon,
  ProcessesIcon,
  TokensIcon,
  TopicsIcon,
  LevelRing,
} from '../../components/one01/brand';
import { ProductOnboarding } from '../../components/one01/ProductOnboarding';
import { ProfileSetup, type AuthPrefill } from '../../components/one01/ProfileSetup';
import { supabaseService, type AuthedUser } from '../../services/supabaseService';
import { DetailPage, type DetailKind } from '../../components/one01/DetailPage';
import { LivingOrb } from '../../components/one01/LivingOrb';
import { OneChat } from '../../components/one01/OneChat';
import { OneWorld } from '../../components/one01/OneWorld';
import { ProductWebsite } from '../../components/one01/ProductWebsite';
import { PillRow } from '../../components/one01/PillRow';
import { ManageSheet } from '../../components/one01/ManageSheet';
import { SheetWindow, ProfilePage, WalletPage, SettingsPage, NetworkPage, RewardsPage } from '../../components/one01/Panels';
import { CommandOverlay, type Command } from '../../components/one01/CommandOverlay';
import { MiniPlayer, type PlayKind } from '../../components/one01/MiniPlay';
import { useOne01PlatformStore, pendingEarnings, buildNotifs, rewardsAvailable, VENTURE_LADDER, APP_SEED_BALANCES, dayChangePct, type UserCreation, type Venture, type NotifNav } from '../../stores/one01PlatformStore';
import { onboardingFor } from '../../data/one01/onboarding';
import { tr, type Lang } from '../../data/one01/i18n';
import {
  PRODUCTS,
  ECOSYSTEM_APPS,
  FEATURED_SLIDES,
  MARKET,
  MARKET_ONE01,
  VENTURE_KIT,
  CREATOR,
  FRESH_LISTINGS,
  CREATABLES,
  CREATABLES_ONE01,
  RARITIES,
  RARITY_COLOR,
  type Creatable,
  type Rarity,
  HOME,
  HOME_EXTRAS,
  SHOPS,
  SWITCHER_APPS,
  type HomeExtras,
  type ProductId,
  type MarkId,
  type HomeItem,
  type EcosystemApp,
  type ShellTheme,
  type ShellHero,
  type SurfacePillar,
  type HomeCategory,
  type PersonChip,
  CATEGORY_FILTERS,
  levelFor,
} from '../../data/one01/platform';

type HomeId = 'one01' | ProductId;
type Tab = 'home' | 'market' | 'create';
type DrawerKind = 'main' | 'people' | 'events' | 'stats' | 'feed' | 'shop';
/** Descriptor for the main-section ("Projects"/"Games"/…) focused drawer page. */
type MainDrawer = { label: string; homeId: HomeId; items: HomeItem[]; layout: 'rows' | 'cards'; categories: HomeCategory[]; cardKind: DetailKind; onOpenItem: (item: HomeItem) => void };
/** A platform search result (a home item or a Market listing). */
type SearchResult = { type: 'item'; item: HomeItem } | { type: 'market'; pillar: SurfacePillar };
type ProfileTab = 'posts' | 'notifs' | 'about';

const GLOWS: Record<HomeId, string> = { one01: '#E8B923', one: '#6B7280', winzi: '#3B5BDB', mixstar: '#8B5CF6', xit: '#0F7A49', sodex: '#B98B3A' };
const DARK_TILE = '#131317';
const CW = 700; // desktop content column
const WIDE_AT = 900;
const DESKTOP_NAV_H = 72; // desktop top-nav height — drawer/detail overlays sit below it so the bar stays visible

function shellTheme(homeId: HomeId, appearance: 'light' | 'dark' = 'light'): ShellTheme {
  if (homeId === 'one01') {
    if (appearance === 'dark') {
      return {
        homeId, mode: 'dark', mark: 'one01', name: 'ONE01', accent: '#6B7280', glow: '#3A3F4B',
        bg: '#0A0C12', surface: '#161A24', surface2: '#212736', text: '#EEF1F7', muted: '#8C93A6', border: '#2A3040',
      };
    }
    return {
      homeId, mode: 'light', mark: 'one01', name: 'ONE01', accent: '#374151', glow: GLOWS.one01,
      bg: '#F6F7F9', surface: '#FFFFFF', surface2: '#EDEFF3', text: '#0E1116', muted: '#6B7280', border: '#E4E7EC',
    };
  }
  // products keep their own dark brand canvas (the appearance toggle is ONE01-only)
  const p = PRODUCTS[homeId];
  return { homeId, mode: 'dark', mark: p.mark, name: p.name, accent: p.accent, glow: GLOWS[homeId], ...p.canvas };
}

function markAccent(mark: MarkId): string {
  return mark === 'one' ? '#2ED8A7' : mark === 'one01' ? '#111318' : '#10B981';
}

/** Brand accent per app mark — the switcher's selection ring + tile tint. */
const APP_ACCENT: Record<MarkId, string> = {
  one01: '#374151', one: '#2ED8A7', winzi: '#F9D800', mixstar: '#8B5CF6',
  xit: '#1FAE69', dargwin: '#F59E0B', sodex: '#C9CDD4',
};

/** The apps you can swipe through on the home bar (the ones with a full shell). */
const SWIPE_HOMES: HomeId[] = ['one01', 'one', 'winzi', 'mixstar', 'xit', 'sodex'];
// looped page list for the home pager: a clone of the LAST app before, and a clone of the
// FIRST after, so a native paging ScrollView wraps BOTH ways — land on a clone, then jump
// (invisibly) to its real twin. Pages 1..N are the real apps; 0 and N+1 are the clones.
const LOOP: HomeId[] = [SWIPE_HOMES[SWIPE_HOMES.length - 1], ...SWIPE_HOMES, SWIPE_HOMES[0]];
const REAL_FIRST = 1;
const REAL_LAST = SWIPE_HOMES.length;
const pageForApp = (id: HomeId) => SWIPE_HOMES.indexOf(id) + 1;

function Mark({ mark, size, accent, eye }: { mark: MarkId; size: number; accent: string; eye?: string }) {
  switch (mark) {
    case 'one': return <OneMark size={size} color="#FFFFFF" eye="#0A0A0A" />;
    case 'winzi': return <WinziMark size={size} />;
    case 'mixstar': return <MixStarMark size={size} />;
    case 'xit': return <XitMark size={size} />;
    case 'sodex': return <SodexMark size={size} color="#FFFFFF" />;
    case 'dargwin': return <DargWinMark size={size} />;
    case 'one01': default: return <One01Mark size={size} color={accent} />;
  }
}

/** The per-home main-section icon (Projects / Games / Shows / Processes). */
function MainSectionIcon({ homeId, color, size = 20 }: { homeId: HomeId; color: string; size?: number }) {
  switch (homeId) {
    case 'winzi': return <GamesIcon size={size} color={color} />;
    case 'mixstar': return <ShowsIcon size={size} color={color} />;
    case 'one': return <ProcessesIcon size={size} color={color} />;
    case 'xit': return <TokensIcon size={size} color={color} />;
    case 'sodex': return <TopicsIcon size={size} color={color} />;
    case 'one01': default: return <ProjectsIcon size={size} color={color} />;
  }
}

/* ══════════════════════════════════ root ══════════════════════════════════ */

export function One01Platform({ onExit }: { onExit: () => void }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const wide = width >= WIDE_AT;
  // app pager: a native horizontal paging ScrollView between shell apps (wallet-style
  // card switching — no JS commit, no delay). pagerIndexRef = the settled page so an
  // external app change (switcher / wallet) jumps the pager without fighting a scroll.
  const pagerRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const pagerIndexRef = useRef(REAL_FIRST); // the PAGE index (1..N real; 0 / N+1 are clones)
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const didInitPager = useRef(false);
  // a shared vertical scroll position across the home panes — scroll down in one app,
  // swipe to another, and it opens at the same spot ("scrolls all products together")
  const homeScrollY = useRef(0);
  const paneScrolls = useRef<Record<string, React.ComponentRef<typeof ScrollView> | null>>({});
  // the app a profile/wallet sheet pager is currently on — committed to homeId only when
  // the sheet CLOSES (committing during the swipe races the home pager on modal unmount)
  const sheetAppRef = useRef<HomeId>('one01');
  // a Modal (sheet) mount/unmount makes RNW reset the home ScrollView's scroll to 0 and
  // fire a spurious scroll → a false app-commit. So while a sheet is open we LOCK commits,
  // and on close we restore the home pager to the current app (see the layout effect below).
  const pagerLock = useRef(false);
  const prevSheet = useRef<string | null>(null);
  // scroll offset of the pager → each page scales as it leaves/enters centre (cards on
  // black = the "flow"), and the floating logo shrinks mid-transition then grows back as
  // the new app's mark — which hides the brief logo-swap delay
  const scrollX = useRef(new Animated.Value(0)).current;
  // keep-alive: each shell app's screen stays mounted once visited, so switching is
  // just a slide of a pre-rendered pane — no re-render, no multi-second freeze.
  const [mounted, setMounted] = useState<HomeId[]>(['one01']);
  const ensureMounted = useCallback((id: HomeId) => setMounted((m) => (m.includes(id) ? m : [...m, id])), []);
  // which apps have their Market / Creator mounted — kept small so a tab switch mounts only
  // the current app's heavy view (then warms the rest staggered), not all 4 at once (freeze)
  const [marketMount, setMarketMount] = useState<HomeId[]>([]);
  const [createMount, setCreateMount] = useState<HomeId[]>([]);
  // a stable handler bag (identity never changes) so React.memo on HomePane holds
  // across swipes; the ref carries the live closures, re-pointed each render below.
  const handlersRef = useRef<HomeHandlers>(null as unknown as HomeHandlers);
  const homeHandlers = useMemo<HomeHandlers>(() => ({
    onOpen: (k, i, themeId) => handlersRef.current.onOpen(k, i, themeId),
    onOpenDrawer: (k) => handlersRef.current.onOpenDrawer(k),
    onOpenBanner: (s) => handlersRef.current.onOpenBanner(s),
    onOpenSearch: () => handlersRef.current.onOpenSearch(),
    onOpenVenture: (id) => handlersRef.current.onOpenVenture(id),
    onWallet: () => handlersRef.current.onWallet(),
    onProfile: () => handlersRef.current.onProfile(),
    onRewards: () => handlersRef.current.onRewards(),
    onBuy: (price, title, kind) => handlersRef.current.onBuy(price, title, kind),
    onOpenMarket: (p) => handlersRef.current.onOpenMarket(p),
    onBuild: (p, surface) => handlersRef.current.onBuild(p, surface),
    onToast: (m) => handlersRef.current.onToast(m),
    registerScroll: (hid, ref) => handlersRef.current.registerScroll(hid, ref),
    onVScroll: (y) => handlersRef.current.onVScroll(y),
    onOpenWorld: () => handlersRef.current.onOpenWorld?.(),
  }), []);

  // persisted platform state — onboard once, one live credit balance
  const appearance = useOne01PlatformStore((s) => s.appearance);
  const lang = useOne01PlatformStore((s) => s.lang);
  const showOrb = useOne01PlatformStore((s) => s.showOrb);
  const entered = useOne01PlatformStore((s) => s.entered);
  const setEntered = useOne01PlatformStore((s) => s.setEntered);
  const displayName = useOne01PlatformStore((s) => s.displayName);
  const onboarded = useOne01PlatformStore((s) => s.onboarded);
  const markOnboarded = useOne01PlatformStore((s) => s.markOnboarded);
  const debit = useOne01PlatformStore((s) => s.debit);
  const addToInventory = useOne01PlatformStore((s) => s.addToInventory);
  const withdrawApp = useOne01PlatformStore((s) => s.withdrawApp);
  const publishCreation = useOne01PlatformStore((s) => s.publishCreation);
  const markNotifsSeen = useOne01PlatformStore((s) => s.markNotifsSeen);
  const openProfile = () => {
    const { transactions, notifsSeenAt } = useOne01PlatformStore.getState();
    const unread = buildNotifs(transactions).filter((n) => n.ts > notifsSeenAt).length;
    // the profile avatar now carries the unread dot — if there's anything new,
    // open straight on Notifications and clear it; otherwise land on Posts
    if (unread > 0) { markNotifsSeen(); setProfileTab('notifs'); } else setProfileTab('posts');
    setSheet('profile');
  };

  const [homeId, setHomeId] = useState<HomeId>('one01');
  const [tab, setTab] = useState<Tab>('home');
  const [onboardFor, setOnboardFor] = useState<ProductId | null>(null);
  const [sheet, setSheet] = useState<null | 'wallet' | 'profile' | 'switch' | 'settings' | 'network' | 'rewards'>(null);
  const [profileTab, setProfileTab] = useState<ProfileTab>('posts');
  const [externalApp, setExternalApp] = useState<EcosystemApp | null>(null);
  const [detail, setDetail] = useState<{ kind: DetailKind; item: HomeItem; themeId?: HomeId } | null>(null);
  const [oneChatOpen, setOneChatOpen] = useState(false);
  const [worldOpen, setWorldOpen] = useState(false);
  const [siteId, setSiteId] = useState<ProductId | null>(null);
  const [play, setPlay] = useState<{ kind: PlayKind; item: HomeItem; themeId?: HomeId } | null>(null);
  const [drawer, setDrawer] = useState<{ kind: DrawerKind } | null>(null);
  const [ventureId, setVentureId] = useState<string | null>(null);
  const [manageId, setManageId] = useState<ProductId | null>(null);
  const [person, setPerson] = useState<{ chip: PersonChip; role: string } | null>(null);
  const [bannerSlide, setBannerSlide] = useState<ShellHero | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  // AI command bar (hold the logo to talk / flick it up to type) + a deposit amount to
  // pre-fill when a command like "deposit $20 in Winzi" routes into the wallet
  const [cmdMode, setCmdMode] = useState<null | 'voice' | 'text'>(null);
  const [depositPreset, setDepositPreset] = useState<number | null>(null);
  // auth: the signed-in Supabase user (web redirect / native), or a demo prefill
  // (WhatsApp / wallet / guest). Either one drives the one-time profile setup.
  const [authUser, setAuthUser] = useState<AuthedUser | null>(null);
  const [demoAuthed, setDemoAuthed] = useState<AuthPrefill | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [toastSeq, setToastSeq] = useState(0);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = (msg: string) => {
    setToast(msg);
    setToastSeq((n) => n + 1); // re-key so the pop animation replays even for the same text
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2200);
  };

  // web mobile: tint the browser chrome (status bar / toolbar) + the root paint to
  // the current product, so the safe-area regions match instead of the ONE app's light
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    // the native pager shows the real neighbour app during the slide (no black backdrop),
    // so the chrome just follows the settled app's colour
    const bg = shellTheme(homeId, appearance).bg;
    // replace any existing theme-color metas (the base build ships light ones)
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.parentNode && m.parentNode.removeChild(m));
    const meta = document.createElement('meta');
    meta.setAttribute('name', 'theme-color');
    meta.setAttribute('content', bg);
    document.head.appendChild(meta);
    try {
      document.documentElement.style.transition = 'background-color 240ms ease';
      document.documentElement.style.backgroundColor = bg;
      if (document.body) { document.body.style.transition = 'background-color 240ms ease'; document.body.style.backgroundColor = bg; }
    } catch { /* no DOM */ }
  }, [homeId, appearance]);

  // tapping a notification / feed post jumps to whatever it's about
  const onNotifNav = (nav: NotifNav) => {
    if (nav.kind === 'wallet') { setSheet('wallet'); return; }
    if (nav.kind === 'network') { setSheet('network'); return; }
    setSheet(null);
    if (nav.kind === 'home') { haptic.select(); setHomeId(nav.homeId as HomeId); setTab('home'); }
    else if (nav.kind === 'market') { setTab('market'); }
    else if (nav.kind === 'create') { setTab('create'); }
  };

  // detect a real sign-in: on mount (web picks up the OAuth/magic-link redirect
  // via detectSessionInUrl) and on any later auth change. A returning user (name
  // already chosen) goes straight in; a new one falls through to profile setup.
  useEffect(() => {
    let unsub = () => {};
    (async () => {
      supabaseService.initialize();
      const enterIfReturning = () => { if (useOne01PlatformStore.getState().displayName) useOne01PlatformStore.getState().setEntered(true); };
      const u = await supabaseService.currentUser();
      if (u) { setAuthUser(u); enterIfReturning(); }
      unsub = supabaseService.onAuthChange((user) => { setAuthUser(user); if (user) enterIfReturning(); });
    })();
    return () => unsub();
  }, []);

  // a focused drawer view belongs to the current home/tab — drop it on any switch
  useEffect(() => { setDrawer(null); }, [tab, homeId]);
  // when a profile/wallet sheet opens, seed its pager app to the app it opened from
  useEffect(() => { if (sheet === 'profile' || sheet === 'wallet') sheetAppRef.current = homeId; }, [sheet]); // eslint-disable-line react-hooks/exhaustive-deps
  // any app change (swipe / switcher / wallet) keeps that app's pane mounted
  useEffect(() => { ensureMounted(homeId); }, [homeId, ensureMounted]);
  // warm the other shell apps shortly after load — staggered, off the critical path —
  // so every pane is pre-rendered before the user swipes and even the first swipe to
  // each app is freeze-free (keep-alive: they then stay mounted for the session)
  useEffect(() => {
    if (!entered || wide) return;
    const timers = SWIPE_HOMES.map((id, i) => setTimeout(() => ensureMounted(id), 450 + i * 280));
    return () => timers.forEach(clearTimeout);
  }, [entered, wide, ensureMounted]);
  // on entering Market/Creator: mount ONLY the CURRENT app's heavy view. Warming every app's
  // SurfaceView/CreatorChat was what froze the tab switch for seconds (mounting 4 heavy trees
  // at once); other apps mount their heavy view on demand when you swipe to them (commitPage).
  useEffect(() => {
    if (wide || tab === 'home') return;
    const setMount = tab === 'market' ? setMarketMount : setCreateMount;
    setMount((m) => (m.includes(homeId) ? m : [...m, homeId]));
  }, [tab, homeId, wide]);
  // the looped pager starts with a clone at page 0 — land on the current app's REAL page.
  // A layout effect (before paint) so there's no 1-frame flash of the clone, and NOT a
  // per-render contentOffset prop (RNW re-applies that on every render → mid-swipe jumps).
  useLayoutEffect(() => {
    if (!entered || wide || didInitPager.current || width <= 0) return;
    didInitPager.current = true;
    const p = pageForApp(homeId);
    pagerIndexRef.current = p;
    const place = () => pagerRef.current?.scrollTo({ x: p * width, animated: false });
    place();
    requestAnimationFrame(place);
  }, [entered, wide, width]); // eslint-disable-line react-hooks/exhaustive-deps
  // lock the home pager's commits while any sheet is open (so the modal's scroll-reset
  // can't fire a false app-switch); when a sheet CLOSES, restore the pager to the current
  // app (= the app a profile/wallet pager ended on) and unlock once it has settled.
  useLayoutEffect(() => {
    if (wide) return;
    const was = prevSheet.current;
    prevSheet.current = sheet;
    if (sheet) { pagerLock.current = true; return; }
    if (!was) return; // homeId changed from a home swipe (no sheet) — don't fight it
    const page = pageForApp(homeId);
    pagerIndexRef.current = page;
    const place = () => pagerRef.current?.scrollTo({ x: page * width, animated: false });
    place();
    const t1 = setTimeout(place, 120);
    const t2 = setTimeout(() => { place(); pagerLock.current = false; }, 340);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [sheet, homeId, width, wide]);
  // when the app changes from OUTSIDE the pager (switcher / wallet / notification), jump
  // the pager to that page. No-op when the change came from the pager itself (the settle
  // handler already set pagerIndexRef to this index), so a user swipe is never fought.
  useEffect(() => {
    if (wide) return;
    const page = pageForApp(homeId);
    if (LOOP[pagerIndexRef.current] !== homeId) {
      pagerIndexRef.current = page;
      pagerRef.current?.scrollTo({ x: page * width, animated: false });
    }
  }, [homeId, width, wide]);

  const enterProduct = (id: ProductId) => {
    markOnboarded(id);
    setOnboardFor(null); setHomeId(id); setTab('home');
  };
  const openProduct = (id: ProductId) => {
    haptic.select();
    if (onboarded.includes(id)) { setHomeId(id); setTab('home'); } else setOnboardFor(id);
  };
  // adopt the page the pager is nearest to — updates the logo/theme (the chrome follows
  // via the theme-color effect). Committed at the HALFWAY crossing (from onPagerScroll),
  // so the logo swaps while it's shrunk mid-transition, not after the slide finishes.
  const commitPage = (x: number) => {
    if (pagerLock.current) return; // a sheet is open → ignore the modal's spurious scrolls
    const page = Math.max(0, Math.min(LOOP.length - 1, Math.round(x / width)));
    pagerIndexRef.current = page;
    const id = LOOP[page];
    // keep the current tab — swiping pages apps on home/market/create alike
    if (id !== homeId) {
      haptic.select(); setHomeId(id); ensureMounted(id);
      // if we're on Market/Creator, mount THIS app's heavy view on demand (we no longer warm
      // every app up front — that was the tab-switch freeze)
      if (tab === 'market') setMarketMount((m) => (m.includes(id) ? m : [...m, id]));
      else if (tab === 'create') setCreateMount((m) => (m.includes(id) ? m : [...m, id]));
      // open the new app's home at the same vertical spot (scroll all products together) —
      // scroll the VISIBLE page (keyed by page, since clone pages share an app id)
      requestAnimationFrame(() => paneScrolls.current[String(page)]?.scrollTo({ y: homeScrollY.current, animated: false }));
    }
  };
  // after the scroll settles on a CLONE page, jump (invisibly) to its real twin → the loop
  const onSettled = (x: number) => {
    const page = Math.round(x / width);
    if (page <= 0) { pagerIndexRef.current = REAL_LAST; pagerRef.current?.scrollTo({ x: REAL_LAST * width, animated: false }); }
    else if (page >= LOOP.length - 1) { pagerIndexRef.current = REAL_FIRST; pagerRef.current?.scrollTo({ x: REAL_FIRST * width, animated: false }); }
  };
  const onPagerScroll = (e: { nativeEvent: { contentOffset: { x: number } } }) => {
    const x = e.nativeEvent.contentOffset.x;
    const page = Math.max(0, Math.min(LOOP.length - 1, Math.round(x / width)));
    ensureMounted(LOOP[page]);
    // crossed the midpoint toward another page → commit now (logo is at its smallest here)
    if (page !== pagerIndexRef.current) commitPage(x);
    // debounced settle → wrap-jump (fires from a real browser scroll where momentum doesn't)
    if (settleTimer.current) clearTimeout(settleTimer.current);
    settleTimer.current = setTimeout(() => onSettled(x), 140);
  };
  const onPagerSettle = (e: { nativeEvent: { contentOffset: { x: number } } }) => {
    if (settleTimer.current) clearTimeout(settleTimer.current);
    const x = e.nativeEvent.contentOffset.x;
    commitPage(x); onSettled(x);
  };
  // native-driven scroll → scrollX (powers the per-page scale). The JS listener (warm-mount
  // + settle + chrome) is called through a ref so the Animated.event stays stable forever
  // (no re-attach) yet always runs this render's handler (current width/homeId, no stale).
  const scrollCbRef = useRef(onPagerScroll);
  scrollCbRef.current = onPagerScroll;
  // useNativeDriver:false so the value updates on web too (RNW's native path doesn't feed
  // the JS value); the pages are kept-alive + memoised, so nothing re-renders during the
  // scroll and the per-frame cost is just a scale setNativeProps — stays smooth.
  const onPagerAnimatedScroll = useMemo(
    () => Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], { useNativeDriver: false, listener: (e: unknown) => scrollCbRef.current(e as { nativeEvent: { contentOffset: { x: number } } }) }),
    [scrollX],
  );
  // the floating logo's scale across the swipe: full at each page, pinched to 0.5 at the
  // midpoints. Paired with the halfway commit, the mark swaps while pinched, then grows
  // back as the NEW app's logo → the swap reads as intentional, not a late jump.
  const logoScale = useMemo(() => {
    const inputRange: number[] = [];
    const outputRange: number[] = [];
    for (let i = 0; i < LOOP.length; i++) {
      inputRange.push(i * width); outputRange.push(1);
      if (i < LOOP.length - 1) { inputRange.push((i + 0.5) * width); outputRange.push(0.5); }
    }
    return scrollX.interpolate({ inputRange, outputRange, extrapolate: 'clamp' });
  }, [scrollX, width]);
  // a sideways flick on the floating logo pages to the adjacent page (a clone when at an
  // edge → the settle handler then wraps), so the logo loops both ways like the swipe
  const flickApp = (dir: 1 | -1) => {
    const next = pagerIndexRef.current + dir;
    ensureMounted(LOOP[Math.max(0, Math.min(LOOP.length - 1, next))]);
    pagerRef.current?.scrollTo({ x: next * width, animated: true });
  };
  // close a profile/wallet sheet and adopt the app its pager ended on (the layout effect
  // then restores the home pager to it) — so closing lands on the app you swiped to
  const closeSheetAdopting = () => {
    const app = sheetAppRef.current;
    setSheet(null);
    if (SWIPE_HOMES.includes(app)) { setHomeId(app); setTab('home'); ensureMounted(app); }
  };
  // the AI command bar's parsed action → performed INSIDE the product (demo intents)
  const runCommand = (c: Command) => {
    setCmdMode(null);
    const toApp = (id: string) => { if (SWIPE_HOMES.includes(id as HomeId)) { haptic.select(); setHomeId(id as HomeId); setTab('home'); ensureMounted(id as HomeId); } };
    const label = (id: string) => (id === 'one01' ? 'ONE01' : id === 'one' ? 'ONE' : id === 'winzi' ? 'Winzi' : 'MixStar');
    if (c.kind === 'deposit') {
      toApp(c.app);
      setDepositPreset(c.amount || null);
      setSheet('wallet');
      showToast(`${label(c.app)} deposit${c.amount ? ` · $${c.amount}` : ''}`);
    } else if (c.kind === 'gameInvite') {
      toApp(c.app);
      haptic.success();
      showToast(`Private ${c.game} invite${c.amount ? ` · $${c.amount}` : ''} — ready to send`);
    } else if (c.kind === 'open') {
      toApp(c.app);
    }
  };
  const buyPillar = (price: string, title: string, kind: 'market' | 'create'): boolean => {
    if (kind === 'create') { haptic.success(); showToast(`Opened “${title}” in Creator`); return true; }
    const n = parseInt(price.replace(/[^0-9]/g, ''), 10) || 0;
    if (n === 0) { haptic.success(); showToast(`Added “${title}”`); return true; }
    if (debit(n, `Market · ${title}`)) { haptic.success(); showToast(`Got “${title}”  ·  −⟡${n}`); return true; }
    haptic.warning(); showToast('Not enough credits'); return false;
  };
  const openDetail = (kind: DetailKind, item: HomeItem, themeId?: HomeId) => { haptic.select(); setDetail({ kind, item, themeId }); };
  // ONE pulled an item from a product in chat — open it in that product's own theme
  const openPull = (kind: DetailKind, item: HomeItem, themeId: ProductId) => { setOneChatOpen(false); openDetail(kind, item, themeId); };
  const openMarketDetail = (p: SurfacePillar) => {
    haptic.select();
    setDetail({ kind: 'market', item: { id: `mk_${p.id}`, title: p.title, subtitle: p.tagline, emoji: p.emoji, priceLabel: p.price, blurb: p.detail } });
  };
  const buildPillar = (p: SurfacePillar, surface: string) => {
    publishCreation({ title: p.title, emoji: p.emoji, kind: p.id, surface });
    haptic.success();
    showToast(`Published “${p.title}” — now live on the Market`);
  };
  const onSearchResult = (res: SearchResult) => {
    setSearchOpen(false);
    if (res.type === 'item') {
      const kind: DetailKind = homeId === 'winzi' ? 'game' : homeId === 'mixstar' ? 'show' : homeId === 'one' ? 'process' : 'project';
      openDetail(kind, res.item);
    } else {
      openMarketDetail(res.pillar);
    }
  };
  const detailPrimary = () => {
    if (!detail) return;
    const it = detail.item;
    if (detail.kind === 'project') {
      setDetail(null);
      if (it.product) openProduct(it.product);
      else { const app = ECOSYSTEM_APPS.find((a) => a.id === it.id); if (app) setExternalApp(app); }
    } else if (detail.kind === 'game' || detail.kind === 'show') {
      // keep the launching product's theme (a show opened from a themed detail stays in its colours)
      setPlay({ kind: detail.kind, item: it, themeId: detail.themeId });
      setDetail(null);
    } else if (detail.kind === 'market') {
      // pay from the product's OWN wallet (a Winzi skin comes out of the Winzi wallet);
      // a plain Market listing (no themeId) pays from the main ONE01 wallet
      const wallet = (detail.themeId as string | undefined) ?? 'one01';
      const n = parseInt((it.priceLabel ?? '').replace(/[^0-9]/g, ''), 10) || 0;
      const bought = n === 0 || withdrawApp(wallet, n, `Bought · ${it.title}`);
      if (bought) {
        haptic.success();
        addToInventory({ id: it.id, title: it.title, subtitle: it.subtitle, emoji: it.emoji, bg: it.bg });
        showToast(n === 0 ? `Added “${it.title}”` : `Got “${it.title}”  ·  −⟡${n}`);
        setDetail(null);
      } else { haptic.warning(); showToast('Not enough credits'); }
    } else {
      haptic.success(); // process: Continue
    }
  };
  const pickApp = (id: string) => {
    setSheet(null);
    if (id === 'one01') { haptic.select(); setHomeId('one01'); setTab('home'); return; }
    const a = SWITCHER_APPS.find((s) => s.id === id);
    if (a?.product) openProduct(a.product);
    else { const app = ECOSYSTEM_APPS.find((e) => e.id === id); if (app) setExternalApp(app); }
  };

  if (!entered) {
    // a signed-in session or a demo sign-in → prefill for the one-time name/photo step
    const prefill: AuthPrefill | null =
      demoAuthed ??
      (authUser ? { name: authUser.name, email: authUser.email, avatarUrl: authUser.avatarUrl, method: authUser.avatarUrl ? 'google' : 'email' } : null);
    if (prefill && !displayName) return <ProfileSetup prefill={prefill} onDone={() => setDemoAuthed(null)} />;
    return (
      <ProductOnboarding
        config={onboardingFor('one01')}
        account
        onFinish={(pf) => {
          // real web OAuth / magic link return via the session listener; here we
          // get the synchronous paths (WhatsApp demo, wallet, guest, native OAuth)
          if (!pf) { setEntered(true); return; }
          if (useOne01PlatformStore.getState().displayName) setEntered(true); // returning
          else setDemoAuthed(pf); // new → profile setup
        }}
      />
    );
  }
  if (onboardFor) return <ProductOnboarding config={onboardingFor(onboardFor)} onFinish={() => enterProduct(onboardFor)} />;

  const th = shellTheme(homeId, appearance);
  const topPad = wide ? 88 : 100;
  const bottomPad = (wide ? 40 : 120) + insets.bottom;

  // the main section ("Projects"/"Games"/…) as a focused drawer page
  const homeCfg = HOME[homeId];
  const mainCardKind: DetailKind = homeId === 'winzi' ? 'game' : homeId === 'mixstar' ? 'show' : homeId === 'one' ? 'process' : homeId === 'sodex' ? 'knowledge' : 'project';
  const drawerMain: MainDrawer = {
    label: homeCfg.sectionTitle,
    homeId,
    items: homeCfg.items,
    layout: homeCfg.layout,
    categories: homeCfg.categories,
    cardKind: mainCardKind,
    // open the item's card ON TOP of the drawer (keep the drawer mounted underneath) so
    // closing the card returns to where you were in the drawer, not all the way home
    onOpenItem: (item) => { openDetail(homeCfg.layout === 'rows' ? 'project' : mainCardKind, item); },
  };


  // keep the ref pointing at this render's live closures so the stable homeHandlers
  // (passed to every memoized pane) always call through to the current state setters
  handlersRef.current = {
    onOpen: openDetail,
    onOpenWorld: () => setWorldOpen(true),
    onOpenDrawer: (k) => setDrawer({ kind: k }),
    onOpenBanner: (s) => setBannerSlide(s),
    onOpenSearch: () => setSearchOpen(true),
    onOpenVenture: (id) => setVentureId(id),
    onWallet: () => setSheet('wallet'),
    onProfile: openProfile,
    onRewards: () => setSheet('rewards'),
    onBuy: buyPillar,
    onOpenMarket: openMarketDetail,
    onBuild: buildPillar,
    onToast: showToast,
    registerScroll: (hid, ref) => { paneScrolls.current[hid] = ref; },
    onVScroll: (y) => { homeScrollY.current = y; },
  };

  // market / create for the CURRENT app — an overlay above the home pager
  const marketCreate =
    tab === 'market' ? (
      <SurfaceView th={th} wide={wide} kind="market" topPad={topPad} bottomPad={bottomPad} onBuy={buyPillar} onOpenMarket={openMarketDetail} onBuild={buildPillar} onToast={showToast} lang={lang} onGoCreate={() => setTab('create')} onOpenVenture={(id) => setVentureId(id)} />
    ) : tab === 'create' ? (
      <CreatorChat th={th} wide={wide} topPad={topPad} bottomPad={bottomPad} onToast={showToast} onOpenWallet={() => setSheet('wallet')} onOpenVenture={(id) => setVentureId(id)} lang={lang} />
    ) : null;
  return (
    <View style={[styles.flex, { backgroundColor: '#000' }]}>
      <StatusBar barStyle={th.mode === 'dark' ? 'light-content' : 'dark-content'} />

      {wide ? (
        <View style={[styles.flex, { backgroundColor: th.bg, paddingTop: insets.top }]}>
          <TopGlow th={th} w={width} h={Math.round(height * 0.62)} />
          <View style={styles.flex}>
            {tab === 'home' && <HomeContent th={th} wide topPad={topPad} bottomPad={bottomPad} onOpen={openDetail} onOpenDrawer={(k) => setDrawer({ kind: k })} onOpenBanner={(s) => setBannerSlide(s)} onOpenSearch={() => setSearchOpen(true)} onOpenVenture={(id) => setVentureId(id)} onOpenWorld={() => setWorldOpen(true)} lang={lang} />}
            {marketCreate}
          </View>
          <ScreenCurve th={th} />
          <DesktopNav th={th} tab={tab} setTab={setTab} onWallet={() => setSheet('wallet')} onProfile={openProfile} onRewards={() => setSheet('rewards')} onPickApp={pickApp} onSettings={() => setSheet('settings')} onExit={onExit} lang={lang} />
        </View>
      ) : (
        <>
          {/* app pager: a NATIVE horizontal paging ScrollView of the shell screens. The
              swipe between apps is the browser/OS scroll itself — instant, flick-to-flick.
              Each pane renders the CURRENT TAB (home / market / create), so a sideways
              swipe moves between apps on whatever tab you're on. Card-scale off scrollX. */}
          <Animated.ScrollView
            ref={pagerRef}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            scrollEventThrottle={16}
            onScroll={onPagerAnimatedScroll}
            onMomentumScrollEnd={onPagerSettle}
            onScrollEndDrag={onPagerSettle}
            style={styles.flex}
          >
            {LOOP.map((hid, page) => {
              const scale = scrollX.interpolate({
                inputRange: [(page - 1) * width, page * width, (page + 1) * width],
                outputRange: [0.9, 1, 0.9],
                extrapolate: 'clamp',
              });
              return (
                <Animated.View key={page} style={{ width, height, transform: [{ scale }] }}>
                  <View style={{ flex: 1, backgroundColor: shellTheme(hid, appearance).bg, paddingTop: insets.top }}>
                    {mounted.includes(hid) ? (
                      <HomePane hid={hid} paneKey={String(page)} tab={tab} marketOn={marketMount.includes(hid)} createOn={createMount.includes(hid)} appearance={appearance} width={width} height={height} topInset={insets.top} bottomInset={insets.bottom} topPad={topPad} bottomPad={bottomPad} lang={lang} setTab={setTab} h={homeHandlers} />
                    ) : null}
                  </View>
                </Animated.View>
              );
            })}
          </Animated.ScrollView>
          {/* the persistent logo floats above — tap = switcher / home, sideways flick = page apps,
              hold = talk to ONE, flick up = type a command; it pinches small mid-swipe */}
          <FloatingLogo th={th} isHome={tab === 'home'} onHome={() => setTab('home')} onSwitch={() => setSheet('switch')} onFlick={flickApp} onVoice={() => setCmdMode('voice')} onScrollUp={() => setCmdMode('text')} scale={logoScale} bottomInset={insets.bottom} />
        </>
      )}

      {/* ONE's living presence — floats ABOVE the home surface as a draggable chat-bubble,
          wearing the current shell's colour. Off by default; enabled in Settings. Mounted
          here so open drawers/sheets/detail (rendered after) stack over it; never pushes layout. */}
      {showOrb && <FloatingOrb th={th} color={th.accent} width={width} height={height} topInset={insets.top} bottomInset={insets.bottom} wide={wide} onTap={() => setOneChatOpen(true)} />}

      {/* ONE World — the personal layer above every platform: your ONE + all your live actions
          and recommendations across products, before entering any. Rendered BEFORE the drawer/
          detail so an item opened from it (onOpenItem → themed detail) stacks ON TOP. */}
      {worldOpen && (
        <OneWorld
          onClose={() => setWorldOpen(false)}
          onEnter={(id) => { setWorldOpen(false); openProduct(id); }}
          onOpenItem={(kind, item, themeId) => openDetail(kind, item, themeId)}
          onTalk={() => setOneChatOpen(true)}
        />
      )}

      {/* a focused drawer: desktop = a page BELOW the top nav, mobile = bottom sheet. Rendered
          BEFORE the detail so a card opened from a drawer item stacks ON TOP (and closing it
          returns to the drawer, not home). */}
      {drawer && tab === 'home' && (
        <DrawerOverlay th={th} wide={wide} kind={drawer.kind} extras={HOME_EXTRAS[homeId]} main={drawerMain} topInset={insets.top} onBack={() => setDrawer(null)} onSearch={() => { setDrawer(null); setSearchOpen(true); }} onOpenPerson={(chip, role) => setPerson({ chip, role })} onOpenShop={(it) => openDetail('market', it, homeId)} lang={lang} />
      )}

      {/* detail opens as a card sheet (mobile) / a page below the nav (desktop), above the drawer.
          A chat-pulled item carries a themeId so it renders in its SOURCE product's theme. */}
      {detail && (
        <DetailOverlay th={detail.themeId ? shellTheme(detail.themeId, appearance) : th} wide={wide} kind={detail.kind} item={detail.item} topInset={insets.top} onBack={() => setDetail(null)} onPrimary={detailPrimary} onManage={(pid) => setManageId(pid)} onOpenSite={(pid) => setSiteId(pid)} onToast={showToast} />
      )}

      {/* a game / show plays as a FULL-SCREEN overlay on top of the home — the home pager stays
          mounted underneath, so closing it returns you exactly where you launched from (no remount,
          no page reset, no leftover artifacts). */}
      {play && (
        <>
          <StatusBar barStyle="light-content" />
          <MiniPlayer kind={play.kind} th={play.themeId ? shellTheme(play.themeId, appearance) : th} item={play.item} onClose={() => setPlay(null)} />
        </>
      )}

      {/* desktop: keep the product's top nav floating ABOVE the open drawer/detail page (those
          cover the shell's own nav). box-none so only the bar itself catches clicks. */}
      {wide && ((drawer && tab === 'home') || detail) && (
        <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { paddingTop: insets.top }]}>
          <DesktopNav th={th} tab={tab} setTab={setTab} onWallet={() => setSheet('wallet')} onProfile={openProfile} onRewards={() => setSheet('rewards')} onPickApp={pickApp} onSettings={() => setSheet('settings')} onExit={onExit} lang={lang} />
        </View>
      )}

      {toast && <ToastPop key={toastSeq} msg={toast} th={th} top={insets.top + 64} />}

      <SheetWindow
        visible={sheet === 'profile'}
        wide={wide}
        tall
        th={th}
        onClose={closeSheetAdopting}
        pager={{ apps: SWIPE_HOMES, current: homeId, theme: (app) => shellTheme(app as HomeId, appearance), onCommit: (app) => { sheetAppRef.current = app as HomeId; } }}
      >
        {(close, onScroll, pageTh) => (
          <ProfilePage
            th={pageTh ?? th}
            close={close}
            onScroll={onScroll}
            lang={lang}
            initialTab={profileTab}
            onNavigate={onNotifNav}
            onOpenNetwork={() => setSheet('network')}
            onExit={onExit}
            onCreate={() => { setTab('create'); close(); }}
            onSettings={() => setSheet('settings')}
            onOne01={(pageTh ?? th).homeId !== 'one01' ? () => { haptic.select(); setHomeId('one01'); setTab('home'); close(); } : undefined}
            wide={wide}
            onSwitchApp={(dir) => { const i = Math.max(0, SWIPE_HOMES.indexOf(homeId)); const n = (i + dir + SWIPE_HOMES.length) % SWIPE_HOMES.length; haptic.select(); setHomeId(SWIPE_HOMES[n]); setTab('home'); }}
          />
        )}
      </SheetWindow>
      <SheetWindow
        visible={sheet === 'wallet'}
        wide={wide}
        tall
        th={th}
        onClose={() => { setDepositPreset(null); closeSheetAdopting(); }}
        pager={{ apps: SWIPE_HOMES, current: homeId, theme: (app) => shellTheme(app as HomeId, appearance), onCommit: (app) => { sheetAppRef.current = app as HomeId; } }}
      >
        {(close, onScroll, pageTh) => <WalletPage th={pageTh ?? th} close={close} onScroll={onScroll} lang={lang} onRewards={() => setSheet('rewards')} appId={(pageTh ?? th).homeId} initialDeposit={depositPreset} onDepositConsumed={() => setDepositPreset(null)} wide={wide} onSwitchApp={(dir) => { const i = Math.max(0, SWIPE_HOMES.indexOf(homeId)); const n = (i + dir + SWIPE_HOMES.length) % SWIPE_HOMES.length; haptic.select(); setHomeId(SWIPE_HOMES[n]); setTab('home'); }} />}
      </SheetWindow>
      <SheetWindow visible={sheet === 'network'} wide={wide} th={th} onClose={() => setSheet(null)}>
        {(close, onScroll) => <NetworkPage th={th} close={close} onScroll={onScroll} lang={lang} />}
      </SheetWindow>
      <SheetWindow visible={sheet === 'rewards'} wide={wide} tall th={th} onClose={() => setSheet(null)}>
        {(close, onScroll) => <RewardsPage th={th} close={close} onScroll={onScroll} lang={lang} />}
      </SheetWindow>
      <SheetWindow visible={sheet === 'settings'} wide={wide} th={th} onClose={() => setSheet(null)}>
        {(close, onScroll) => <SettingsPage th={th} close={close} onScroll={onScroll} lang={lang} />}
      </SheetWindow>
      {/* the ONE gateway — tap the living figure to ask ONE for anything; it pulls from any product */}
      <SheetWindow visible={oneChatOpen} wide={wide} tall th={th} onClose={() => setOneChatOpen(false)}>
        {(close, onScroll) => <OneChat th={th} close={close} onScroll={onScroll} onPull={openPull} />}
      </SheetWindow>
      <SheetWindow visible={!!bannerSlide} wide={wide} th={th} onClose={() => setBannerSlide(null)}>
        {(close, onScroll) => (bannerSlide ? <BannerPage th={th} slide={bannerSlide} close={close} onScroll={onScroll} onCta={() => { setBannerSlide(null); setTab('market'); }} /> : null)}
      </SheetWindow>
      <SheetWindow visible={searchOpen} wide={wide} th={th} onClose={() => setSearchOpen(false)}>
        {(close) => <SearchSheet th={th} homeId={homeId} lang={lang} close={close} onResult={onSearchResult} />}
      </SheetWindow>
      <SheetWindow visible={!!ventureId} wide={wide} th={th} onClose={() => setVentureId(null)}>
        {(close, onScroll) => <VentureSheet ventureId={ventureId} th={th} lang={lang} close={close} onScroll={onScroll} onToast={showToast} onOpenMarket={() => { close(); setTab('market'); }} />}
      </SheetWindow>
      <SheetWindow visible={!!manageId} wide={wide} tall th={th} onClose={() => setManageId(null)}>
        {(close, onScroll) => (manageId ? <ManageSheet productId={manageId} th={th} lang={lang} close={close} onScroll={onScroll} onToast={showToast} onOpenSite={(pid) => { setManageId(null); setSiteId(pid); }} /> : null)}
      </SheetWindow>
      <SheetWindow visible={!!person} wide={wide} th={th} onClose={() => setPerson(null)}>
        {(close, onScroll) => (person ? <PersonSheet chip={person.chip} role={person.role} homeId={homeId} th={th} lang={lang} close={close} onScroll={onScroll} onToast={showToast} /> : null)}
      </SheetWindow>
      <AppSwitcher visible={sheet === 'switch'} wide={wide} th={th} current={homeId} onClose={() => setSheet(null)} onPick={pickApp} />
      <ExternalModal app={externalApp} onClose={() => setExternalApp(null)} />
      {cmdMode && <CommandOverlay th={th} mode={cmdMode} onClose={() => setCmdMode(null)} onRun={runCommand} />}

      {/* the product's "Website" add-on — a full landing page preview, above everything */}
      {siteId && <ProductWebsite productId={siteId} onClose={() => setSiteId(null)} />}
    </View>
  );
}

/* ─────────────────────────────── toast (top-centre pop) ─────────────────────────────── */

/** A notification toast that pops in at the top centre — scales + fades + drops a touch.
 *  Re-keyed per message by the caller so the entrance replays on every toast. */
function ToastPop({ msg, th, top }: { msg: string; th: ShellTheme; top: number }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    a.setValue(0);
    Animated.spring(a, { toValue: 1, useNativeDriver: true, bounciness: 10, speed: 14 }).start();
  }, [a]);
  return (
    <Animated.View pointerEvents="none" style={[styles.toastWrap, { top, opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [-14, 0] }) }, { scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] }) }] }]}>
      <View style={[styles.toast, { backgroundColor: th.text }]}>
        <Text style={[styles.toastTxt, { color: th.bg }]} numberOfLines={2}>{msg}</Text>
      </View>
    </Animated.View>
  );
}

/* ─────────────────────────────── person profile sheet ─────────────────────────────── */

/** Tapping a maker / player / provider opens their profile — avatar, role, follow, message. */
function PersonSheet({ chip, role, homeId, th, lang, close, onScroll, onToast }: { chip: PersonChip; role: string; homeId: HomeId; th: ShellTheme; lang: Lang; close: () => void; onScroll?: (e: import('react-native').NativeSyntheticEvent<import('react-native').NativeScrollEvent>) => void; onToast: (m: string) => void }) {
  const insets = useSafeAreaInsets();
  const following = useOne01PlatformStore((s) => s.follows[chip.id] ?? false);
  const setFollow = useOne01PlatformStore((s) => s.setFollow);
  const ctaFg = th.accent === '#F9D800' ? '#000' : '#fff';
  // a couple of deterministic, believable profile numbers
  const h = hashScore(chip.id);
  const stats = [
    { v: (120 + (h % 880)).toLocaleString(), l: tr(lang, 'Followers') },
    { v: (20 + (h % 300)).toLocaleString(), l: tr(lang, 'Following') },
    { v: `4.${3 + (h % 7)}`, l: tr(lang, 'Rating') },
  ];
  return (
    <View style={styles.flex}>
      <View style={styles.ccTopRow}>
        <Text style={[styles.ccTopTitle, { color: th.text }]}>✦ {role}</Text>
        <View style={styles.flex} />
        <Pressable onPress={close} hitSlop={10} style={[styles.round, { backgroundColor: th.surface }]}><ExitIcon size={13} color={th.text} /></Pressable>
      </View>
      <ScrollView onScroll={onScroll} scrollEventThrottle={16} contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: insets.bottom + 30 }} showsVerticalScrollIndicator={false}>
        <View style={{ alignItems: 'center', gap: 10, marginTop: 6 }}>
          <View style={[styles.personAvatar, { backgroundColor: th.surface2, borderColor: th.border }]}><Text style={{ fontSize: 44 }}>{chip.emoji}</Text></View>
          <Text style={[styles.vName, { color: th.text }]}>{chip.name}</Text>
          <Text style={[styles.ccCardSub, { color: th.muted }]}>{chip.meta} · {th.name}</Text>
        </View>

        <View style={[styles.personStats, { borderColor: th.border }]}>
          {stats.map((s, i) => (
            <View key={s.l} style={[styles.personStat, i < stats.length - 1 && { borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: th.border }]}>
              <Text style={[styles.personStatV, { color: th.text }]} numberOfLines={1}>{s.v}</Text>
              <Text style={[styles.personStatL, { color: th.muted }]} numberOfLines={1}>{s.l}</Text>
            </View>
          ))}
        </View>

        <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
          <Pressable onPress={() => { haptic.success(); setFollow(chip.id, !following); onToast(following ? `Unfollowed ${chip.name}` : `Following ${chip.name}`); }} style={({ pressed }) => [styles.personBtn, { backgroundColor: following ? th.surface : th.accent, borderColor: following ? th.border : th.accent, borderWidth: StyleSheet.hairlineWidth }, pressed && { opacity: 0.85 }]}>
            <Text style={[styles.personBtnTxt, { color: following ? th.text : ctaFg }]}>{following ? tr(lang, 'Following') : tr(lang, 'Follow')}</Text>
          </Pressable>
          <Pressable onPress={() => { haptic.tap(); onToast(`${tr(lang, 'Message')} · ${chip.name}`); }} style={({ pressed }) => [styles.personBtn, { backgroundColor: th.surface, borderColor: th.border, borderWidth: StyleSheet.hairlineWidth }, pressed && { opacity: 0.85 }]}>
            <Text style={[styles.personBtnTxt, { color: th.text }]}>{tr(lang, 'Message')}</Text>
          </Pressable>
        </View>

        <Text style={[styles.ccCardSub, { color: th.muted, marginTop: 20, lineHeight: 19 }]}>
          {chip.name} {tr(lang, 'is active on')} {th.name}. {chip.meta}.
        </Text>
      </ScrollView>
    </View>
  );
}

/* ─────────────────────────────── screen curve (VR concavity) ─────────────────────────────── */

/** A soft left/right edge vignette so the flat page reads like the centre of a
 *  gently concave, curved screen — the edges fall away from the viewer. Desktop only. */
function ScreenCurve({ th }: { th: ShellTheme }) {
  const edge = th.mode === 'dark' ? 'rgba(0,0,0,0.20)' : 'rgba(10,12,20,0.06)';
  const clear = 'rgba(0,0,0,0)';
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <LinearGradient colors={[edge, clear]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={[styles.curveEdge, { left: 0 }]} />
      <LinearGradient colors={[clear, edge]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={[styles.curveEdge, { right: 0 }]} />
    </View>
  );
}

/* ─────────────────────────────── top glow ─────────────────────────────── */

function TopGlow({ th, w, h }: { th: ShellTheme; w: number; h: number }) {
  const gid = `tg_${th.homeId}`;
  const dark = th.mode === 'dark';
  return (
    <View pointerEvents="none" style={[styles.topGlow, { height: h }]}>
      <Svg width={w} height={h}>
        <Defs>
          <RadialGradient id={gid} cx={w / 2} cy={0} rx={w * 1.2} ry={h} fx={w / 2} fy={0} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={th.glow} stopOpacity={dark ? 0.42 : 0.15} />
            <Stop offset="0.4" stopColor={th.glow} stopOpacity={dark ? 0.16 : 0.06} />
            <Stop offset="0.72" stopColor={th.glow} stopOpacity={dark ? 0.04 : 0.015} />
            <Stop offset="1" stopColor={th.glow} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width={w} height={h} fill={`url(#${gid})`} />
      </Svg>
    </View>
  );
}

/* ─────────────────────────────── mobile bars ─────────────────────────────── */

function WalletChip({ th, onPress }: { th: ShellTheme; onPress: () => void }) {
  const balance = useOne01PlatformStore((s) => s.balance);
  const appBalances = useOne01PlatformStore((s) => s.appBalances);
  // show THIS product's wallet balance (ONE01 = the main balance, others = per-app)
  const amount = th.homeId === 'one01' ? balance : (appBalances?.[th.homeId] ?? APP_SEED_BALANCES[th.homeId] ?? 0);
  return (
    <Pressable onPress={onPress} style={styles.walletBtn} hitSlop={8}>
      <WalletIcon size={24} color={th.text} />
      <Text style={[styles.walletAmt, { color: th.text }]}>${amount.toLocaleString()}</Text>
    </Pressable>
  );
}

/** Rewards button — appears in the top bar ONLY while a daily reward or quest is
 *  waiting to be claimed; it disappears once everything is claimed. The always-on
 *  entry to Rewards lives in the wallet. */
function RewardsChip({ th, onPress }: { th: ShellTheme; onPress: () => void }) {
  const avail = useOne01PlatformStore(rewardsAvailable);
  if (!avail) return null;
  return (
    <Pressable onPress={onPress} style={styles.rewardsBtn} hitSlop={8}>
      <GiftIcon size={23} color={th.text} />
      <View style={[styles.rewardsDot, { borderColor: th.bg }]} />
    </Pressable>
  );
}

/** Profile button — its avatar carries the unread-notifications dot. */
function ProfileBtn({ th, onPress }: { th: ShellTheme; onPress: () => void }) {
  const transactions = useOne01PlatformStore((s) => s.transactions);
  const seenAt = useOne01PlatformStore((s) => s.notifsSeenAt);
  const unread = useMemo(() => buildNotifs(transactions).filter((n) => n.ts > seenAt).length, [transactions, seenAt]);
  const avatarUri = useOne01PlatformStore((s) => s.avatarUri);
  const onAccent = th.accent === '#F9D800' ? '#000' : '#fff';
  const { level, progress } = levelFor(transactions.length);
  return (
    <Pressable onPress={onPress} style={styles.profileBtn} hitSlop={8}>
      <View style={styles.avatarWrap}>
        {/* a real level-up gauge: the ring fills toward the next level */}
        <View style={styles.avatarRing}>
          <View style={StyleSheet.absoluteFill} pointerEvents="none"><LevelRing size={48} progress={progress} track={th.mode === 'dark' ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.12)'} accent={th.accent} /></View>
          <View style={[styles.avatar, { backgroundColor: th.surface2 }]}>
            {avatarUri ? <Image source={{ uri: avatarUri }} style={styles.avatarImg} /> : <UserIcon size={20} color={th.muted} />}
            {unread > 0 && (
              <View style={[styles.profileBadge, { borderColor: th.bg }]}>
                <Text style={styles.profileBadgeTxt}>{unread > 9 ? '9+' : unread}</Text>
              </View>
            )}
          </View>
        </View>
        {/* level reads as a badge pinned under the avatar, not a chip beside it */}
        <View style={[styles.lvlPill, { backgroundColor: th.accent, borderColor: th.bg }]}>
          <Text style={[styles.lvlTxt, { color: onAccent }]}>LVL {level}</Text>
        </View>
      </View>
    </Pressable>
  );
}

function MobileTopBar({ th, onWallet, onProfile, onRewards, topInset }: { th: ShellTheme; onWallet: () => void; onProfile: () => void; onRewards: () => void; topInset: number }) {
  return (
    // the absolute bar must clear the status bar itself (root padding doesn't offset absolute children)
    <LinearGradient colors={[th.bg, th.bg, `${th.bg}00`]} locations={[0, 0.5, 1]} style={[styles.topBar, { paddingTop: topInset }]} pointerEvents="box-none">
      <View style={styles.topRow}>
        <WalletChip th={th} onPress={onWallet} />
        <View style={styles.topRight}>
          <RewardsChip th={th} onPress={onRewards} />
          <ProfileBtn th={th} onPress={onProfile} />
        </View>
      </View>
    </LinearGradient>
  );
}

function MobileBottomBar({ th, tab, setTab, bottomInset }: { th: ShellTheme; tab: Tab; setTab: (t: Tab) => void; bottomInset: number }) {
  // Part of the app card (moves with it). The center is an empty spacer — the ONE
  // persistent logo floats above every card (see FloatingLogo).
  return (
    <LinearGradient colors={[`${th.bg}00`, th.bg]} style={[styles.bottomBar, { paddingBottom: Math.max(bottomInset, 10) }]}>
      <Pressable style={styles.navBtn} onPress={() => { haptic.select(); setTab('market'); }}>
        <ShopIcon size={26} color={tab === 'market' ? th.text : th.muted} />
      </Pressable>
      {/* holds the centre space for the floating logo so shop/create stay at the edges */}
      <View style={styles.navSpacer} />
      <Pressable style={styles.navBtn} onPress={() => { haptic.select(); setTab('create'); }}>
        <CreateIcon size={26} color={tab === 'create' ? th.text : th.muted} />
      </Pressable>
    </LinearGradient>
  );
}

/** The single persistent logo — floats above the app pager as the anchor + a swipe
 *  handle. Tap opens the switcher (or returns home when on market/create); a sideways
 *  flick on it pages to the adjacent app (same native glide as swiping the screen). */
function FloatingLogo({ th, isHome, onHome, onSwitch, onFlick, onVoice, onScrollUp, scale, bottomInset }: { th: ShellTheme; isHome: boolean; onHome: () => void; onSwitch: () => void; onFlick: (dir: 1 | -1) => void; onVoice: () => void; onScrollUp: () => void; scale: Animated.AnimatedInterpolation<number>; bottomInset: number }) {
  const flickRef = useRef(onFlick); flickRef.current = onFlick;
  const upRef = useRef(onScrollUp); upRef.current = onScrollUp;
  const pan = useRef(
    PanResponder.create({
      // claim a sideways drag (switch apps) OR an upward flick (type a command)
      onMoveShouldSetPanResponder: (_, g) =>
        (Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.2) || (g.dy < -12 && Math.abs(g.dy) > Math.abs(g.dx) * 1.2),
      onPanResponderRelease: (_, g) => {
        if (g.dy < -38 && Math.abs(g.dy) > Math.abs(g.dx)) { upRef.current(); return; }
        if (Math.abs(g.dx) > 40 || Math.abs(g.vx) > 0.3) flickRef.current(g.dx < 0 ? 1 : -1);
      },
    }),
  ).current;
  return (
    <View pointerEvents="box-none" style={[styles.floatLogoBar, { paddingBottom: Math.max(bottomInset, 10) }]}>
      <View {...pan.panHandlers} style={styles.navCenterWrap}>
        <Pressable
          onPress={() => { haptic.select(); if (isHome) onSwitch(); else onHome(); }}
          onLongPress={() => { haptic.press(); onVoice(); }}
          delayLongPress={300}
        >
          {/* pinches small mid-swipe, grows back as the new app's mark (hides the swap delay) */}
          <Animated.View style={[styles.navCenter, { opacity: isHome ? 1 : 0.5, transform: [{ scale }] }]}>
            <Mark mark={th.mark} size={60} accent={th.homeId === 'one01' ? th.text : th.accent} eye={th.bg} />
          </Animated.View>
        </Pressable>
      </View>
    </View>
  );
}

/** A short in-voice nudge ONE surfaces on its own — drawn from live data across products. */
const XIT_ITEMS = HOME.xit?.items ?? [];
function nextOrbNudge(): string {
  const picks: string[] = [];
  if (XIT_ITEMS.length) {
    let b = XIT_ITEMS[0]; let ba = Math.abs(dayChangePct(b.id));
    for (const t of XIT_ITEMS) { const a = Math.abs(dayChangePct(t.id)); if (a > ba) { b = t; ba = a; } }
    const c = dayChangePct(b.id);
    picks.push(`${b.title} just moved ${c >= 0 ? '+' : ''}${c.toFixed(1)}% on Xit`);
  }
  picks.push('Your Winzi rank is climbing — want a match?');
  picks.push('New sessions are live on Sodex right now');
  picks.push('Tap me — I can pull anything from any product');
  return picks[Math.floor(Math.random() * picks.length)];
}

/** FloatingOrb — ONE's living presence as a draggable chat-bubble that floats ABOVE the
 *  UI (never pushes layout). Drag it anywhere; on release it springs to the nearest side
 *  edge (chat-head style) and clamps within the screen. Wears the current shell's colour,
 *  and now and then speaks a proactive nudge beside it. */
function FloatingOrb({ th, color, width, height, topInset, bottomInset, wide, onTap }: { th: ShellTheme; color: string; width: number; height: number; topInset: number; bottomInset: number; wide: boolean; onTap?: () => void }) {
  const SIZE = 70;
  const M = wide ? 24 : 14;
  // a sensible, comfortable default per device: desktop = bottom-right corner (support-widget
  // spot); mobile = right edge, lower third (thumb-reachable, clear of the bottom nav/logo)
  const startX = width - SIZE - M;
  const startY = wide ? height - SIZE - bottomInset - 28 : Math.min(Math.round(height * 0.6), height - SIZE - bottomInset - 150);
  const pan = useRef(new Animated.ValueXY({ x: startX, y: startY })).current;
  const posRef = useRef({ x: startX, y: startY });
  const onTapRef = useRef(onTap); onTapRef.current = onTap;
  const [side, setSide] = useState<'left' | 'right'>(startX + SIZE / 2 < width / 2 ? 'left' : 'right');
  const [nudge, setNudge] = useState<string | null>(null);
  useEffect(() => {
    const id = pan.addListener((v) => { posRef.current = v; });
    return () => pan.removeListener(id);
  }, [pan]);
  // proactive presence: ONE occasionally speaks a nudge, then it fades
  useEffect(() => {
    let live = true; let hideT: ReturnType<typeof setTimeout>;
    const show = () => { if (!live) return; setNudge(nextOrbNudge()); hideT = setTimeout(() => setNudge(null), 6000); };
    const first = setTimeout(show, 7000);
    const loop = setInterval(show, 27000);
    return () => { live = false; clearTimeout(first); clearTimeout(hideT); clearInterval(loop); };
  }, []);
  const responder = useRef(
    PanResponder.create({
      // claim on press (so web can't start a text-selection) and hold the gesture
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        haptic.select();
        pan.setOffset({ x: posRef.current.x, y: posRef.current.y });
        pan.setValue({ x: 0, y: 0 });
      },
      onPanResponderMove: Animated.event([null, { dx: pan.x, dy: pan.y }], { useNativeDriver: false }),
      onPanResponderRelease: (_, g) => {
        pan.flattenOffset();
        // a tap (barely moved) opens the ONE chat; a drag snaps to the nearest edge
        if (Math.abs(g.dx) < 6 && Math.abs(g.dy) < 6) { haptic.press(); setNudge(null); onTapRef.current?.(); }
        const curX = posRef.current.x;
        const curY = posRef.current.y;
        const onRight = curX + SIZE / 2 >= width / 2;
        setSide(onRight ? 'right' : 'left');
        const snapX = onRight ? width - SIZE - M : M;
        const clampedY = Math.max(topInset + 8, Math.min(height - SIZE - bottomInset - 8, curY));
        Animated.spring(pan, { toValue: { x: snapX, y: clampedY }, useNativeDriver: false, friction: 7, tension: 70 }).start();
      },
    }),
  ).current;

  return (
    <Animated.View style={[styles.floatOrb, { width: SIZE, height: SIZE, transform: pan.getTranslateTransform() }, Platform.OS === 'web' ? ({ userSelect: 'none' } as object) : null]}>
      {nudge ? (
        <View pointerEvents="none" style={[styles.orbNudge, { backgroundColor: th.surface, borderColor: th.border }, side === 'right' ? { right: SIZE + 8 } : { left: SIZE + 8 }]}>
          <Text style={[styles.orbNudgeTxt, { color: th.text }]} numberOfLines={2}>{nudge}</Text>
        </View>
      ) : null}
      <View {...responder.panHandlers} style={[{ width: SIZE, height: SIZE }, Platform.OS === 'web' ? ({ cursor: 'grab' } as object) : null]}>
        <LivingOrb size={SIZE} color={color} />
      </View>
    </Animated.View>
  );
}

/** Stable callback bag handed to every keep-alive home pane. Because the object
 *  identity never changes (useMemo [] + a ref for the live closures), React.memo
 *  on HomePane holds across swipes — panes never re-render, so sliding is free. */
type HomeHandlers = {
  onOpen: (kind: DetailKind, item: HomeItem, themeId?: HomeId) => void;
  onOpenDrawer: (kind: DrawerKind) => void;
  onOpenBanner: (slide: ShellHero) => void;
  onOpenSearch: () => void;
  onOpenVenture: (id: string) => void;
  onWallet: () => void;
  onProfile: () => void;
  onRewards: () => void;
  onBuy: (price: string, title: string, kind: 'market' | 'create') => boolean;
  onOpenMarket: (p: SurfacePillar) => void;
  onBuild: (p: SurfacePillar, surface: string) => void;
  onToast: (msg: string) => void;
  registerScroll: (hid: string, ref: React.ComponentRef<typeof ScrollView> | null) => void;
  onVScroll: (y: number) => void;
  onOpenWorld?: () => void;
};

// memoised shells: a TAB change re-renders HomePane but these heavy trees get identical
// props (memoised theme + stable callbacks) → React skips reconciling them. This is what
// makes Shop/Creator→Home instant on native (web was already cheap via the `display` toggle).
const HomeContentMemo = React.memo(HomeContent);
const SurfaceViewMemo = React.memo(SurfaceView);
const CreatorChatMemo = React.memo(CreatorChat);
// the glow (an SVG radial gradient) and the top bar don't depend on `tab`; memoise them so a
// tab change doesn't redraw them on every pane (their props are stable now that `t` is memoised).
const TopGlowMemo = React.memo(TopGlow);
const MobileTopBarMemo = React.memo(MobileTopBar);

/** One shell app's full phone screen for the CURRENT tab (glow + home/market/create +
 *  bars). Lives as one page of the native app pager, kept mounted for the session. So a
 *  sideways swipe moves between apps ON WHATEVER TAB you're on. Memoized on its props
 *  (stable except hid/tab) → committing a new current app never re-renders the panes. */
const HomePane = React.memo(function HomePane({ hid, paneKey, tab, marketOn, createOn, appearance, width, height, topInset, bottomInset, topPad, bottomPad, lang, setTab, h }: {
  hid: HomeId;
  paneKey: string;
  tab: Tab;
  marketOn: boolean;
  createOn: boolean;
  appearance: 'light' | 'dark';
  width: number;
  height: number;
  topInset: number;
  bottomInset: number;
  topPad: number;
  bottomPad: number;
  lang: Lang;
  setTab: (t: Tab) => void;
  h: HomeHandlers;
}) {
  // memoise the theme + the inline callbacks so a TAB change (which re-renders this pane)
  // hands the heavy home/market/create views the SAME props → they skip re-render and only
  // the display toggle + bars run. On native that reconcile was the slow Shop/Creator→Home.
  const t = useMemo(() => shellTheme(hid, appearance), [hid, appearance]);
  const registerScroll = useCallback((r: React.ComponentRef<typeof ScrollView> | null) => h.registerScroll(paneKey, r), [h, paneKey]);
  const goCreate = useCallback(() => setTab('create'), [setTab]);
  return (
    <>
      <TopGlowMemo th={t} w={width} h={Math.round(height * 0.62)} />
      <View style={styles.flex}>
        <View style={[StyleSheet.absoluteFill, tab !== 'home' && styles.hiddenPane]}>
          <HomeContentMemo th={t} wide={false} topPad={topPad} bottomPad={bottomPad} onOpen={h.onOpen} onOpenDrawer={h.onOpenDrawer} onOpenBanner={h.onOpenBanner} onOpenSearch={h.onOpenSearch} onOpenVenture={h.onOpenVenture} onOpenWorld={h.onOpenWorld} lang={lang} vScrollRef={registerScroll} onVScroll={h.onVScroll} />
        </View>
        {marketOn && (
          <View style={[StyleSheet.absoluteFill, tab !== 'market' && styles.hiddenPane]}>
            <SurfaceViewMemo th={t} wide={false} kind="market" topPad={topPad} bottomPad={bottomPad} onBuy={h.onBuy} onOpenMarket={h.onOpenMarket} onBuild={h.onBuild} onToast={h.onToast} lang={lang} onGoCreate={goCreate} onOpenVenture={h.onOpenVenture} />
          </View>
        )}
        {createOn && (
          <View style={[StyleSheet.absoluteFill, tab !== 'create' && styles.hiddenPane]}>
            <CreatorChatMemo th={t} wide={false} topPad={topPad} bottomPad={bottomPad} onToast={h.onToast} onOpenWallet={h.onWallet} onOpenVenture={h.onOpenVenture} lang={lang} />
          </View>
        )}
      </View>
      <MobileBottomBar th={t} tab={tab} setTab={setTab} bottomInset={bottomInset} />
      <MobileTopBarMemo th={t} onWallet={h.onWallet} onProfile={h.onProfile} onRewards={h.onRewards} topInset={topInset} />
    </>
  );
});

/* ─────────────────────────────── desktop nav ─────────────────────────────── */

function DesktopNav({ th, tab, setTab, onWallet, onProfile, onRewards, onPickApp, onSettings, onExit, lang }: { th: ShellTheme; tab: Tab; setTab: (t: Tab) => void; onWallet: () => void; onProfile: () => void; onRewards: () => void; onPickApp: (id: string) => void; onSettings: () => void; onExit: () => void; lang: Lang }) {
  const [menu, setMenu] = useState<null | 'apps' | 'wallet' | 'profile'>(null);
  const links: { k: Tab; label: string }[] = [
    { k: 'home', label: tr(lang, 'Home') },
    { k: 'market', label: tr(lang, 'Market') },
    { k: 'create', label: tr(lang, 'Creator') },
  ];
  const close = () => setMenu(null);
  return (
    <LinearGradient colors={[th.bg, `${th.bg}00`]} style={styles.desktopNav} pointerEvents="box-none">
      <View style={styles.desktopRow}>
        {/* logo → apps menu on hover */}
        <View onPointerEnter={() => setMenu('apps')} onPointerLeave={close} style={styles.navHover}>
          <Pressable onPress={() => setMenu((m) => (m === 'apps' ? null : 'apps'))} style={styles.desktopLogo}>
            {th.homeId === 'one01' ? (
              <One01Wordmark height={38} color={th.text} />
            ) : (
              <View style={styles.row}>
                <Mark mark={th.mark} size={34} accent={th.accent} />
                <Text style={[styles.navWordmark, { color: th.text }]}>{th.name}</Text>
              </View>
            )}
          </Pressable>
          {menu === 'apps' && <AppsDrop th={th} current={th.homeId} onPick={(id) => { close(); onPickApp(id); }} />}
        </View>

        <View style={styles.desktopLinks}>
          {links.map((l) => (
            <Pressable key={l.k} onPress={() => setTab(l.k)}>
              <Text style={[styles.navLink, { color: l.k === tab ? th.text : th.muted }]}>{l.label}</Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.flex} />

        {/* wallet + profile grouped with a tight gap (separate chips, no pill) so the
            row's wide gap doesn't open a big space between them */}
        <View style={styles.navAccount}>
          {/* rewards → opens the rewards sheet */}
          <RewardsChip th={th} onPress={() => { close(); onRewards(); }} />

          {/* wallet → quick menu on hover, full window on click */}
          <View onPointerEnter={() => setMenu('wallet')} onPointerLeave={close} style={styles.navHover}>
            <WalletChip th={th} onPress={() => { close(); onWallet(); }} />
            {menu === 'wallet' && <WalletDrop th={th} lang={lang} onOpenFull={() => { close(); onWallet(); }} />}
          </View>

          {/* profile → account menu on hover, full window on click */}
          <View onPointerEnter={() => setMenu('profile')} onPointerLeave={close} style={styles.navHover}>
            <ProfileBtn th={th} onPress={() => { close(); onProfile(); }} />
            {menu === 'profile' && <ProfileDrop th={th} lang={lang} onSettings={() => { close(); onSettings(); }} onExit={() => { close(); onExit(); }} onOpenFull={() => { close(); onProfile(); }} />}
          </View>
        </View>
      </View>
    </LinearGradient>
  );
}

/* ─────────────────────────────── desktop hover dropdowns ─────────────────────────────── */

const APP_ROWS: { id: HomeId; label: string; mark: MarkId }[] = [
  { id: 'one01', label: 'ONE01', mark: 'one01' },
  { id: 'one', label: 'One', mark: 'one' },
  { id: 'winzi', label: 'Winzi', mark: 'winzi' },
  { id: 'mixstar', label: 'MixStar', mark: 'mixstar' },
  { id: 'xit', label: 'Xit', mark: 'xit' },
  { id: 'sodex', label: 'Sodex', mark: 'sodex' },
];

function AppsDrop({ th, current, onPick }: { th: ShellTheme; current: HomeId; onPick: (id: string) => void }) {
  return (
    <View style={[styles.navDrop, styles.navDropLeft]}>
      <View style={[styles.appsDropdown, { backgroundColor: th.surface, borderColor: th.border }]}>
        <View style={styles.appsHead}><Text style={[styles.menuSmall, { color: th.muted }]}>APPS</Text><View style={styles.flex} /><SettingsIcon size={15} color={th.muted} /></View>
        {APP_ROWS.map((a) => (
          <Pressable key={a.id} onPress={() => onPick(a.id)} style={styles.appsRow}>
            <View style={[styles.appsTile, { backgroundColor: a.mark === 'one01' ? (th.mode === 'dark' ? '#fff' : DARK_TILE) : DARK_TILE }]}>
              <Mark mark={a.mark} size={22} accent={a.mark === 'one01' ? (th.mode === 'dark' ? '#111318' : '#fff') : markAccent(a.mark)} eye={DARK_TILE} />
            </View>
            <Text style={[styles.appsRowTxt, { color: th.text }]}>{a.label}</Text>
            <View style={styles.flex} />
            {current === a.id ? <Text style={{ color: '#22c55e', fontWeight: '800' }}>✓</Text> : null}
          </Pressable>
        ))}
        <View style={[styles.menuDivider, { backgroundColor: th.border }]} />
        <Pressable style={styles.appsRow}><Text style={[styles.appsRowTxt, { color: th.muted }]}>+ Add to favorites</Text></Pressable>
      </View>
    </View>
  );
}

function WalletDrop({ th, lang, onOpenFull }: { th: ShellTheme; lang: Lang; onOpenFull: () => void }) {
  const t = (en: string) => tr(lang, en);
  const balance = useOne01PlatformStore((s) => s.balance);
  const appBalances = useOne01PlatformStore((s) => s.appBalances);
  const creations = useOne01PlatformStore((s) => s.creations);
  const credit = useOne01PlatformStore((s) => s.credit);
  const earned = creations.reduce((a, c) => a + c.collected, 0);
  const walletAccentFg = th.accent === '#F9D800' ? '#000' : '#fff';
  // headline = this product's wallet (ONE01 = main balance, others = per-app)
  const amount = th.homeId === 'one01' ? balance : (appBalances?.[th.homeId] ?? APP_SEED_BALANCES[th.homeId] ?? 0);
  return (
    <View style={[styles.navDrop, styles.navDropRight]}>
      <View style={[styles.menuPanel, { backgroundColor: th.surface, borderColor: th.border }]}>
        <View style={styles.appsHead}><Text style={[styles.menuSmall, { color: th.muted }]}>{t('Wallet')}</Text><View style={styles.flex} /><Pressable onPress={onOpenFull}><SettingsIcon size={15} color={th.muted} /></Pressable></View>
        <Text style={[styles.menuBal, { color: th.text }]}>${amount.toLocaleString()}</Text>
        <Text style={[styles.menuSmall, { color: th.muted, marginTop: 2 }]}>USD</Text>
        <View style={{ gap: 12, marginTop: 14 }}>
          <View style={styles.menuHold}>
            <View style={[styles.appsTile, { backgroundColor: DARK_TILE }]}><Mark mark="one01" size={16} accent={th.mode === 'dark' ? '#111318' : '#fff'} /></View>
            <Text style={[styles.appsRowTxt, { color: th.text }]} numberOfLines={1}>ONE01 Credits</Text><View style={styles.flex} /><Text style={[styles.appsRowTxt, { color: th.text }]}>⟡{balance.toLocaleString()}</Text>
          </View>
          {earned > 0 && (
            <View style={styles.menuHold}>
              <View style={[styles.appsTile, { backgroundColor: DARK_TILE }]}><Text style={{ fontSize: 14 }}>🧱</Text></View>
              <Text style={[styles.appsRowTxt, { color: th.text }]} numberOfLines={1}>Creator earnings</Text><View style={styles.flex} /><Text style={[styles.appsRowTxt, { color: '#22c55e' }]}>⟡{earned.toLocaleString()}</Text>
            </View>
          )}
        </View>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
          <Pressable onPress={() => { haptic.success(); credit(1000, 'Deposit · virtual rails'); }} style={[styles.menuBtn, { backgroundColor: th.accent, borderColor: th.accent }]}><DepositIcon size={15} color={walletAccentFg} /><Text style={[styles.menuBtnTxt, { color: walletAccentFg }]}>{t('Deposit')}</Text></Pressable>
          <Pressable onPress={onOpenFull} style={[styles.menuBtn, { backgroundColor: th.surface2, borderColor: th.border }]}><WithdrawIcon size={15} color={th.text} /><Text style={[styles.menuBtnTxt, { color: th.text }]}>{t('Withdraw')}</Text></Pressable>
        </View>
      </View>
    </View>
  );
}

function ProfileDrop({ th, lang, onSettings, onExit, onOpenFull }: { th: ShellTheme; lang: Lang; onSettings: () => void; onExit: () => void; onOpenFull: () => void }) {
  const t = (en: string) => tr(lang, en);
  const ctaFg = th.accent === '#F9D800' ? '#000' : '#fff';
  const displayName = useOne01PlatformStore((s) => s.displayName);
  const avatarUri = useOne01PlatformStore((s) => s.avatarUri);
  return (
    <View style={[styles.navDrop, styles.navDropRight]}>
      <View style={[styles.menuPanel, { backgroundColor: th.surface, borderColor: th.border }]}>
        <View style={styles.appsHead}><Text style={[styles.menuSmall, { color: th.muted }]}>{t('Account')}</Text><View style={styles.flex} /><Pressable onPress={onSettings}><SettingsIcon size={15} color={th.muted} /></Pressable></View>
        <Pressable onPress={onOpenFull} style={styles.menuAcct}>
          <View style={[styles.avatarSm, { backgroundColor: th.surface2, borderColor: th.accent, overflow: 'hidden' }]}>
            {avatarUri ? <Image source={{ uri: avatarUri }} style={{ width: 28, height: 28, borderRadius: 14 }} /> : <UserIcon size={16} color={th.muted} />}
          </View>
          <Text style={[styles.appsRowTxt, { color: th.text }]}>{displayName?.trim() || 'Nobody'}</Text><View style={styles.flex} /><Text style={{ color: '#22c55e', fontWeight: '800' }}>✓</Text>
        </Pressable>
        <View style={styles.menuUpgrade}>
          <View style={[styles.upPill, { backgroundColor: th.accent }]}><Text style={[styles.upPillTxt, { color: ctaFg }]}>{t('Upgrade')}</Text></View>
          <View style={[styles.upBar, { backgroundColor: th.surface2 }]}><View style={[styles.upBarFill, { backgroundColor: th.accent, width: '62%' }]} /></View>
          <Text style={[styles.menuSmall, { color: th.muted }]}>Level 13</Text>
        </View>
        <View style={[styles.menuDivider, { backgroundColor: th.border }]} />
        <Pressable onPress={onOpenFull} style={styles.menuRow}><Text style={[styles.menuRowTxt, { color: th.muted }]}>＋  {t('Create Organization')}</Text></Pressable>
        <Pressable onPress={onSettings} style={styles.menuRow}><SettingsIcon size={16} color={th.text} /><Text style={[styles.menuRowTxt, { color: th.text }]}>{t('Settings')}</Text></Pressable>
        <Pressable onPress={onOpenFull} style={styles.menuRow}><Text style={[styles.menuRowTxt, { color: th.text }]}>⚖  {t('Legal')}</Text></Pressable>
        <Pressable onPress={onOpenFull} style={styles.menuRow}><Text style={[styles.menuRowTxt, { color: th.text }]}>?  {t('Support')}</Text></Pressable>
        <Pressable onPress={onExit} style={styles.menuRow}><Text style={[styles.menuRowTxt, { color: th.muted }]}>⤷  {t('Log out')}</Text></Pressable>
        <View style={[styles.menuDivider, { backgroundColor: th.border }]} />
        <View style={styles.menuFoot}><Text style={[styles.menuSmall, { color: th.muted }]}>V1.3</Text><View style={styles.flex} /><Text style={{ color: th.muted }}>☀  EN</Text></View>
      </View>
    </View>
  );
}

/* ─────────────────────────────── home content ─────────────────────────────── */

/** A horizontal shelf with a fade mask on its right edge, where cards run off the
 *  side of the screen (same idea as the bottom-bar gradient, turned sideways). */
function Shelf({ th, gap = 12, children }: { th: ShellTheme; gap?: number; children: React.ReactNode }) {
  const ref = useRef<React.ComponentRef<typeof ScrollView>>(null);
  // web: mask the content itself to transparent at the right edge (reveals whatever is
  // behind — glow included), instead of painting a solid-colour fade over it
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    try {
      const node = (ref.current as unknown as { getScrollableNode?: () => { style?: Record<string, string> } } | null)?.getScrollableNode?.();
      if (node?.style) {
        const m = 'linear-gradient(to right, #000 calc(100% - 56px), transparent 100%)';
        node.style.maskImage = m;
        (node.style as Record<string, string>).WebkitMaskImage = m;
      }
    } catch { /* non-web or no DOM node */ }
  }, []);
  return (
    <View style={styles.shelf}>
      <ScrollView ref={ref} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap, paddingRight: 8 }} style={styles.shelfScroll}>
        {children}
      </ScrollView>
      {Platform.OS !== 'web' && (
        <LinearGradient pointerEvents="none" colors={[`${th.bg}00`, th.bg]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={styles.shelfFade} />
      )}
    </View>
  );
}

function HomeContent({ th, wide, topPad, bottomPad, onOpen, onOpenDrawer, onOpenBanner, onOpenSearch, onOpenVenture, onOpenWorld, lang, vScrollRef, onVScroll }: { th: ShellTheme; wide: boolean; topPad: number; bottomPad: number; onOpen: (kind: DetailKind, item: HomeItem, themeId?: HomeId) => void; onOpenDrawer: (k: DrawerKind) => void; onOpenBanner: (s: ShellHero) => void; onOpenSearch: () => void; onOpenVenture?: (id: string) => void; onOpenWorld?: () => void; lang: Lang; vScrollRef?: (r: React.ComponentRef<typeof ScrollView> | null) => void; onVScroll?: (y: number) => void }) {
  const home = HOME[th.homeId];
  const extras = HOME_EXTRAS[th.homeId];
  // a product's News Banner add-on (managed in ONE01) overrides the default slides, live
  const bannerOverrides = useOne01PlatformStore((s) => s.bannerSlides);
  const slides = bannerOverrides[th.homeId] ?? FEATURED_SLIDES[th.homeId] ?? FEATURED_SLIDES.one01;
  const { width } = useWindowDimensions();
  const colW = wide ? Math.min(width - 88, 980) : Math.min(width, 600) - 36;
  const [cat, setCat] = useState('all');
  // the home no longer remounts on an app swipe (no key) — reset the filter on switch
  useEffect(() => { setCat('all'); }, [th.homeId]);
  const catPills = <PillRow
    th={th}
    style={styles.catRow}
    items={home.categories.map((c) => ({ id: c.id, label: tr(lang, c.label), emoji: c.emoji }))}
    value={cat}
    onChange={setCat}
    leading={<Pressable onPress={onOpenSearch} style={[styles.catIcon, { backgroundColor: th.surface }]}><SearchIcon size={16} color={th.muted} /></Pressable>}
    trailing={wide ? <View style={[styles.catIcon, { backgroundColor: th.surface }]}><FilterIcon size={16} color={th.muted} /></View> : undefined}
  />;
  const ventures = useOne01PlatformStore((s) => s.ventures);
  const baseItems = cat === 'all' ? home.items : home.items.filter((it) => it.cat === cat);
  // only graduated ventures ("unicorns" — reached the final stage) join the home Projects;
  // fresh ones live in the Store until they get there
  const ventureItems: HomeItem[] = th.homeId === 'one01'
    ? ventures
        .filter((v) => { const l = VENTURE_LADDER[v.kind] ?? ['Live']; return v.status === l[l.length - 1]; })
        .map((v) => ({ id: v.id, title: v.name, subtitle: `🦄 ${v.sector} ${v.kind}`, emoji: v.emoji, cta: 'Open', status: v.status, ventureId: v.id }))
    : [];
  const items = [...ventureItems, ...baseItems];
  const cardKind: DetailKind = th.homeId === 'winzi' ? 'game' : th.homeId === 'mixstar' ? 'show' : th.homeId === 'one' ? 'process' : th.homeId === 'sodex' ? 'knowledge' : 'project';

  // auto-rotating featured banner. The page pitch MUST equal the scroll frame width — on
  // web `pagingEnabled` snaps at the container width, so a +gap pitch left scrollTo between
  // snap points and the card never moved (only the dots did). Gap lives INSIDE each slide.
  const bannerRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const bannerIdx = useRef(0);
  const [bannerI, setBannerI] = useState(0);
  const step = colW;
  // slide the banner to an index. On web, assign scrollLeft directly to the snap-point offset
  // (the one method verified to actually move the card under `pagingEnabled`'s mandatory
  // scroll-snap — scrollTo() could land between snap points and snap back); `scroll-behavior:
  // smooth` on the node animates that assignment. scrollTo on native.
  const slideBannerTo = useCallback((i: number) => {
    if (Platform.OS === 'web') {
      try {
        const node = (bannerRef.current as unknown as { getScrollableNode?: () => (HTMLElement | null) } | null)?.getScrollableNode?.();
        if (node) {
          (node.style as { scrollBehavior?: string }).scrollBehavior = 'smooth';
          node.scrollLeft = i * step;
          return;
        }
      } catch { /* fall through */ }
    }
    bannerRef.current?.scrollTo({ x: i * step, animated: true });
  }, [step]);
  useEffect(() => {
    if (slides.length < 2) return;
    const t = setInterval(() => {
      bannerIdx.current = (bannerIdx.current + 1) % slides.length;
      setBannerI(bannerIdx.current);
      slideBannerTo(bannerIdx.current);
    }, 4500);
    return () => clearInterval(t);
  }, [slides.length, slideBannerTo]);

  return (
    <ScrollView ref={vScrollRef} onScroll={onVScroll ? (e) => onVScroll(e.nativeEvent.contentOffset.y) : undefined} scrollEventThrottle={16} contentContainerStyle={{ paddingTop: topPad, paddingBottom: bottomPad, alignItems: 'center' }} showsVerticalScrollIndicator={false}>
      <View style={{ width: colW }}>
        {/* ONE World entry — the personal layer ABOVE every platform: your ONE, your live
            actions + recommendations everywhere, before you enter any product. ONE01 home only. */}
        {th.homeId === 'one01' && onOpenWorld && (
          <Pressable onPress={() => { haptic.press(); onOpenWorld(); }} style={styles.worldCard}>
            <LinearGradient colors={['#12241F', '#0E1A17']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.worldCardBg}>
              <View style={styles.worldOrbWrap}><LivingOrb size={46} color="#2ED8A7" /></View>
              <View style={styles.flex}>
                <Text style={styles.worldCardTitle} numberOfLines={1}>Your ONE</Text>
                <Text style={styles.worldCardSub} numberOfLines={1}>Everything you've got going — in one place</Text>
              </View>
              <Text style={styles.worldCardArrow}>›</Text>
            </LinearGradient>
          </Pressable>
        )}
        {/* featured / news banner — tap to open, auto-rotates, clipped on desktop so the next slide can't peek */}
        <ScrollView
          ref={bannerRef}
          horizontal
          pagingEnabled
          decelerationRate="fast"
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={16}
          onMomentumScrollEnd={(e) => { const i = Math.round(e.nativeEvent.contentOffset.x / step); bannerIdx.current = i; setBannerI(i); }}
          style={{ width: colW, borderRadius: 22 }}
        >
          {slides.map((s, i) => {
            // a solid brand-tinted "news" card that eases off toward the art corner
            // (top-right) so the cut-out still reads, without going fully see-through
            const colors: [string, string, string] = th.mode === 'dark'
              ? [th.glow, `${th.glow}CC`, `${th.glow}3A`]
              : ['#DDE3EC', '#DDE3ECCC', '#DDE3EC4D'];
            return (
              <Pressable key={i} onPress={() => onOpenBanner(s)} style={{ width: colW, alignItems: 'center' }}>
                <LinearGradient colors={colors} locations={[0, 0.52, 1]} start={{ x: 0, y: 1 }} end={{ x: 1, y: 0 }} style={[styles.banner, { width: colW - 12, marginRight: 0 }]}>
                  {s.art ? <Text style={styles.bannerArt} allowFontScaling={false}>{s.art}</Text> : null}
                  <View style={styles.bannerBadge}><Text style={styles.bannerBadgeTxt}>{s.badge}</Text></View>
                  <View style={styles.bannerFooter}>
                    <View style={styles.flex}>
                      <Text style={[styles.bannerTitle, { color: th.text }]} numberOfLines={2}>{s.title}</Text>
                      <Text style={[styles.bannerSub, { color: th.mode === 'dark' ? 'rgba(255,255,255,0.82)' : th.muted }]} numberOfLines={1}>{s.subtitle}</Text>
                    </View>
                    {wide && (
                      <View style={styles.bannerCta}><Text style={styles.bannerCtaTxt}>{s.ctaLabel}</Text></View>
                    )}
                  </View>
                </LinearGradient>
              </Pressable>
            );
          })}
        </ScrollView>
        {slides.length > 1 && (
          <View style={styles.bannerDots}>
            {slides.map((_, i) => <View key={i} style={[styles.bannerDot, { backgroundColor: i === bannerI ? th.text : th.border, width: i === bannerI ? 18 : 6 }]} />)}
          </View>
        )}

        {/* categories — the shared modular pill row; on web it STICKS just under the top bar
            when you scroll past it (position:sticky avoids any top-bar overlap) */}
        {Platform.OS === 'web'
          ? <View style={[{ position: 'sticky', top: Math.max(0, topPad - 42), zIndex: 5, backgroundColor: th.bg, paddingBottom: 4 } as object]}>{catPills}</View>
          : catPills}

        {/* section header — opens the main section as a focused drawer page */}
        <Pressable onPress={() => onOpenDrawer('main')} style={({ pressed }) => [styles.sectionHead, pressed && { opacity: 0.6 }]}>
          <View style={styles.sectionIconBox}><MainSectionIcon homeId={th.homeId} color={th.text} size={19} /></View>
          <Text style={[styles.sectionTitle, { color: th.text }]}>{tr(lang, home.sectionTitle)}</Text>
          <Text style={[styles.sectionCount, { color: th.muted }]}>({items.length})</Text>
          <Text style={[styles.sectionArrow, { color: th.muted }]}>›</Text>
          <View style={styles.flex} />
        </Pressable>

        {/* items (filtered by the selected category) — project ROWS are thin, so they ride a
            horizontal shelf TWO per column (like every other main section), not a long list */}
        {home.layout === 'rows' ? (
          <Shelf th={th} gap={12}>
            {Array.from({ length: Math.ceil(items.length / 2) }, (_, ci) => items.slice(ci * 2, ci * 2 + 2)).map((pair, ci) => (
              <View key={ci} style={[styles.projCol, wide && styles.projColWide]}>
                {pair.map((it) => (
                  <Pressable key={it.id} onPress={() => (it.ventureId ? onOpenVenture?.(it.ventureId) : onOpen('project', it))} style={({ pressed }) => [styles.projRowShelf, { backgroundColor: th.surface, borderColor: th.border }, pressed && { opacity: 0.85 }]}>
                    {it.ventureId ? (
                      <CreationArt emoji={it.emoji ?? '🚀'} seed={it.title} size={44} />
                    ) : (
                      <LinearGradient colors={it.bg ?? [DARK_TILE, '#0B0B0D']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.projTileSm}>
                        {it.mark ? <Mark mark={it.mark} size={30} accent={markAccent(it.mark)} eye={DARK_TILE} /> : <Text style={{ fontSize: 24 }}>{it.emoji}</Text>}
                      </LinearGradient>
                    )}
                    <View style={styles.flex}>
                      <Text style={[styles.projName, { color: th.text }]} numberOfLines={1}>{it.title}</Text>
                      <Text style={[styles.projSub, { color: th.muted }]} numberOfLines={1}>{it.subtitle}</Text>
                    </View>
                    {it.status ? <View style={[styles.statusChip, { backgroundColor: th.surface2, borderColor: th.border }]}><Text style={[styles.statusChipTxt, { color: th.text }]}>{it.status}</Text></View> : (
                      <View style={[styles.getPill, { backgroundColor: th.surface2 }]}>
                        <Text style={[styles.getPillTxt, { color: th.accent }]}>{tr(lang, it.cta ?? 'Open')}</Text>
                      </View>
                    )}
                  </Pressable>
                ))}
              </View>
            ))}
          </Shelf>
        ) : (
          <Shelf th={th} gap={12}>
            {items.map((it) => (
              it.mark ? (
                /* project "cube" — square brand tile with a label below */
                <Pressable key={it.id} onPress={() => onOpen(cardKind, it)} style={styles.projCubeWrap}>
                  <LinearGradient colors={it.bg ?? [DARK_TILE, '#0B0B0D']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.projCube}>
                    <Mark mark={it.mark} size={56} accent={markAccent(it.mark)} eye={DARK_TILE} />
                    {it.cta ? <View style={styles.projCubeCta}><Text style={styles.artCtaTxt}>{tr(lang, it.cta)}</Text></View> : null}
                  </LinearGradient>
                  <Text style={[styles.projCubeName, { color: th.text }]} numberOfLines={1}>{it.title}</Text>
                  <Text style={[styles.projCubeSub, { color: th.muted }]} numberOfLines={1}>{it.subtitle}</Text>
                </Pressable>
              ) : cardKind === 'show' ? (
                /* show "card" — wide rectangle: big art backdrop + transparent→colour scrim */
                <Pressable key={it.id} onPress={() => onOpen(cardKind, it)}>
                  <View style={styles.showCard}>
                    <Text style={styles.showArt} allowFontScaling={false}>{it.emoji}</Text>
                    <LinearGradient colors={['transparent', `${it.bg?.[0] ?? '#3B5BDB'}F2`]} start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} />
                    {it.metric ? <View style={styles.viewersBadge}><View style={styles.liveDot} /><Text style={styles.viewersTxt}>{it.metric}</Text></View> : null}
                    <View style={styles.showFooter}>
                      <Text style={styles.showName} numberOfLines={1}>{it.title}</Text>
                    </View>
                  </View>
                </Pressable>
              ) : cardKind === 'game' ? (
                /* game "cube" — square: transparent→colour gradient with a big centred cut-out */
                <Pressable key={it.id} onPress={() => onOpen(cardKind, it)}>
                  <View style={styles.gameCard}>
                    <LinearGradient colors={['transparent', `${it.bg?.[0] ?? '#3B5BDB'}E6`]} locations={[0.4, 1]} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }} style={StyleSheet.absoluteFill} />
                    <Text style={styles.gameArt} allowFontScaling={false}>{it.emoji}</Text>
                    <View style={styles.gameFooter}>
                      <Text style={styles.gameName} numberOfLines={1}>{it.title}</Text>
                      {it.metric ? <View style={styles.artMetric}><View style={styles.artDot} /><Text style={styles.artMetricTxt}>{it.metric}</Text></View> : null}
                    </View>
                  </View>
                </Pressable>
              ) : (
                <Pressable key={it.id} onPress={() => onOpen(cardKind, it)}>
                  <LinearGradient colors={it.bg ?? ['#333', '#111']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.artCard}>
                    {it.live && (
                      <View style={styles.liveBadge}><View style={styles.liveDot} /><Text style={styles.liveTxt}>{it.metric}</Text></View>
                    )}
                    <Text style={styles.artEmoji}>{it.emoji}</Text>
                    <View style={styles.artFooter}>
                      <Text style={styles.artTitle}>{it.title}</Text>
                      {!it.live && it.metric ? (
                        <View style={styles.artMetric}><View style={styles.artDot} /><Text style={styles.artMetricTxt}>{it.metric}</Text></View>
                      ) : null}
                    </View>
                  </LinearGradient>
                </Pressable>
              )
            ))}
          </Shelf>
        )}

        {/* per-product drawers: store · people · events · stats · live feed */}
        {extras && <HomeDrawers th={th} extras={extras} cat={cat} wide={wide} onOpenDrawer={onOpenDrawer} onOpenShop={(it) => onOpen('market', it, th.homeId)} lang={lang} />}
      </View>
    </ScrollView>
  );
}

/* ─────────────────────────────── home drawers (shelves) ─────────────────────────────── */

function drawerIcon(kind: DrawerKind, color: string, size = 23) {
  switch (kind) {
    case 'people': return <UserIcon size={size} color={color} />;
    case 'events': return <EventIcon size={size - 1} color={color} />;
    case 'stats': return <StatsIcon size={size} color={color} />;
    case 'shop': return <ShopIcon size={size - 1} color={color} />;
    case 'feed': default: return <BoltIcon size={size} color={color} />;
  }
}

function DrawerHead({ th, kind, title, count, onOpen }: { th: ShellTheme; kind: DrawerKind; title: string; count?: number; onOpen?: () => void }) {
  return (
    <Pressable onPress={onOpen} style={({ pressed }) => [styles.drawerHead, pressed && onOpen && { opacity: 0.6 }]}>
      <View style={styles.drawerHeadIcon}>{drawerIcon(kind, th.text)}</View>
      <Text style={[styles.sectionTitle, { color: th.text }]}>{title}</Text>
      {count != null && <Text style={[styles.sectionCount, { color: th.muted }]}>({count})</Text>}
      <Text style={[styles.sectionArrow, { color: th.muted }]}>›</Text>
      <View style={styles.flex} />
    </Pressable>
  );
}

// scale a stat value deterministically for a category (so Stats "changes data" per category)
function scaleStat(value: string, cat: string): string {
  if (cat === 'all') return value;
  const m = value.match(/^([^\d]*)([\d.,]+)([kKmMbB%+]*)(.*)$/);
  if (!m) return value;
  const [, pre, num, suf, rest] = m;
  const n = parseFloat(num.replace(/,/g, ''));
  if (!isFinite(n)) return value;
  const f = 0.3 + (hashScore(cat + value) % 60) / 100; // 0.30–0.89
  const scaled = n * f;
  const out = scaled >= 100 ? Math.round(scaled).toLocaleString() : scaled >= 10 ? scaled.toFixed(0) : scaled.toFixed(1);
  return `${pre}${out}${suf}${rest}`;
}

// ONE's live update lines per drawer — derived from the shell's REAL data (counts, live
// states, top stat, and for Xit the top token move) so they aren't just canned strings.
function drawerNewsLines(kind: DrawerKind, homeId: HomeId): string[] {
  const extras = HOME_EXTRAS[homeId];
  const liveEvents = extras?.events.items.filter((e) => e.live).length ?? 0;
  const topTokenMove = (): string | null => {
    if (homeId !== 'xit') return null;
    const items = HOME.xit?.items ?? [];
    if (!items.length) return null;
    let b = items[0]; let ba = Math.abs(dayChangePct(b.id));
    for (const it of items) { const a = Math.abs(dayChangePct(it.id)); if (a > ba) { b = it; ba = a; } }
    const c = dayChangePct(b.id);
    return `${b.title} ${c >= 0 ? '+' : ''}${c.toFixed(1)}% right now`;
  };
  switch (kind) {
    case 'shop': {
      const n = SHOPS[homeId]?.items.length ?? 0;
      return [`${n} items in the store`, topTokenMove() ?? 'Prices moved on a few', 'A fresh drop is live'];
    }
    case 'people': {
      const n = extras?.people.items.length ?? 0;
      return [`${n} people here`, liveEvents ? `${liveEvents} live right now` : 'Someone you follow is live', 'New faces joined today'];
    }
    case 'events': {
      return [liveEvents ? `${liveEvents} happening live now` : 'A new one starts soon', 'Voting just opened', 'The prize pool grew'];
    }
    case 'stats': {
      const t = extras?.stats.tiles[0];
      return [t ? `${t.label}: ${t.value}` : 'Activity is up today', topTokenMove() ?? 'A new high was set', 'Trending right now'];
    }
    default: return [];
  }
}
function DrawerNews({ th, kind, onOpen }: { th: ShellTheme; kind: DrawerKind; onOpen?: () => void }) {
  const lines = drawerNewsLines(kind, th.homeId);
  const [i, setI] = useState(0);
  const op = useRef(new Animated.Value(1)).current;
  const ref = useRef<React.ComponentRef<typeof View>>(null);
  useEffect(() => {
    if (lines.length < 2) return;
    let alive = true;
    // only the drawer currently near the CENTRE of the screen advances its line — so the
    // whole home isn't flickering at once; the one you're looking at is the one that updates
    const tick = () => {
      if (!alive) return;
      const node = ref.current as unknown as { measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void } | null;
      node?.measureInWindow?.((_x, y) => {
        const H = Dimensions.get('window').height;
        if (y > H * 0.28 && y < H * 0.62) {
          Animated.timing(op, { toValue: 0, duration: 260, useNativeDriver: true }).start(() => {
            setI((x) => (x + 1) % lines.length);
            Animated.timing(op, { toValue: 1, duration: 260, useNativeDriver: true }).start();
          });
        }
      });
    };
    const t = setInterval(tick, 3200);
    return () => { alive = false; clearInterval(t); };
  }, [lines.length, op]);
  if (!lines.length) return null;
  return (
    <Pressable ref={ref} onPress={() => { haptic.select(); onOpen?.(); }} style={({ pressed }) => [styles.drawerNews, pressed && { opacity: 0.6 }]}>
      <Animated.Text style={[styles.drawerNewsTxt, { color: th.muted, opacity: op }]} numberOfLines={1}>{lines[i]}</Animated.Text>
    </Pressable>
  );
}

function HomeDrawers({ th, extras, cat, wide, onOpenDrawer, onOpenShop, lang }: { th: ShellTheme; extras: HomeExtras; cat: string; wide: boolean; onOpenDrawer: (k: DrawerKind) => void; onOpenShop?: (item: HomeItem) => void; lang: Lang }) {
  const shop = SHOPS[th.homeId];
  // the home category pills filter every shelf; a shelf with no match for the category hides
  const byCat = <T extends { cat?: string }>(arr: T[]) => (cat === 'all' ? arr : arr.filter((x) => x.cat === cat));
  const shopItems = shop ? byCat(shop.items) : [];
  const people = byCat(extras.people.items);
  const events = byCat(extras.events.items);
  return (
    <>
      {/* store — per-product items (skins / templates / marketplace …) */}
      {shop && shopItems.length > 0 && (
        <>
          <DrawerHead th={th} kind="shop" title={tr(lang, shop.label)} count={shopItems.length} onOpen={() => onOpenDrawer('shop')} />
          <DrawerNews th={th} kind="shop" onOpen={() => onOpenDrawer("shop")} />
          <Shelf th={th} gap={12}>
            {shopItems.map((it) => (
              <Pressable key={it.id} onPress={() => onOpenShop?.(it)} style={styles.shopCardWrap}>
                <LinearGradient colors={it.bg ?? [DARK_TILE, '#0B0B0D']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.shopCard}>
                  <Text style={styles.shopEmoji} allowFontScaling={false}>{it.emoji}</Text>
                  {it.priceLabel ? <View style={styles.shopPrice}><Text style={styles.shopPriceTxt}>{it.priceLabel}</Text></View> : null}
                </LinearGradient>
                <Text style={[styles.shopName, { color: th.text }]} numberOfLines={1}>{it.title}</Text>
                <Text style={[styles.shopSub, { color: th.muted }]} numberOfLines={1}>{it.subtitle}</Text>
              </Pressable>
            ))}
          </Shelf>
        </>
      )}

      {/* people */}
      {people.length > 0 && (
      <>
      <DrawerHead th={th} kind="people" title={tr(lang, extras.people.label)} count={people.length} onOpen={() => onOpenDrawer('people')} />
      <DrawerNews th={th} kind="people" onOpen={() => onOpenDrawer("people")} />
      <Shelf th={th} gap={10}>
        {people.map((p) => (
          <View key={p.id} style={[styles.personCard, { backgroundColor: th.surface, borderColor: th.border }]}>
            <View style={[styles.personAv, { backgroundColor: th.surface2 }]}><Text style={{ fontSize: 26 }}>{p.emoji}</Text></View>
            <Text style={[styles.personName, { color: th.text }]} numberOfLines={1}>{p.name}</Text>
            <Text style={[styles.personMeta, { color: th.muted }]} numberOfLines={1}>{p.meta}</Text>
          </View>
        ))}
      </Shelf>
      </>
      )}

      {/* events */}
      {events.length > 0 && (
      <>
      <DrawerHead th={th} kind="events" title={tr(lang, extras.events.label)} count={events.length} onOpen={() => onOpenDrawer('events')} />
      <DrawerNews th={th} kind="events" onOpen={() => onOpenDrawer("events")} />
      <Shelf th={th} gap={12}>
        {events.map((e) => (
          <LinearGradient key={e.id} colors={e.bg ?? [`${th.glow}CC`, th.surface]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.eventCard}>
            {e.live && <View style={styles.liveBadge}><View style={styles.liveDot} /><Text style={styles.liveTxt}>LIVE</Text></View>}
            <Text style={styles.eventEmoji}>{e.emoji}</Text>
            <View>
              <Text style={styles.eventTitle} numberOfLines={1}>{e.title}</Text>
              <Text style={styles.eventMeta} numberOfLines={1}>{e.meta}</Text>
            </View>
          </LinearGradient>
        ))}
      </Shelf>
      </>
      )}

      {/* stats + live feed combined — values shift with the selected category */}
      <DrawerHead th={th} kind="stats" title={tr(lang, extras.stats.label)} onOpen={() => onOpenDrawer('stats')} />
      <DrawerNews th={th} kind="stats" onOpen={() => onOpenDrawer("stats")} />
      <View style={styles.statGrid}>
        {extras.stats.tiles.map((t) => (
          <View key={t.k} style={[styles.statTile, wide && styles.statTileWide, { backgroundColor: th.surface, borderColor: th.border }]}>
            <Text style={[styles.statBig, { color: th.text }]} numberOfLines={1}>{scaleStat(t.value, cat)}</Text>
            <Text style={[styles.statLabel, { color: th.muted }]} numberOfLines={1}>{t.label}</Text>
            {t.delta ? <Text style={[styles.statDelta, { color: t.delta.startsWith('-') ? '#ef4444' : '#22c55e' }]}>{t.delta}</Text> : null}
          </View>
        ))}
      </View>
      <View style={styles.statFeedHead}>
        <View style={styles.feedDot} />
        <Text style={[styles.statFeedTitle, { color: th.muted }]}>{tr(lang, extras.feed.label)}</Text>
      </View>
      <FeedDrawer th={th} lines={extras.feed.lines} />
    </>
  );
}

/* ─────────────────────────────── drawer detail (focused view) ─────────────────────────────── */

// Stats drawer uses a time-range selector (slices the live feed below the tiles).
const STAT_RANGES: HomeCategory[] = [
  { id: 'all', label: 'All' },
  { id: 'today', label: 'Today' },
  { id: '7d', label: '7d' },
  { id: '30d', label: '30d' },
];

// bottom quick-sort chips in the drawer's filter bar — tuned per drawer kind
function drawerSorts(kind: DrawerKind): { id: string; label: string; emoji?: string }[] {
  switch (kind) {
    case 'main': return [{ id: 'featured', label: 'Featured' }, { id: 'new', label: 'New', emoji: '🆕' }, { id: 'hot', label: 'Hot', emoji: '🔥' }, { id: 'top', label: 'Top', emoji: '⭐' }];
    case 'shop': return [{ id: 'featured', label: 'Featured' }, { id: 'new', label: 'New', emoji: '🆕' }, { id: 'hot', label: 'Popular', emoji: '🔥' }, { id: 'top', label: 'Rare', emoji: '💎' }];
    case 'people': return [{ id: 'featured', label: 'Suggested' }, { id: 'new', label: 'New', emoji: '🆕' }, { id: 'active', label: 'Active', emoji: '🟢' }, { id: 'top', label: 'Top', emoji: '⭐' }];
    case 'events': return [{ id: 'featured', label: 'Upcoming' }, { id: 'live', label: 'Live', emoji: '🔴' }, { id: 'hot', label: 'Hot', emoji: '🔥' }, { id: 'new', label: 'New', emoji: '🆕' }];
    default: return [];
  }
}

function hashScore(s: string): number { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 100000; return h; }

// a light, deterministic reorder/filter so the bottom sort chips actually do something
function applySort<T extends { id: string; live?: boolean }>(list: T[], sort: string): T[] {
  switch (sort) {
    case 'new': return [...list].reverse();
    case 'hot': case 'top': case 'active': return [...list].sort((a, b) => hashScore(b.id) - hashScore(a.id));
    case 'live': return [...list].sort((a, b) => (b.live ? 1 : 0) - (a.live ? 1 : 0));
    default: return list;
  }
}

/** The drawer's bottom filter bar — a transparent gradient dock (like the home's bottom bar)
 *  holding an already-open row of quick-sort chips. */
function DrawerFilterBar({ th, lang, sorts, sort, setSort, bottomInset, wide, bodyW }: { th: ShellTheme; lang: Lang; sorts: { id: string; label: string; emoji?: string }[]; sort: string; setSort: (s: string) => void; bottomInset: number; wide: boolean; bodyW: number }) {
  return (
    <View pointerEvents="box-none" style={[styles.drawerFilterWrap, { paddingBottom: Math.max(bottomInset, 10) }]}>
      <LinearGradient colors={[`${th.bg}00`, th.bg]} style={StyleSheet.absoluteFill} pointerEvents="none" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.drawerFilterRow, wide && { alignSelf: 'center', minWidth: bodyW, justifyContent: 'center' }]}>
        {sorts.map((s) => {
          const on = s.id === sort;
          return (
            <Pressable key={s.id} onPress={() => { haptic.select(); setSort(s.id); }} style={[styles.filterChip, { backgroundColor: on ? th.text : th.surface, borderColor: on ? th.text : th.border }]}>
              {s.emoji ? <Text style={{ fontSize: 13 }}>{s.emoji}</Text> : null}
              <Text style={[styles.filterChipTxt, { color: on ? th.bg : th.muted }]}>{tr(lang, s.label)}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

function DrawerContent({ th, kind, extras, main, wide = false, topPad = 0, onBack, onScroll, onSearch, onOpenPerson, onOpenShop, lang }: { th: ShellTheme; kind: DrawerKind; extras: HomeExtras; main?: MainDrawer; wide?: boolean; topPad?: number; onBack: () => void; onScroll?: (e: import('react-native').NativeSyntheticEvent<import('react-native').NativeScrollEvent>) => void; onSearch?: () => void; onOpenPerson?: (chip: PersonChip, role: string) => void; onOpenShop?: (item: HomeItem) => void; lang: Lang }) {
  const insets = useSafeAreaInsets();
  const { width: winW } = useWindowDimensions();
  const bodyW = Math.min(winW - 88, 980);
  const [cat, setCat] = useState('all');
  // category pills come from the main drawer, or (for the extra drawers) the section's own
  // categories — so People/Events drawers filter by content too, not just the main list
  const shop = SHOPS[th.homeId];
  const cats: HomeCategory[] =
    kind === 'main' ? (main?.categories ?? [])
      : kind === 'people' ? (extras.people.categories ?? [])
      : kind === 'events' ? (extras.events.categories ?? [])
      : kind === 'shop' ? (shop?.categories ?? [])
      : kind === 'stats' ? STAT_RANGES
      : [];
  const sorts = drawerSorts(kind);
  const [sort, setSort] = useState('featured');
  // a far-away drawer reuses the same cat/sort state — reset when the drawer kind changes
  useEffect(() => { setCat('all'); setSort('featured'); }, [kind]);
  // keep the active pill in view — so switching to a far-right category (by tap or by the
  // sideways cycle swipe) scrolls the pill row to reveal it instead of leaving it half-cut
  const catScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const pillX = useRef<Record<string, number>>({});
  useEffect(() => {
    const x = pillX.current[cat];
    if (x != null) catScrollRef.current?.scrollTo({ x: Math.max(0, x - 44), animated: true });
  }, [cat]);
  // free sideways swipe on the drawer body cycles the (pinned) categories
  const cycleRef = useRef<(dir: 1 | -1) => void>(() => {});
  cycleRef.current = (dir) => {
    if (cats.length < 2) return;
    const i = Math.max(0, cats.findIndex((c) => c.id === cat));
    haptic.select();
    setCat(cats[(i + dir + cats.length) % cats.length].id);
  };
  // CAPTURE a horizontal swipe anywhere on the drawer (even over empty space when a
  // category has few results) → cycle categories; vertical scroll + taps pass through
  const catPan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy) * 1.1,
      onPanResponderRelease: (_, g) => { if (Math.abs(g.dx) > 40 || Math.abs(g.vx) > 0.25) cycleRef.current(g.dx < 0 ? 1 : -1); },
      onPanResponderTerminationRequest: () => false,
    }),
  ).current;
  const rawTitle = kind === 'main' ? (main?.label ?? '') : kind === 'people' ? extras.people.label : kind === 'events' ? extras.events.label : kind === 'shop' ? (shop?.label ?? '') : kind === 'stats' ? extras.stats.label : extras.feed.label;
  const title = tr(lang, rawTitle);

  const headIcon = kind === 'main' ? <MainSectionIcon homeId={main?.homeId ?? 'one01'} color={th.text} size={22} /> : drawerIcon(kind, th.text, 22);

  // ONE's updates for this drawer — one rotating line under the title
  const newsLines = drawerNewsLines(kind, th.homeId);
  const [newsI, setNewsI] = useState(0);
  const newsOp = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (newsLines.length < 2) return;
    const t = setInterval(() => {
      Animated.timing(newsOp, { toValue: 0, duration: 260, useNativeDriver: true }).start(() => {
        setNewsI((x) => (x + 1) % newsLines.length);
        Animated.timing(newsOp, { toValue: 1, duration: 260, useNativeDriver: true }).start();
      });
    }, 5200);
    return () => clearInterval(t);
  }, [newsLines.length, newsOp]);

  return (
    <View style={styles.flex} {...(cats.length > 1 ? catPan.panHandlers : {})}>
      {/* pinned header — title stays while the body scrolls; ✕ on the right */}
      <View style={[styles.drawerHeader, { paddingTop: wide ? topPad + 44 : 8, borderBottomColor: th.border }]}>
        <View style={[styles.drawerHeaderRow, wide && { width: bodyW }]}>
          <View style={styles.drawerHeadIcon}>{headIcon}</View>
          <Text style={[styles.drawerBigTitle, { color: th.text }]} numberOfLines={1}>{title}</Text>
          <View style={styles.flex} />
          <Pressable onPress={onBack} hitSlop={10} style={[styles.round, { backgroundColor: th.surface }]}>
            <ExitIcon size={13} color={th.text} />
          </Pressable>
        </View>
        {/* ONE's live update for this drawer — one rotating line, aligned under the title */}
        {newsLines.length > 0 && (
          <View style={[{ width: '100%', paddingLeft: 36, marginTop: 1 }, wide && { width: bodyW, alignSelf: 'center' }]}>
            <Animated.Text style={[styles.drawerUpdateTxt, { color: th.muted, opacity: newsOp }]} numberOfLines={1}>{newsLines[newsI]}</Animated.Text>
          </View>
        )}
      </View>

      {/* pinned categories — stay under the title while the body scrolls (both layouts).
          The search icon is PINNED outside the scroller (doesn't slide with the pills) and
          lines up under the title icon; a top gap keeps the pills off the header divider. */}
      {cats.length > 1 && (
        <View style={{ borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: th.border, paddingTop: 11, paddingBottom: 11 }}>
          <View style={[styles.drawerCatOuter, wide && { alignSelf: 'center', width: bodyW }]}>
            {onSearch && <Pressable onPress={onSearch} style={[styles.catIcon, styles.drawerCatSearch, { backgroundColor: th.surface }]}><SearchIcon size={16} color={th.muted} /></Pressable>}
            <ScrollView ref={catScrollRef} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.drawerCatScroll} style={styles.flex}>
              {cats.map((c) => {
                const on = c.id === cat;
                return (
                  <Pressable key={c.id} onLayout={(e) => { pillX.current[c.id] = e.nativeEvent.layout.x; }} onPress={() => { haptic.select(); setCat(c.id); }} style={[styles.pill, { backgroundColor: on ? th.accent : 'transparent', borderColor: on ? 'transparent' : th.border }]}>
                    {c.emoji ? <Text style={{ fontSize: 14 }}>{c.emoji}</Text> : null}
                    <Text style={[styles.pillTxt, { color: on ? (th.accent === '#F9D800' ? '#000' : '#fff') : th.muted }]}>{tr(lang, c.label)}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </View>
      )}

      <ScrollView onScroll={onScroll} scrollEventThrottle={16} bounces={false} overScrollMode="never" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: 14, paddingBottom: insets.bottom + (sorts.length ? 92 : 40), alignItems: wide ? 'center' : 'stretch' }}>
        <View style={[styles.drawerBody, wide && { width: bodyW }]}>
          {kind === 'main' && main && (
            main.layout === 'rows' ? (
              <View style={styles.drawerList}>
                {applySort(main.items.filter((it) => cat === 'all' || it.cat === cat), sort).map((it) => (
                  <Pressable key={it.id} onPress={() => main.onOpenItem(it)} style={({ pressed }) => [styles.drawerRow, { backgroundColor: th.surface, borderColor: th.border }, pressed && { opacity: 0.85 }]}>
                    <LinearGradient colors={it.bg ?? [DARK_TILE, '#0B0B0D']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.projTile}>
                      {it.mark ? <Mark mark={it.mark} size={36} accent={markAccent(it.mark)} eye={DARK_TILE} /> : <Text style={{ fontSize: 28 }}>{it.emoji}</Text>}
                    </LinearGradient>
                    <View style={styles.flex}>
                      <Text style={[styles.projName, { color: th.text }]} numberOfLines={1}>{it.title}</Text>
                      <Text style={[styles.projSub, { color: th.muted }]} numberOfLines={1}>{it.subtitle}</Text>
                    </View>
                    <View style={[styles.getPill, { backgroundColor: th.surface2 }]}>
                      <Text style={[styles.getPillTxt, { color: th.accent }]}>{tr(lang, it.cta ?? 'Open')}</Text>
                    </View>
                  </Pressable>
                ))}
              </View>
            ) : (
              <View style={styles.drawerCardGrid}>
                {applySort(main.items.filter((it) => cat === 'all' || it.cat === cat), sort).map((it) => {
                    const tint = it.bg?.[0] ?? '#3B5BDB';
                    if (main.cardKind === 'show') {
                      return (
                        <Pressable key={it.id} onPress={() => main.onOpenItem(it)} style={[styles.drawerCardWrap, wide && styles.drawerCardWrapWide]}>
                          <View style={styles.drawerShowCard}>
                            <Text style={styles.drawerShowArt} allowFontScaling={false}>{it.emoji}</Text>
                            <LinearGradient colors={['transparent', `${tint}F2`]} start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} />
                            {it.metric ? <View style={styles.viewersBadge}><View style={styles.liveDot} /><Text style={styles.viewersTxt}>{it.metric}</Text></View> : null}
                            <View style={styles.showFooter}><Text style={styles.showName} numberOfLines={1}>{it.title}</Text></View>
                          </View>
                        </Pressable>
                      );
                    }
                    if (main.cardKind === 'game') {
                      return (
                        <Pressable key={it.id} onPress={() => main.onOpenItem(it)} style={[styles.drawerCardWrap, wide && styles.drawerCardWrapWide]}>
                          <View style={styles.drawerGameCard}>
                            <LinearGradient colors={['transparent', `${tint}E6`]} locations={[0.4, 1]} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }} style={StyleSheet.absoluteFill} />
                            <Text style={styles.drawerGameArt} allowFontScaling={false}>{it.emoji}</Text>
                            <View style={styles.gameFooter}>
                              <Text style={styles.gameName} numberOfLines={1}>{it.title}</Text>
                              {it.metric ? <View style={styles.artMetric}><View style={styles.artDot} /><Text style={styles.artMetricTxt}>{it.metric}</Text></View> : null}
                            </View>
                          </View>
                        </Pressable>
                      );
                    }
                    return (
                      <Pressable key={it.id} onPress={() => main.onOpenItem(it)} style={[styles.drawerCardWrap, wide && styles.drawerCardWrapWide]}>
                        <LinearGradient colors={it.bg ?? ['#333', '#111']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.drawerArtCard}>
                          {it.mark ? <View style={styles.artMark}><Mark mark={it.mark} size={46} accent={markAccent(it.mark)} eye={DARK_TILE} /></View> : <Text style={styles.artEmoji}>{it.emoji}</Text>}
                          <View style={styles.artFooter}>
                            <Text style={styles.artTitle}>{it.title}</Text>
                            {it.metric ? <View style={styles.artMetric}><View style={styles.artDot} /><Text style={styles.artMetricTxt}>{it.metric}</Text></View> : it.cta ? <View style={styles.artCta}><Text style={styles.artCtaTxt}>{tr(lang, it.cta)}</Text></View> : null}
                          </View>
                        </LinearGradient>
                      </Pressable>
                    );
                  })}
              </View>
            )
          )}

          {kind === 'people' && (
            <View style={styles.drawerList}>
              {applySort(extras.people.items.filter((p) => cat === 'all' || p.cat === cat), sort).map((p) => (
                <Pressable key={p.id} onPress={() => { haptic.select(); onOpenPerson?.(p, title); }} style={({ pressed }) => [styles.drawerRow, { backgroundColor: th.surface, borderColor: th.border }, pressed && { opacity: 0.85 }]}>
                  <View style={[styles.drawerAv, { backgroundColor: th.surface2 }]}><Text style={{ fontSize: 24 }}>{p.emoji}</Text></View>
                  <View style={styles.flex}>
                    <Text style={[styles.projName, { color: th.text }]} numberOfLines={1}>{p.name}</Text>
                    <Text style={[styles.projSub, { color: th.muted }]} numberOfLines={1}>{p.meta}</Text>
                  </View>
                  <Text style={[styles.sectionArrow, { color: th.muted }]}>›</Text>
                </Pressable>
              ))}
            </View>
          )}

          {kind === 'shop' && shop && (
            <View style={styles.drawerCardGrid}>
              {applySort(shop.items.filter((it) => cat === 'all' || it.cat === cat), sort).map((it) => (
                <Pressable key={it.id} onPress={() => { haptic.select(); onOpenShop?.(it); }} style={[styles.drawerCardWrap, wide && styles.drawerCardWrapWide]}>
                  <LinearGradient colors={it.bg ?? ['#333', '#111']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.drawerArtCard}>
                    <Text style={styles.artEmoji}>{it.emoji}</Text>
                    {it.priceLabel ? <View style={styles.shopPrice}><Text style={styles.shopPriceTxt}>{it.priceLabel}</Text></View> : null}
                    <View style={styles.artFooter}><Text style={styles.artTitle} numberOfLines={1}>{it.title}</Text></View>
                  </LinearGradient>
                </Pressable>
              ))}
            </View>
          )}

          {kind === 'events' && (
            <View style={styles.drawerList}>
              {applySort(extras.events.items.filter((e) => cat === 'all' || e.cat === cat), sort).map((e) => (
                <LinearGradient key={e.id} colors={e.bg ?? [`${th.glow}CC`, th.surface]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.drawerEventCard}>
                  {e.live && <View style={styles.liveBadge}><View style={styles.liveDot} /><Text style={styles.liveTxt}>LIVE</Text></View>}
                  <Text style={{ fontSize: 34 }}>{e.emoji}</Text>
                  <View>
                    <Text style={styles.eventTitle} numberOfLines={1}>{e.title}</Text>
                    <Text style={styles.eventMeta} numberOfLines={1}>{e.meta}</Text>
                  </View>
                </LinearGradient>
              ))}
            </View>
          )}

          {kind === 'stats' && (
            <>
              <View style={styles.statGrid}>
                {extras.stats.tiles.map((t) => (
                  <View key={t.k} style={[styles.statTile, { backgroundColor: th.surface, borderColor: th.border }]}>
                    <Text style={[styles.statBig, { color: th.text }]} numberOfLines={1}>{t.value}</Text>
                    <Text style={[styles.statLabel, { color: th.muted }]} numberOfLines={1}>{t.label}</Text>
                    {t.delta ? <Text style={[styles.statDelta, { color: t.delta.startsWith('-') ? '#ef4444' : '#22c55e' }]}>{t.delta}</Text> : null}
                  </View>
                ))}
              </View>
              <View style={[styles.statFeedHead, { marginTop: 22 }]}>
                <View style={styles.feedDot} />
                <Text style={[styles.statFeedTitle, { color: th.muted }]}>{extras.feed.label}</Text>
              </View>
              <View style={styles.drawerList}>
                {extras.feed.lines.slice(0, cat === 'today' ? 3 : cat === '7d' ? 5 : extras.feed.lines.length).map((l, i) => (
                  <View key={l.id} style={[styles.feedPill, { backgroundColor: th.surface, borderColor: th.border }]}>
                    <View style={[styles.feedDot, i > 0 && { backgroundColor: th.muted, opacity: 0.4 }]} />
                    <Text style={{ fontSize: 15 }}>{l.emoji}</Text>
                    <Text style={[styles.feedTxt, { color: th.text }]} numberOfLines={1}>{l.text}</Text>
                    <View style={styles.flex} />
                    <Text style={[styles.feedTime, { color: th.muted }]}>{i === 0 ? 'now' : `${i * 4}s`}</Text>
                  </View>
                ))}
              </View>
            </>
          )}

          {kind === 'feed' && (
            <View style={styles.drawerList}>
              {extras.feed.lines.map((l, i) => (
                <View key={l.id} style={[styles.feedPill, { backgroundColor: th.surface, borderColor: th.border }]}>
                  <View style={[styles.feedDot, i > 0 && { backgroundColor: th.muted, opacity: 0.4 }]} />
                  <Text style={{ fontSize: 15 }}>{l.emoji}</Text>
                  <Text style={[styles.feedTxt, { color: th.text }]} numberOfLines={1}>{l.text}</Text>
                  <View style={styles.flex} />
                  <Text style={[styles.feedTime, { color: th.muted }]}>{i === 0 ? 'now' : `${i * 4}s`}</Text>
                </View>
              ))}
            </View>
          )}
        </View>
      </ScrollView>

      {/* bottom filter bar — an already-open quick-sort panel on a transparent gradient dock */}
      {sorts.length > 0 && (
        <DrawerFilterBar th={th} lang={lang} sorts={sorts} sort={sort} setSort={setSort} bottomInset={insets.bottom} wide={wide} bodyW={bodyW} />
      )}
    </View>
  );
}

function DrawerOverlay({ th, wide, kind, extras, main, topInset, onBack, onSearch, onOpenPerson, onOpenShop, lang }: { th: ShellTheme; wide: boolean; kind: DrawerKind; extras: HomeExtras; main?: MainDrawer; topInset: number; onBack: () => void; onSearch?: () => void; onOpenPerson?: (chip: PersonChip, role: string) => void; onOpenShop?: (item: HomeItem) => void; lang: Lang }) {
  const { height: winH } = useWindowDimensions();
  const sheetTop = topInset; // open up to the clock bar, like profile/wallet
  const sheetH = winH - sheetTop;
  const ty = useRef(new Animated.Value(sheetH)).current;
  const scrollY = useRef(0);
  const closing = useRef(false);

  useEffect(() => {
    if (wide) return;
    Animated.spring(ty, { toValue: 0, useNativeDriver: true, bounciness: 3, speed: 13 }).start();
  }, [wide, ty]);

  const close = () => {
    if (closing.current) return;
    closing.current = true;
    Animated.timing(ty, { toValue: sheetH, duration: 220, useNativeDriver: true }).start(() => onBack());
  };
  const onDrawerScroll = (e: import('react-native').NativeSyntheticEvent<import('react-native').NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y;
    scrollY.current = y;
    if (y < -82) close(); // iOS pull-down-past-top to dismiss
  };

  const grabbed = useRef(false);
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) => g.dy > 8 && g.dy > Math.abs(g.dx) * 2 && scrollY.current <= 1,
      onPanResponderGrant: () => { grabbed.current = true; },
      onPanResponderMove: (_, g) => { if (g.dy > 0) ty.setValue(g.dy); },
      onPanResponderRelease: (_, g) => {
        if (g.dy > 90 || g.vy > 0.5) close();
        else Animated.spring(ty, { toValue: 0, useNativeDriver: true, bounciness: 4 }).start();
      },
      onPanResponderTerminate: () => Animated.spring(ty, { toValue: 0, useNativeDriver: true, bounciness: 4 }).start(),
    }),
  ).current;

  // web fallback: raw touch handlers bubble over the content ScrollView (which the native
  // scroll claims), closing on a top-anchored swipe-down the PanResponder didn't take over.
  const touch = useRef({ startY: 0, lastY: 0, armed: false });
  const onTouchStart = (e: import('react-native').GestureResponderEvent) => {
    grabbed.current = false;
    const y = e.nativeEvent.pageY ?? 0;
    touch.current = { startY: y, lastY: y, armed: scrollY.current <= 1 };
  };
  const onTouchMove = (e: import('react-native').GestureResponderEvent) => {
    touch.current.lastY = e.nativeEvent.pageY ?? touch.current.lastY;
  };
  const onTouchEnd = () => {
    const dy = touch.current.lastY - touch.current.startY;
    if (!grabbed.current && touch.current.armed && dy > 80 && scrollY.current <= 1) close();
    touch.current.armed = false;
  };

  if (wide) {
    return (
      <View style={[StyleSheet.absoluteFill, { backgroundColor: th.bg, paddingTop: topInset + DESKTOP_NAV_H }]}>
        <DrawerContent th={th} wide kind={kind} extras={extras} main={main} topPad={20} onBack={onBack} onSearch={onSearch} onOpenPerson={onOpenPerson} onOpenShop={onOpenShop} lang={lang} />
      </View>
    );
  }

  // one full-screen dim scrim that also covers the clock-bar region, so the status bar
  // darkens with the page instead of being painted solid black over its own colour.
  const scrimOpacity = ty.interpolate({ inputRange: [0, sheetH], outputRange: [0.42, 0], extrapolate: 'clamp' });
  return (
    <View style={StyleSheet.absoluteFill}>
      <StatusBar barStyle="light-content" />
      <Pressable style={StyleSheet.absoluteFill} onPress={close}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#000', opacity: scrimOpacity }]} pointerEvents="none" />
      </Pressable>
      <Animated.View {...pan.panHandlers} onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd} style={[styles.detailSheet, { top: sheetTop, height: sheetH, backgroundColor: th.bg, transform: [{ translateY: ty }] }]}>
        <View style={styles.detailDrag}><View style={[styles.detailGrab, { backgroundColor: th.border }]} /></View>
        <DrawerContent th={th} kind={kind} extras={extras} main={main} onBack={close} onScroll={onDrawerScroll} onSearch={onSearch} onOpenPerson={onOpenPerson} onOpenShop={onOpenShop} lang={lang} />
      </Animated.View>
    </View>
  );
}

type FeedLineLite = { id: string; emoji: string; text: string };

function FeedDrawer({ th, lines }: { th: ShellTheme; lines: FeedLineLite[] }) {
  const MAX = 5;
  const seq = useRef(0);
  const take = (l: FeedLineLite) => ({ ...l, key: `f${seq.current++}` });
  // start with a few, then let new ones pile up to MAX so it reads as a live feed
  const [shown, setShown] = useState(() => lines.slice(0, 3).map(take));
  const nextIdx = useRef(3 % Math.max(1, lines.length));
  const enter = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (lines.length < 2) return;
    const t = setInterval(() => {
      const l = lines[nextIdx.current % lines.length];
      nextIdx.current += 1;
      setShown((prev) => [take(l), ...prev].slice(0, MAX));
      enter.setValue(0);
      Animated.timing(enter, { toValue: 1, duration: 440, useNativeDriver: true }).start();
    }, 2300);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines]);

  return (
    <View style={{ gap: 8 }}>
      {shown.map((l, i) => (
        <Animated.View
          key={l.key}
          style={[
            styles.feedPill,
            { backgroundColor: th.surface, borderColor: th.border },
            i === 0 && { opacity: enter, transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [-10, 0] }) }] },
          ]}
        >
          <View style={[styles.feedDot, i > 0 && { backgroundColor: th.muted, opacity: 0.4 }]} />
          <Text style={{ fontSize: 15 }}>{l.emoji}</Text>
          <Text style={[styles.feedTxt, { color: th.text }]} numberOfLines={1}>{l.text}</Text>
          <View style={styles.flex} />
          <Text style={[styles.feedTime, { color: th.muted }]}>{i === 0 ? 'now' : `${i * 4}s`}</Text>
        </Animated.View>
      ))}
    </View>
  );
}

/* ─────────────────────────────── market / create ─────────────────────────────── */

function SurfaceView({ th, wide, kind, topPad, bottomPad, onBuy, onOpenMarket, onBuild, onToast, lang, onGoCreate, onOpenVenture }: { th: ShellTheme; wide: boolean; kind: 'market' | 'create'; topPad: number; bottomPad: number; onBuy: (price: string, title: string, kind: 'market' | 'create') => boolean; onOpenMarket: (p: SurfacePillar) => void; onBuild: (p: SurfacePillar, surface: string) => void; onToast: (m: string) => void; lang: Lang; onGoCreate?: () => void; onOpenVenture?: (id: string) => void }) {
  const ventures = useOne01PlatformStore((s) => s.ventures);
  const pid: ProductId = th.homeId === 'one01' ? 'one' : th.homeId;
  const s = kind === 'market' ? (th.homeId === 'one01' ? MARKET_ONE01 : MARKET[pid]) : CREATOR[pid];
  const sectionTitle = kind === 'market' ? tr(lang, 'Market') : tr(lang, CREATOR[pid].title);
  const { width } = useWindowDimensions();
  const colW = wide ? Math.min(width - 88, 980) : Math.min(width, 600) - 36;
  const [cat, setCat] = useState('all');
  const ctaFg = th.accent === '#F9D800' ? '#000' : '#fff';
  // categories fit each app: only the ones its listings actually use (+ All), and
  // they really filter the list below.
  const cats = useMemo(() => {
    const present = new Set(s.pillars.map((p) => p.category));
    return [{ id: 'all', label: 'All' } as { id: string; label: string }, ...CATEGORY_FILTERS.filter((c) => c.id !== 'all' && present.has(c.id))];
  }, [s.pillars]);
  const activeCat = cats.some((c) => c.id === cat) ? cat : 'all';
  const shownPillars = activeCat === 'all' ? s.pillars : s.pillars.filter((p) => p.category === activeCat);

  return (
    <ScrollView contentContainerStyle={{ paddingTop: topPad, paddingBottom: bottomPad, alignItems: 'center' }} showsVerticalScrollIndicator={false}>
      <View style={{ width: colW }}>
        {/* Creator keeps its headline + structure line; the Market goes straight to content */}
        {kind === 'create' && (
          <>
            <Text style={[styles.surfaceHeadline, { color: th.text }]}>{s.headline}</Text>
            <View style={[styles.structure, { borderColor: th.border, backgroundColor: th.surface }]}>
              <Text style={[styles.structureTxt, { color: th.muted }]}>{s.structureLine}</Text>
            </View>
          </>
        )}

        {/* categories */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingTop: kind === 'market' ? 4 : 16 }}>
          {cats.map((c) => {
            const on = c.id === activeCat;
            return (
              <Pressable key={c.id} onPress={() => { haptic.select(); setCat(c.id); }} style={[styles.pill, { backgroundColor: on ? th.accent : 'transparent', borderColor: on ? 'transparent' : th.border }]}>
                <Text style={[styles.pillTxt, { color: on ? ctaFg : th.muted }]}>{tr(lang, c.label)}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* your ventures in the factory — fresh ones live here until they graduate to the home */}
        {kind === 'market' && th.homeId === 'one01' && ventures.length > 0 && (
          <>
            <View style={styles.sectionHead}>
              <Text style={styles.sectionIcon}>🚀</Text>
              <Text style={[styles.sectionTitle, { color: th.text }]}>{tr(lang, 'Your ventures')}</Text>
              <Text style={[styles.sectionCount, { color: th.muted }]}>({ventures.length})</Text>
            </View>
            <View style={styles.rowsWrap}>
              {ventures.map((v) => {
                const l = VENTURE_LADDER[v.kind] ?? ['Live'];
                const grad = v.status === l[l.length - 1];
                return (
                  <Pressable key={v.id} onPress={() => onOpenVenture?.(v.id)} style={({ pressed }) => [styles.projRow, { backgroundColor: th.surface, borderColor: th.border }, pressed && { opacity: 0.85 }]}>
                    <CreationArt emoji={v.emoji} seed={v.name} size={50} />
                    <View style={styles.flex}>
                      <Text style={[styles.projName, { color: th.text }]} numberOfLines={1}>{grad ? `🦄 ${v.name}` : v.name}</Text>
                      <Text style={[styles.projSub, { color: th.muted }]} numberOfLines={1}>{v.sector} {v.kind}{v.goal > 0 ? ` · ⟡${v.raised.toLocaleString()}/${v.goal.toLocaleString()}` : ''}</Text>
                    </View>
                    <View style={[styles.statusChip, { backgroundColor: th.surface2, borderColor: th.border }]}><Text style={[styles.statusChipTxt, { color: th.text }]}>{v.status}</Text></View>
                  </Pressable>
                );
              })}
            </View>
          </>
        )}

        {/* fresh creator listings — the Creator → Market loop (Market tab only) */}
        {kind === 'market' && <FreshMarket th={th} pid={pid} onBuy={onBuy} onToast={onToast} lang={lang} onGoCreate={onGoCreate} />}

        {/* section header */}
        <View style={styles.sectionHead}>
          <Text style={styles.sectionIcon}>{kind === 'market' ? '🛍️' : '✦'}</Text>
          <Text style={[styles.sectionTitle, { color: th.text }]}>{sectionTitle}</Text>
          <Text style={[styles.sectionCount, { color: th.muted }]}>({shownPillars.length})</Text>
        </View>

        {/* pillars as cards — a Market listing opens its detail page; Creator builds */}
        <View style={[styles.rowsWrap, wide && styles.rowsWrapWide]}>
          {shownPillars.map((p) => {
            const isMarket = kind === 'market';
            const onCta = () => (isMarket ? onOpenMarket(p) : onBuild(p, th.name));
            return (
              <Pressable key={p.id} onPress={isMarket ? () => onOpenMarket(p) : undefined} disabled={!isMarket} style={({ pressed }) => [styles.pillar, wide && styles.projRowWide, { backgroundColor: th.surface, borderColor: th.border }, pressed && isMarket && { opacity: 0.9 }]}>
                <View style={styles.pillarTop}>
                  <View style={[styles.pillarEmoji, { backgroundColor: th.surface2 }]}><Text style={{ fontSize: 20 }}>{p.emoji}</Text></View>
                  <View style={styles.flex}>
                    <Text style={[styles.projName, { color: th.text }]}>{p.title}</Text>
                    <Text style={[styles.projSub, { color: th.muted }]}>{p.tagline}</Text>
                  </View>
                  <Pressable onPress={onCta} style={({ pressed }) => [styles.ctaPill, { backgroundColor: th.accent }, pressed && { opacity: 0.8 }]}><Text style={[styles.ctaPillTxt, { color: ctaFg }]}>{isMarket ? (p.price.replace(/[^0-9]/g, '') ? `${tr(lang, 'Get')} ⟡${parseInt(p.price.replace(/[^0-9]/g, ''), 10)}` : tr(lang, 'Get')) : tr(lang, 'Build')}</Text></Pressable>
                </View>
                <Text style={[styles.pillarDetail, { color: th.muted }]}>{p.detail}</Text>
              </Pressable>
            );
          })}
        </View>

        {kind === 'create' && <CreatorCreations th={th} onToast={onToast} lang={lang} />}
      </View>
    </ScrollView>
  );
}

/* ─────────────────────────────── your creations (Creator earns) ─────────────────────────────── */

function CreatorCreations({ th, onToast, lang }: { th: ShellTheme; onToast: (m: string) => void; lang: Lang }) {
  const creations = useOne01PlatformStore((s) => s.creations);
  const collect = useOne01PlatformStore((s) => s.collectEarnings);
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!creations.length) return;
    const t = setInterval(() => setTick((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, [creations.length]);

  if (!creations.length) return null;
  const ctaFg = th.accent === '#F9D800' ? '#000' : '#fff';

  const doCollect = (c: UserCreation) => {
    const got = collect(c.id);
    if (got > 0) onToast(`Collected +⟡${got} from “${c.title}”`);
    else onToast('Nothing to collect yet');
  };

  return (
    <>
      <View style={styles.sectionHead}>
        <Text style={styles.sectionIcon}>🧱</Text>
        <Text style={[styles.sectionTitle, { color: th.text }]}>{tr(lang, 'Your creations')}</Text>
        <Text style={[styles.sectionCount, { color: th.muted }]}>({creations.length})</Text>
      </View>
      <View style={styles.rowsWrap}>
        {creations.map((c) => {
          const pending = pendingEarnings(c);
          return (
            <View key={c.id} style={[styles.projRow, { backgroundColor: th.surface, borderColor: th.border }]}>
              <View style={[styles.pillarEmoji, { backgroundColor: th.surface2, width: 48, height: 48, borderRadius: 14 }]}><Text style={{ fontSize: 22 }}>{c.emoji}</Text></View>
              <View style={styles.flex}>
                <Text style={[styles.projName, { color: th.text }]} numberOfLines={1}>{c.title}</Text>
                <Text style={[styles.projSub, { color: th.muted }]}>Live on {c.surface} · ⟡{c.rate}/min · earned ⟡{c.collected.toLocaleString()}</Text>
              </View>
              <Pressable onPress={() => doCollect(c)} style={({ pressed }) => [styles.ctaPill, { backgroundColor: pending > 0 ? th.accent : th.surface2 }, pressed && { opacity: 0.8 }]}>
                <Text style={[styles.ctaPillTxt, { color: pending > 0 ? ctaFg : th.muted }]}>{tr(lang, 'Collect')} ⟡{pending}</Text>
              </Pressable>
            </View>
          );
        })}
      </View>
    </>
  );
}

/* ─────────────────────────────── creator chat (chat-style creation studio) ─────────────────────────────── */

type CCPhase = 'home' | 'type' | 'style' | 'rarity' | 'name' | 'confirm' | 'done';
const CC_GREETINGS = ['What do you want to make?', 'Let us create something.', 'Dream it up.', 'Build something new.'];
const CC_ADJ = ['Astral', 'Phantom', 'Neon', 'Golden', 'Shadow', 'Crystal', 'Rogue', 'Vortex', 'Lunar', 'Hyper'];

type CCMsg = { id: string; role: 'ai' | 'you'; text: string };
const ccMid = () => `${Date.now()}_${Math.random().toString(36).slice(2)}`;
const ccArt = (w: string) => (/^[aeiou]/i.test(w.trim()) ? 'an' : 'a');

/** A deterministic hue (0–359) from a string, for creation preview tiles. */
function ccHue(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return h % 360;
}

/** A generated preview tile for a creation: a hashed gradient + the emoji, framed by rarity. */
function CreationArt({ emoji, seed, rarity, size = 46 }: { emoji: string; seed: string; rarity?: string; size?: number }) {
  const h = ccHue(seed);
  const frame = rarity ? RARITY_COLOR[rarity] : undefined;
  return (
    <LinearGradient
      colors={[`hsl(${h}, 68%, 46%)`, `hsl(${(h + 42) % 360}, 66%, 26%)`]}
      start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
      style={{ width: size, height: size, borderRadius: size * 0.28, alignItems: 'center', justifyContent: 'center', borderWidth: frame ? 2 : 0, borderColor: frame }}
    >
      <Text style={{ fontSize: size * 0.46 }}>{emoji}</Text>
    </LinearGradient>
  );
}

/** The guided build chat, shown inside a sheet: choice pills render inline in the
 *  thread (below each message), with a persistent input box at the bottom. Minting costs credits. */
function CreateFlowSheet({ th, pid, surface, initial, seed, onToast, onOpenWallet, onOpenVenture, lang, close, onScroll }: { th: ShellTheme; pid: ProductId; surface: string; initial: Creatable | null; seed: string; onToast: (m: string) => void; onOpenWallet: () => void; onOpenVenture?: (id: string) => void; lang: Lang; close: () => void; onScroll?: (e: import('react-native').NativeSyntheticEvent<import('react-native').NativeScrollEvent>) => void }) {
  const insets = useSafeAreaInsets();
  const isVenture = th.homeId === 'one01';
  const creatables = isVenture ? CREATABLES_ONE01 : CREATABLES[pid];
  const balance = useOne01PlatformStore((s) => s.balance);
  const debit = useOne01PlatformStore((s) => s.debit);
  const publishCreation = useOne01PlatformStore((s) => s.publishCreation);
  const createVenture = useOne01PlatformStore((s) => s.createVenture);
  const ctaFg = th.accent === '#F9D800' ? '#000' : '#fff';

  const [phase, setPhase] = useState<Exclude<CCPhase, 'home'>>(initial ? 'style' : 'type');
  const [sel, setSel] = useState<Creatable | null>(initial);
  const [style, setStyle] = useState('');
  const [rarity, setRarity] = useState<Rarity | null>(null);
  const [name, setName] = useState('');
  const [compose, setCompose] = useState('');
  const [msgs, setMsgs] = useState<CCMsg[]>(
    initial
      ? [{ id: 'u0', role: 'you', text: `Create ${ccArt(initial.noun)} ${initial.noun}` }, { id: 'a0', role: 'ai', text: `Nice — ${ccArt(initial.title)} ${initial.title.toLowerCase()} on ${surface}. ${initial.styleQ}` }]
      : [{ id: 'u0', role: 'you', text: seed || 'Make something' }, { id: 'a0', role: 'ai', text: `Love it. What are we making on ${surface}?` }],
  );
  const [made, setMade] = useState<UserCreation | null>(null);
  const [madeV, setMadeV] = useState<Venture | null>(null);
  const scRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const price = sel ? Math.round(sel.basePrice * (rarity?.mult ?? 1)) : 0;
  const scrollDown = () => setTimeout(() => scRef.current?.scrollToEnd({ animated: true }), 60);
  const push = (role: 'ai' | 'you', text: string) => setMsgs((m) => [...m, { id: ccMid(), role, text }]);

  const begin = (c: Creatable) => {
    setSel(c); setStyle(''); setRarity(null); setName('');
    push('you', `Create ${ccArt(c.noun)} ${c.noun}`); push('ai', `Nice — ${ccArt(c.title)} ${c.title.toLowerCase()} on ${surface}. ${c.styleQ}`);
    setPhase('style'); haptic.select(); scrollDown();
  };
  const pickStyle = (sName: string) => {
    setStyle(sName); push('you', sName);
    if (sel?.hasRarity) { push('ai', 'Love it. Which rarity? Rarer means fewer editions and higher earnings.'); setPhase('rarity'); }
    else { push('ai', `Great. Name your ${sel?.noun} below — or tap Surprise me.`); setPhase('name'); }
    haptic.select(); scrollDown();
  };
  const pickRarity = (r: Rarity) => {
    setRarity(r); push('you', `${r.emoji} ${r.label}`);
    push('ai', `${r.label} — ${r.editions.toLocaleString()} editions. Name it below, or tap Surprise me.`);
    setPhase('name'); haptic.select(); scrollDown();
  };
  const genName = () => `${CC_ADJ[Math.floor(Math.random() * CC_ADJ.length)]} ${style || sel?.title || 'One'}`;
  const genStage = () => (VENTURE_LADDER[sel?.id ?? '']?.[0] ?? 'Live');
  const confirmName = (raw: string) => {
    const nm = raw.trim() || genName();
    setName(nm); setCompose(''); push('you', nm);
    if (isVenture) {
      push('ai', `Ready to launch “${nm}” — ${ccArt(style)} ${style} ${sel?.noun}. Costs ⟡${price}; it starts in your Store at ${genStage()}.`);
    } else {
      const ed = rarity ? ` · ${rarity.editions.toLocaleString()} editions` : '';
      push('ai', `Ready to mint “${nm}”${ed}. Publishing costs ⟡${price} and it lists on the ${surface} Market right away.`);
    }
    setPhase('confirm'); scrollDown();
  };
  const doCreate = () => {
    if (balance < price) { push('ai', 'You are a little short on credits — top up in your Wallet and we will finish here.'); haptic.warning(); scrollDown(); return; }
    if (isVenture) {
      debit(price, `Launched · ${name}`);
      createVenture({ name, emoji: sel!.emoji, kind: sel!.id, sector: style, cost: price });
      const v = useOne01PlatformStore.getState().ventures[0];
      setMadeV(v ?? null);
      push('ai', `🚀 “${name}” is incubating in your Store at ${v?.status ?? genStage()}. Advance its stages to raise and graduate it into the home — or grab a pitch deck.`);
      setPhase('done'); onToast(`Launched “${name}” · −⟡${price}`); haptic.success(); scrollDown();
      return;
    }
    debit(price, `Created · ${name}`);
    publishCreation({ title: name, emoji: sel!.emoji, kind: sel!.id, surface, rarity: rarity?.id, editions: rarity?.editions, rateMult: rarity?.mult });
    const c = useOne01PlatformStore.getState().creations[0];
    setMade(c ?? null);
    push('ai', `✨ “${name}” is live on the ${surface} Market! Earning ⟡${c?.rate ?? ''}/min${rarity ? ` · ${rarity.label}` : ''}. Find it under Mine, your Wallet, or the Market.`);
    setPhase('done'); onToast(`Minted “${name}” · −⟡${price}`); haptic.success(); scrollDown();
  };
  const onSend = () => {
    const text = compose.trim(); if (!text) return; setCompose('');
    if (phase === 'name') { confirmName(text); return; }
    if (phase === 'type') { const h = creatables.find((c) => text.toLowerCase().includes(c.id) || text.toLowerCase().includes(c.noun.toLowerCase())); if (h) { begin(h); return; } }
    else if (phase === 'style' && sel) { const h = sel.styles.find((s) => text.toLowerCase().includes(s.label.toLowerCase())); if (h) { pickStyle(h.label); return; } }
    else if (phase === 'rarity') { const h = RARITIES.find((r) => text.toLowerCase().includes(r.id) || text.toLowerCase().includes(r.label.toLowerCase())); if (h) { pickRarity(h); return; } }
    push('you', text); push('ai', 'Tap one of the options above to keep going.'); scrollDown();
  };

  const placeholder = phase === 'name' ? tr(lang, 'Name it…') : phase === 'confirm' || phase === 'done' ? tr(lang, 'Tap a button above') : tr(lang, 'Pick above, or type…');

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={insets.top + 54}>
      <View style={styles.ccTopRow}>
        <Text style={[styles.ccTopTitle, { color: th.text }]}>✦ {sel ? sel.title : tr(lang, 'Create')}{rarity ? ` · ${rarity.label}` : ''}</Text>
        <View style={styles.flex} />
        <Pressable onPress={close} hitSlop={10} style={[styles.round, { backgroundColor: th.surface }]}><ExitIcon size={13} color={th.text} /></Pressable>
      </View>

      <ScrollView ref={scRef} onScroll={onScroll} scrollEventThrottle={16} style={styles.flex} contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 18, gap: 10 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {msgs.map((m) => (
          <View key={m.id} style={{ alignSelf: m.role === 'you' ? 'flex-end' : 'flex-start', maxWidth: '88%' }}>
            <View style={[styles.ccBubble, m.role === 'you' ? { backgroundColor: th.accent } : { backgroundColor: th.surface, borderColor: th.border, borderWidth: StyleSheet.hairlineWidth }]}>
              <Text style={[styles.ccBubbleTxt, { color: m.role === 'you' ? ctaFg : th.text }]}>{m.text}</Text>
            </View>
          </View>
        ))}

        {/* choice pills — inline, below the message, inside the scroll */}
        {phase === 'type' && (
          <View style={styles.ccPillWrap}>
            {creatables.map((c) => (<Pressable key={c.id} onPress={() => begin(c)} style={[styles.ccPill, { backgroundColor: th.surface, borderColor: th.border }]}><Text style={[styles.ccPillTxt, { color: th.text }]}>{c.emoji} {c.title}</Text></Pressable>))}
          </View>
        )}
        {phase === 'style' && sel && (
          <View style={styles.ccPillWrap}>
            {sel.styles.map((s) => (<Pressable key={s.label} onPress={() => pickStyle(s.label)} style={[styles.ccPill, { backgroundColor: th.surface, borderColor: th.border }]}><Text style={[styles.ccPillTxt, { color: th.text }]}>{s.emoji} {s.label}</Text></Pressable>))}
          </View>
        )}
        {phase === 'rarity' && (
          <View style={styles.ccPillWrap}>
            {RARITIES.map((r) => (<Pressable key={r.id} onPress={() => pickRarity(r)} style={[styles.ccPill, { backgroundColor: th.surface, borderColor: th.border }]}><Text style={[styles.ccPillTxt, { color: th.text }]}>{r.emoji} {r.label} · ⟡{Math.round((sel?.basePrice ?? 0) * r.mult)}</Text></Pressable>))}
          </View>
        )}
        {phase === 'name' && (
          <View style={styles.ccPillWrap}>
            <Pressable onPress={() => confirmName('')} style={[styles.ccPill, { backgroundColor: th.surface, borderColor: th.border }]}><Text style={[styles.ccPillTxt, { color: th.muted }]}>🎲 {tr(lang, 'Surprise me')}</Text></Pressable>
          </View>
        )}
        {phase === 'confirm' && (
          <View style={{ gap: 10, marginTop: 2 }}>
            <Pressable onPress={doCreate} style={({ pressed }) => [styles.ccCreate, { backgroundColor: balance < price ? th.surface2 : th.accent }, pressed && { opacity: 0.85 }]}><Text style={[styles.ccCreateTxt, { color: balance < price ? th.muted : ctaFg }]}>{balance < price ? tr(lang, 'Not enough credits') : `${tr(lang, 'Create')} · ⟡${price}`}</Text></Pressable>
            {balance < price
              ? <Pressable onPress={onOpenWallet} style={styles.ccGhost}><Text style={[styles.ccGhostTxt, { color: th.accent }]}>{tr(lang, 'Top up')} →</Text></Pressable>
              : <Pressable onPress={() => { setPhase(sel?.hasRarity ? 'rarity' : 'style'); push('ai', tr(lang, 'Sure — change it.')); scrollDown(); }} style={styles.ccGhost}><Text style={[styles.ccGhostTxt, { color: th.muted }]}>{tr(lang, 'Change')}</Text></Pressable>}
          </View>
        )}
        {phase === 'done' && made && (
          <View style={{ gap: 10, marginTop: 2 }}>
            <View style={[styles.ccResult, { backgroundColor: th.surface, borderColor: th.accent }]}>
              <CreationArt emoji={made.emoji} seed={made.title} rarity={made.rarity} size={48} />
              <View style={styles.flex}>
                <Text style={[styles.ccCardTitle, { color: th.text }]} numberOfLines={1}>{made.title}</Text>
                <Text style={[styles.ccCardSub, { color: th.muted }]}>{made.rarity ? `${made.rarity} · ${(made.editions ?? 0).toLocaleString()} ed · ` : ''}⟡{made.rate}/min</Text>
              </View>
            </View>
            <Pressable onPress={close} style={({ pressed }) => [styles.ccCreate, { backgroundColor: th.accent }, pressed && { opacity: 0.85 }]}><Text style={[styles.ccCreateTxt, { color: ctaFg }]}>{tr(lang, 'Done')}</Text></Pressable>
          </View>
        )}
        {phase === 'done' && madeV && (
          <View style={{ gap: 10, marginTop: 2 }}>
            <View style={[styles.ccResult, { backgroundColor: th.surface, borderColor: th.accent }]}>
              <CreationArt emoji={madeV.emoji} seed={madeV.name} size={48} />
              <View style={styles.flex}>
                <Text style={[styles.ccCardTitle, { color: th.text }]} numberOfLines={1}>{madeV.name}</Text>
                <Text style={[styles.ccCardSub, { color: th.muted }]}>{madeV.sector} {madeV.kind} · {madeV.status}</Text>
              </View>
            </View>
            <Pressable onPress={() => { const id = madeV.id; close(); onOpenVenture?.(id); }} style={({ pressed }) => [styles.ccCreate, { backgroundColor: th.accent }, pressed && { opacity: 0.85 }]}><Text style={[styles.ccCreateTxt, { color: ctaFg }]}>{tr(lang, 'View venture')}</Text></Pressable>
          </View>
        )}
      </ScrollView>

      {/* persistent input box at the bottom */}
      <View style={[styles.ccDock, { borderTopColor: th.border, paddingHorizontal: 16, paddingBottom: insets.bottom + 10 }]}>
        <View style={[styles.ccInputRow, { backgroundColor: th.surface, borderColor: th.border, marginTop: 0 }]}>
          <TextInput value={compose} onChangeText={setCompose} onSubmitEditing={onSend} placeholder={placeholder} placeholderTextColor={th.muted} returnKeyType="send" style={[styles.ccInput, { color: th.text }]} />
          <Pressable onPress={onSend} disabled={!compose.trim()} style={[styles.ccSend, { backgroundColor: compose.trim() ? th.accent : th.surface2 }]}><Text style={[styles.ccSendTxt, { color: compose.trim() ? ctaFg : th.muted }]}>↑</Text></Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

/** The Create tab: greeting + input and two sections — New (what you can make) and
 *  Mine (your creations). Picking something opens the guided chat in a sheet. */
function CreatorChat({ th, wide, topPad, bottomPad, onToast, onOpenWallet, onOpenVenture, lang }: { th: ShellTheme; wide: boolean; topPad: number; bottomPad: number; onToast: (m: string) => void; onOpenWallet: () => void; onOpenVenture?: (id: string) => void; lang: Lang }) {
  const pid: ProductId = th.homeId === 'one01' ? 'one' : th.homeId;
  const isOne01 = th.homeId === 'one01';
  const creatables = isOne01 ? CREATABLES_ONE01 : CREATABLES[pid];
  const creations = useOne01PlatformStore((s) => s.creations);
  const ventures = useOne01PlatformStore((s) => s.ventures);
  const collect = useOne01PlatformStore((s) => s.collectEarnings);
  const ctaFg = th.accent === '#F9D800' ? '#000' : '#fff';
  const mineCount = isOne01 ? ventures.length : creations.length;

  const [seg, setSeg] = useState<'new' | 'mine'>('new');
  const [draft, setDraft] = useState('');
  const [gi, setGi] = useState(0);
  const [, setTick] = useState(0);
  const [flow, setFlow] = useState<{ initial: Creatable | null; seed: string } | null>(null);
  const [flowKey, setFlowKey] = useState(0);

  useEffect(() => { const t = setInterval(() => setGi((x) => (x + 1) % CC_GREETINGS.length), 3200); return () => clearInterval(t); }, []);
  useEffect(() => { if (seg !== 'mine' || !creations.length) return; const t = setInterval(() => setTick((x) => x + 1), 1000); return () => clearInterval(t); }, [seg, creations.length]);

  const openFlow = (initial: Creatable | null, seed = '') => { haptic.select(); setFlow({ initial, seed }); setFlowKey((k) => k + 1); };
  const startFromText = () => {
    const text = draft.trim(); if (!text) return; setDraft('');
    const hit = creatables.find((c) => text.toLowerCase().includes(c.id) || text.toLowerCase().includes(c.noun.toLowerCase()));
    openFlow(hit ?? null, hit ? '' : text);
  };

  const colW = wide ? CW : undefined;

  return (
    <>
      <ScrollView contentContainerStyle={{ paddingTop: topPad + 10, paddingBottom: bottomPad, alignItems: 'center', paddingHorizontal: 20 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View style={{ width: colW ?? '100%', maxWidth: 560, alignItems: 'center' }}>
          <View style={styles.ccGreetWrap}><Text style={[styles.ccGreet, { color: th.text }]}>{tr(lang, CC_GREETINGS[gi])}</Text></View>
          <View style={[styles.ccInputRow, { backgroundColor: th.surface, borderColor: th.border }]}>
            <TextInput value={draft} onChangeText={setDraft} onSubmitEditing={startFromText} placeholder={tr(lang, 'Describe it, or pick below…')} placeholderTextColor={th.muted} returnKeyType="go" style={[styles.ccInput, { color: th.text }]} />
            <Pressable onPress={startFromText} disabled={!draft.trim()} style={[styles.ccSend, { backgroundColor: draft.trim() ? th.accent : th.surface2 }]}><Text style={[styles.ccSendTxt, { color: draft.trim() ? ctaFg : th.muted }]}>↑</Text></Pressable>
          </View>

          {/* two sections: New | Mine */}
          <View style={[styles.ccSeg, { backgroundColor: th.surface2, borderColor: th.border }]}>
            {(['new', 'mine'] as const).map((k) => (
              <Pressable key={k} onPress={() => setSeg(k)} style={[styles.ccSegBtn, seg === k && { backgroundColor: th.accent }]}>
                <Text style={[styles.ccSegTxt, { color: seg === k ? ctaFg : th.muted }]}>{k === 'new' ? tr(lang, 'New') : `${tr(lang, 'Mine')}${mineCount ? ` · ${mineCount}` : ''}`}</Text>
              </Pressable>
            ))}
          </View>

          {seg === 'new' && (
            <View style={styles.ccSugWrap}>
              {creatables.map((c) => (
                <Pressable key={c.id} onPress={() => openFlow(c)} style={({ pressed }) => [styles.ccCard, { backgroundColor: th.surface, borderColor: th.border }, pressed && { opacity: 0.85 }]}>
                  <View style={[styles.ccCardEmoji, { backgroundColor: th.surface2 }]}><Text style={{ fontSize: 22 }}>{c.emoji}</Text></View>
                  <View style={styles.flex}>
                    <Text style={[styles.ccCardTitle, { color: th.text }]}>{c.title}</Text>
                    <Text style={[styles.ccCardSub, { color: th.muted }]}>{c.hasRarity ? tr(lang, 'Rarity · editions') : tr(lang, 'From')} ⟡{c.basePrice}{c.hasRarity ? '+' : ''}</Text>
                  </View>
                  <Text style={[styles.ccCardPlus, { color: th.accent }]}>＋</Text>
                </Pressable>
              ))}
            </View>
          )}

          {seg === 'mine' && isOne01 && (
            <View style={styles.ccSugWrap}>
              {ventures.length === 0 && <Text style={[styles.ccMineEmpty, { color: th.muted }]}>{tr(lang, 'No ventures yet — launch one above.')}</Text>}
              {ventures.map((v) => (
                <Pressable key={v.id} onPress={() => onOpenVenture?.(v.id)} style={({ pressed }) => [styles.ccCard, { backgroundColor: th.surface, borderColor: th.border }, pressed && { opacity: 0.85 }]}>
                  <CreationArt emoji={v.emoji} seed={v.name} size={46} />
                  <View style={styles.flex}>
                    <Text style={[styles.ccCardTitle, { color: th.text }]} numberOfLines={1}>{v.name}</Text>
                    <Text style={[styles.ccCardSub, { color: th.muted }]} numberOfLines={1}>{v.sector} {v.kind}</Text>
                  </View>
                  <View style={[styles.statusChip, { backgroundColor: th.surface2, borderColor: th.border }]}><Text style={[styles.statusChipTxt, { color: th.text }]}>{v.status}</Text></View>
                </Pressable>
              ))}
            </View>
          )}
          {seg === 'mine' && !isOne01 && (
            <View style={styles.ccSugWrap}>
              {creations.length === 0 && <Text style={[styles.ccMineEmpty, { color: th.muted }]}>{tr(lang, 'Nothing yet — make your first creation above.')}</Text>}
              {creations.map((c) => {
                const pending = pendingEarnings(c);
                return (
                  <View key={c.id} style={[styles.ccCard, { backgroundColor: th.surface, borderColor: th.border }]}>
                    <CreationArt emoji={c.emoji} seed={c.title} rarity={c.rarity} size={46} />
                    <View style={styles.flex}>
                      <Text style={[styles.ccCardTitle, { color: th.text }]} numberOfLines={1}>{c.title}</Text>
                      <Text style={[styles.ccCardSub, { color: th.muted }]} numberOfLines={1}>{c.rarity ? `${c.rarity} · ${(c.editions ?? 0).toLocaleString()} ed · ` : ''}⟡{c.collected.toLocaleString()} {tr(lang, 'earned')}</Text>
                    </View>
                    <Pressable onPress={() => { const got = collect(c.id); if (got > 0) { haptic.success(); onToast(`+⟡${got}`); } }} style={[styles.ccCollect, { backgroundColor: pending > 0 ? th.accent : th.surface2 }]}><Text style={[styles.ccCollectTxt, { color: pending > 0 ? ctaFg : th.muted }]}>{tr(lang, 'Collect')} ⟡{pending}</Text></Pressable>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>

      <SheetWindow visible={!!flow} wide={wide} th={th} onClose={() => setFlow(null)}>
        {(close, onScroll) => (flow ? <CreateFlowSheet key={flowKey} th={th} pid={pid} surface={th.name} initial={flow.initial} seed={flow.seed} onToast={onToast} onOpenWallet={() => { close(); onOpenWallet(); }} onOpenVenture={onOpenVenture} lang={lang} close={close} onScroll={onScroll} /> : null)}
      </SheetWindow>
    </>
  );
}

/* ─────────────────────────────── venture page (ONE01 project) ─────────────────────────────── */

/** A project page for a venture you spun up on ONE01 — stage ladder, funding, and actions. */
function VentureSheet({ ventureId, th, lang, close, onScroll, onToast, onOpenMarket }: { ventureId: string | null; th: ShellTheme; lang: Lang; close: () => void; onScroll?: (e: import('react-native').NativeSyntheticEvent<import('react-native').NativeScrollEvent>) => void; onToast: (m: string) => void; onOpenMarket: () => void }) {
  const insets = useSafeAreaInsets();
  const ventures = useOne01PlatformStore((s) => s.ventures);
  const ventureKits = useOne01PlatformStore((s) => s.ventureKits);
  const advance = useOne01PlatformStore((s) => s.advanceVenture);
  const buyKit = useOne01PlatformStore((s) => s.buyVentureKit);
  const debit = useOne01PlatformStore((s) => s.debit);
  const credit = useOne01PlatformStore((s) => s.credit);
  const v = ventures.find((x) => x.id === ventureId);

  if (!v) return <View style={styles.flex} />;
  const ladder = VENTURE_LADDER[v.kind] ?? ['Live'];
  const stageIdx = Math.max(0, ladder.indexOf(v.status));
  const atEnd = stageIdx >= ladder.length - 1;
  const ctaFg = th.accent === '#F9D800' ? '#000' : '#fff';
  const pct = v.goal > 0 ? Math.min(1, v.raised / v.goal) : (stageIdx + 1) / ladder.length;
  const kindCap = v.kind[0].toUpperCase() + v.kind.slice(1);
  const owned = ventureKits[v.id] ?? [];
  const advanceCost = Math.max(20, Math.round(70 * (stageIdx + 1) * (1 - 0.12 * owned.length)));
  const nextIsFinal = stageIdx + 1 >= ladder.length - 1;
  // graduating returns ~1.6× everything you put in (launch + rounds + kit) — a real return
  const spent = v.spent ?? 0;
  const exitReward = Math.round((spent + advanceCost) * 1.6);
  const doAdvance = () => {
    if (atEnd) return;
    if (!debit(advanceCost, `${v.name} · ${ladder[stageIdx + 1]} round`)) { haptic.warning(); onToast(tr(lang, 'Not enough credits')); return; }
    advance(v.id, advanceCost); haptic.success();
    if (nextIsFinal) { credit(exitReward, `Exit · ${v.name}`); onToast(`🎉 ${v.name} · +⟡${exitReward.toLocaleString()}`); }
    else onToast(`${v.name} → ${ladder[stageIdx + 1]}`);
  };
  const doBuyKit = (k: (typeof VENTURE_KIT)[number]) => {
    if (owned.includes(k.id)) return;
    if (!debit(k.price, `Kit · ${k.title}`)) { haptic.warning(); onToast(tr(lang, 'Not enough credits')); return; }
    buyKit(v.id, k.id, k.boost, k.price); haptic.success(); onToast(v.goal > 0 ? `+⟡${k.boost.toLocaleString()} raised` : `${k.title} ✓`);
  };

  return (
    <View style={styles.flex}>
      <View style={styles.ccTopRow}>
        <Text style={[styles.ccTopTitle, { color: th.text }]}>✦ {kindCap}</Text>
        <View style={styles.flex} />
        <Pressable onPress={close} hitSlop={10} style={[styles.round, { backgroundColor: th.surface }]}><ExitIcon size={13} color={th.text} /></Pressable>
      </View>
      <ScrollView onScroll={onScroll} scrollEventThrottle={16} contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: insets.bottom + 30 }} showsVerticalScrollIndicator={false}>
        <View style={{ alignItems: 'center', gap: 12, marginTop: 6 }}>
          <CreationArt emoji={v.emoji} seed={v.name} size={88} />
          <View style={{ alignItems: 'center', gap: 6 }}>
            <Text style={[styles.vName, { color: th.text }]}>{v.name}</Text>
            <Text style={[styles.ccCardSub, { color: th.muted }]}>{v.sector} {v.kind} · {tr(lang, 'on ONE01')}</Text>
            <View style={[styles.statusChip, { backgroundColor: th.accent, borderColor: th.accent }]}><Text style={[styles.statusChipTxt, { color: ctaFg }]}>{v.status}</Text></View>
          </View>
        </View>

        <Text style={[styles.vSecTitle, { color: th.muted }]}>{tr(lang, 'Stage')}</Text>
        <View style={styles.vStageRow}>
          {ladder.map((st, i) => (
            <View key={st} style={[styles.vStage, i <= stageIdx ? { backgroundColor: th.accent, borderColor: th.accent } : { backgroundColor: th.surface, borderColor: th.border }]}>
              <Text style={[styles.vStageTxt, { color: i <= stageIdx ? ctaFg : th.muted }]}>{st}</Text>
            </View>
          ))}
        </View>

        {v.goal > 0 && (
          <>
            <Text style={[styles.vSecTitle, { color: th.muted }]}>{tr(lang, 'Funding')}</Text>
            <View style={[styles.vBar, { backgroundColor: th.surface2 }]}><View style={[styles.vBarFill, { width: `${Math.round(pct * 100)}%`, backgroundColor: th.accent }]} /></View>
            <Text style={[styles.ccCardSub, { color: th.muted, marginTop: 8 }]}>⟡{v.raised.toLocaleString()} {tr(lang, 'raised of')} ⟡{v.goal.toLocaleString()} ({Math.round(pct * 100)}%)</Text>
          </>
        )}

        <View style={{ marginTop: 22 }}>
          <Pressable onPress={doAdvance} disabled={atEnd} style={({ pressed }) => [styles.ccCreate, { backgroundColor: atEnd ? th.surface2 : th.accent }, pressed && { opacity: 0.85 }]}>
            <Text style={[styles.ccCreateTxt, { color: atEnd ? th.muted : ctaFg }]}>{atEnd ? `🦄 ${tr(lang, 'Graduated')}` : nextIsFinal ? `${tr(lang, 'Graduate')} · ⟡${advanceCost}` : `${tr(lang, 'Advance to')} ${ladder[stageIdx + 1]} · ⟡${advanceCost}`}</Text>
          </Pressable>
          {atEnd
            ? <Text style={[styles.ccCardSub, { color: th.muted, textAlign: 'center', marginTop: 6 }]}>{tr(lang, 'Live in the home')} · {tr(lang, 'Invested')} ⟡{spent.toLocaleString()}</Text>
            : <Text style={[styles.ccCardSub, { color: th.muted, textAlign: 'center', marginTop: 6 }]}>{nextIsFinal ? `${tr(lang, 'Exit pays')} +⟡${exitReward.toLocaleString()}` : `${tr(lang, 'Invested')} ⟡${spent.toLocaleString()}${owned.length > 0 ? ` · ${owned.length} ${tr(lang, 'Kit')}` : ''}`}</Text>}
        </View>

        {/* kit — buy for this venture: adds funding + cheaper rounds */}
        <Text style={[styles.vSecTitle, { color: th.muted }]}>{tr(lang, 'Kit')}</Text>
        <View style={{ gap: 10 }}>
          {VENTURE_KIT.map((k) => {
            const have = owned.includes(k.id);
            return (
              <Pressable key={k.id} disabled={have} onPress={() => doBuyKit(k)} style={({ pressed }) => [styles.ccCard, { backgroundColor: th.surface, borderColor: have ? th.accent : th.border }, pressed && !have && { opacity: 0.85 }]}>
                <View style={[styles.ccCardEmoji, { backgroundColor: th.surface2 }]}><Text style={{ fontSize: 20 }}>{k.emoji}</Text></View>
                <View style={styles.flex}>
                  <Text style={[styles.ccCardTitle, { color: th.text }]}>{k.title}</Text>
                  <Text style={[styles.ccCardSub, { color: th.muted }]}>{v.goal > 0 ? `+⟡${k.boost.toLocaleString()} ${tr(lang, 'raised')}` : tr(lang, 'Helps your venture')}</Text>
                </View>
                {have
                  ? <View style={[styles.statusChip, { backgroundColor: th.surface2, borderColor: th.border }]}><Text style={[styles.statusChipTxt, { color: th.muted }]}>✓ {tr(lang, 'Owned')}</Text></View>
                  : <View style={[styles.getPill, { backgroundColor: th.accent }]}><Text style={[styles.getPillTxt, { color: ctaFg }]}>⟡{k.price}</Text></View>}
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

/* ─────────────────────────────── fresh creator listings (Creator → Market loop) ─────────────────────────────── */

/** Published creations on sale on the Market — your own listings first, then the community's. */
function FreshMarket({ th, pid, onBuy, onToast, lang, onGoCreate }: { th: ShellTheme; pid: ProductId; onBuy: (price: string, title: string, kind: 'market' | 'create') => boolean; onToast: (m: string) => void; lang: Lang; onGoCreate?: () => void }) {
  const creations = useOne01PlatformStore((s) => s.creations);
  const transactions = useOne01PlatformStore((s) => s.transactions);
  const collect = useOne01PlatformStore((s) => s.collectEarnings);
  const mine = useMemo(() => creations.filter((c) => c.surface === th.name), [creations, th.name]);
  const fresh = FRESH_LISTINGS[pid];
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!mine.length) return;
    const t = setInterval(() => setTick((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, [mine.length]);

  const ctaFg = th.accent === '#F9D800' ? '#000' : '#fff';
  const owned = (title: string) => transactions.some((t) => t.label === `Market · ${title}`);

  return (
    <>
      <View style={styles.sectionHead}>
        <Text style={styles.sectionIcon}>🧑‍🎨</Text>
        <Text style={[styles.sectionTitle, { color: th.text }]}>{tr(lang, 'Fresh from creators')}</Text>
        <Text style={[styles.sectionCount, { color: th.muted }]}>({mine.length + fresh.length})</Text>
      </View>
      <View style={styles.rowsWrap}>
        {/* your own published creations, now listed on the Market */}
        {mine.map((c) => {
          const pending = pendingEarnings(c);
          return (
            <View key={c.id} style={[styles.projRow, { backgroundColor: th.surface, borderColor: th.accent }]}>
              <CreationArt emoji={c.emoji} seed={c.title} rarity={c.rarity} size={48} />
              <View style={styles.flex}>
                <View style={styles.row}>
                  <Text style={[styles.projName, { color: th.text }]} numberOfLines={1}>{c.title}</Text>
                  <View style={[styles.youChip, { backgroundColor: th.accent }]}><Text style={[styles.youChipTxt, { color: ctaFg }]}>{tr(lang, 'You')}</Text></View>
                </View>
                <Text style={[styles.projSub, { color: th.muted }]} numberOfLines={1}>{tr(lang, 'Listed · live')} · ⟡{c.collected.toLocaleString()} {tr(lang, 'earned')}</Text>
              </View>
              <Pressable onPress={() => { const got = collect(c.id); onToast(got > 0 ? `+⟡${got}` : tr(lang, 'Nothing to collect yet')); }} style={({ pressed }) => [styles.ctaPill, { backgroundColor: pending > 0 ? th.accent : th.surface2 }, pressed && { opacity: 0.8 }]}>
                <Text style={[styles.ctaPillTxt, { color: pending > 0 ? ctaFg : th.muted }]}>{tr(lang, 'Collect')} ⟡{pending}</Text>
              </Pressable>
            </View>
          );
        })}

        {/* community creations you can buy */}
        {fresh.map((f) => {
          const have = owned(f.title);
          return (
            <View key={f.id} style={[styles.projRow, { backgroundColor: th.surface, borderColor: th.border }]}>
              <CreationArt emoji={f.emoji} seed={f.title} size={48} />
              <View style={styles.flex}>
                <Text style={[styles.projName, { color: th.text }]} numberOfLines={1}>{f.title}</Text>
                <Text style={[styles.projSub, { color: th.muted }]} numberOfLines={1}>{f.byEmoji} {f.by} · {f.tagline}</Text>
              </View>
              <Pressable disabled={have} onPress={() => onBuy(`⟡${f.price}`, f.title, 'market')} style={({ pressed }) => [styles.ctaPill, { backgroundColor: have ? th.surface2 : th.accent }, pressed && !have && { opacity: 0.8 }]}>
                <Text style={[styles.ctaPillTxt, { color: have ? th.muted : ctaFg }]}>{have ? `✓ ${tr(lang, 'Owned')}` : `${tr(lang, 'Get')} ⟡${f.price}`}</Text>
              </Pressable>
            </View>
          );
        })}
      </View>

      {!mine.length && onGoCreate && (
        <Pressable onPress={onGoCreate} style={({ pressed }) => [styles.freshHint, { borderColor: th.border }, pressed && { opacity: 0.7 }]}>
          <Text style={[styles.freshHintTxt, { color: th.muted }]}>{tr(lang, 'Publish in Creator — your work lists here')} ›</Text>
        </Pressable>
      )}
    </>
  );
}

/* ─────────────────────────────── sheets ─────────────────────────────── */

function ProfileMenu({ visible, th, wide, topInset, onClose, onOne01, onCreate, onExit }: { visible: boolean; th: ShellTheme; wide: boolean; topInset: number; onClose: () => void; onOne01: () => void; onCreate: () => void; onExit: () => void }) {
  const items = [
    { label: 'Settings', onPress: onClose },
    { label: 'Legal', onPress: onClose },
    { label: 'Feature Updates', onPress: onClose },
    { label: 'Support', onPress: onClose },
  ];
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={[styles.scrim, wide && styles.scrimWide]} onPress={onClose}>
        <Pressable style={[wide ? styles.dropdown : styles.menu, { backgroundColor: th.surface, borderColor: th.border }, wide && { marginTop: topInset + 66 }]} onPress={() => {}}>
          {!wide && <View style={[styles.avatarLg, { backgroundColor: th.surface2, borderColor: th.accent }]}><UserIcon size={28} color={th.muted} /></View>}
          <Text style={[styles.menuSmall, { color: th.muted }]}>ACCOUNT</Text>
          <View style={[styles.menuRow, { borderColor: th.border }]}>
            <UserIcon size={18} color={th.muted} />
            <Text style={[styles.menuRowTxt, { color: th.text }]}>Nobody</Text>
            <View style={styles.flex} />
            <Text style={{ color: th.accent }}>✓</Text>
          </View>
          <Pressable onPress={onCreate} style={styles.menuRow}><CreateIcon size={18} color={th.muted} /><Text style={[styles.menuRowTxt, { color: th.text }]}>Create</Text></Pressable>
          <View style={[styles.menuDivider, { backgroundColor: th.border }]} />
          {th.homeId !== 'one01' && (
            <Pressable onPress={onOne01} style={styles.menuRow}><Text style={[styles.menuRowTxt, { color: th.text }]}>← ONE01 home</Text></Pressable>
          )}
          {items.map((it) => (
            <Pressable key={it.label} onPress={it.onPress} style={styles.menuRow}><Text style={[styles.menuRowTxt, { color: th.text }]}>{it.label}</Text></Pressable>
          ))}
          <Pressable onPress={onExit} style={styles.menuRow}><Text style={[styles.menuRowTxt, { color: th.muted }]}>Log Out</Text></Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function WalletSheet({ visible, th, onClose }: { visible: boolean; th: ShellTheme; onClose: () => void }) {
  const fg = th.accent === '#F9D800' ? '#000' : '#fff';
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.scrim} onPress={onClose}>
        <Pressable style={[styles.menu, { backgroundColor: th.surface, borderColor: th.border }]} onPress={() => {}}>
          <View style={[styles.walletCard, { backgroundColor: th.accent }]}>
            <Text style={[styles.walletCardLbl, { color: fg }]}>Balance</Text>
            <Text style={[styles.walletCardAmt, { color: fg }]}>$3,500</Text>
          </View>
          <View style={styles.walletRow}>
            <View style={[styles.menuItem, styles.flex, { borderColor: th.border }]}><Text style={[styles.menuItemTxt, { color: th.text, textAlign: 'center' }]}>Deposit</Text></View>
            <View style={[styles.menuItem, styles.flex, { borderColor: th.border }]}><Text style={[styles.menuItemTxt, { color: th.text, textAlign: 'center' }]}>Withdraw</Text></View>
          </View>
          <Text style={[styles.menuSmall, { color: th.muted, textAlign: 'center' }]}>Virtual balance · same identity across every app</Text>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function AppSwitcher({ visible, wide, th, current, onClose, onPick }: { visible: boolean; wide: boolean; th: ShellTheme; current: HomeId; onClose: () => void; onPick: (id: string) => void }) {
  const prog = useRef(new Animated.Value(0)).current;
  const drag = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!visible || wide) return;
    prog.setValue(0); drag.setValue(0);
    Animated.spring(prog, { toValue: 1, useNativeDriver: true, bounciness: 4, speed: 12 }).start();
  }, [visible, wide, prog, drag]);
  const requestClose = (cb: () => void) => Animated.timing(prog, { toValue: 0, duration: 200, useNativeDriver: true }).start(() => cb());

  // drag the glass sheet down to dismiss
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => g.dy > 8 && g.dy > Math.abs(g.dx) * 1.5,
      onPanResponderMove: (_, g) => { if (g.dy > 0) drag.setValue(g.dy); },
      onPanResponderRelease: (_, g) => {
        if (g.dy > 110 || g.vy > 0.8) requestClose(onClose);
        else Animated.spring(drag, { toValue: 0, useNativeDriver: true }).start();
      },
    }),
  ).current;

  if (wide) {
    const rows: { id: HomeId; label: string; mark: MarkId }[] = [
      { id: 'one01', label: 'ONE01', mark: 'one01' },
      { id: 'one', label: 'One', mark: 'one' },
      { id: 'winzi', label: 'Winzi', mark: 'winzi' },
      { id: 'mixstar', label: 'MixStar', mark: 'mixstar' },
    ];
    return (
      <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
        <Pressable style={[styles.scrim, styles.scrimWideLeft]} onPress={onClose}>
          <Pressable style={[styles.appsDropdown, { backgroundColor: th.surface, borderColor: th.border }]} onPress={() => {}}>
            <View style={styles.appsHead}>
              <Text style={[styles.menuSmall, { color: th.muted }]}>APPS</Text>
              <View style={styles.flex} />
              <SettingsIcon size={15} color={th.muted} />
            </View>
            {rows.map((a) => (
              <Pressable key={a.id} onPress={() => onPick(a.id)} style={styles.appsRow}>
                <View style={[styles.appsTile, { backgroundColor: a.mark === 'one01' ? (th.mode === 'dark' ? '#fff' : DARK_TILE) : DARK_TILE }]}>
                  <Mark mark={a.mark} size={22} accent={a.mark === 'one01' ? (th.mode === 'dark' ? '#111318' : '#fff') : markAccent(a.mark)} eye={DARK_TILE} />
                </View>
                <Text style={[styles.appsRowTxt, { color: th.text }]}>{a.label}</Text>
                <View style={styles.flex} />
                {current === a.id ? <Text style={{ color: '#22c55e', fontWeight: '800' }}>✓</Text> : null}
              </Pressable>
            ))}
            <View style={[styles.menuDivider, { backgroundColor: th.border }]} />
            <Pressable onPress={onClose} style={styles.appsRow}><Text style={[styles.appsRowTxt, { color: th.muted }]}>+ Add to favorites</Text></Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    );
  }
  const scrimOpacity = prog.interpolate({ inputRange: [0, 1], outputRange: [0, 0.6] });
  const sheetTy = prog.interpolate({ inputRange: [0, 1], outputRange: [600, 0] });
  const tile = (id: HomeId | string, label: string, mark: MarkId, big = false) => {
    const on = current === id;
    const ring = APP_ACCENT[mark];
    const checkFg = ring === '#F9D800' ? '#000' : '#fff';
    return (
      <Pressable key={id} onPress={() => requestClose(() => onPick(id))} style={styles.switchItem}>
        <View style={[styles.appTile, big && styles.appTileBig, { backgroundColor: mark === 'one01' ? '#fff' : `${ring}22`, borderColor: on ? ring : 'transparent' }]}>
          <Mark mark={mark} size={big ? 40 : 32} accent={mark === 'one01' ? '#111318' : markAccent(mark)} eye={mark === 'one01' ? '#fff' : DARK_TILE} />
          {on && <View style={[styles.switchCheck, { backgroundColor: ring }]}><Text style={[styles.switchCheckTxt, { color: checkFg }]}>✓</Text></View>}
        </View>
        <Text style={[styles.appLabel, on && { color: ring, fontWeight: '800' }]}>{label}</Text>
      </Pressable>
    );
  };
  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={() => requestClose(onClose)}>
      <View style={styles.flex}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => requestClose(onClose)}>
          <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#000', opacity: scrimOpacity }]} pointerEvents="none" />
        </Pressable>
        <View style={styles.switchBottom} pointerEvents="box-none">
          <Animated.View {...pan.panHandlers} style={{ transform: [{ translateY: Animated.add(sheetTy, drag) }] }}>
            <BlurView intensity={48} tint="dark" style={styles.switchSheet}>
              <View style={styles.switchGlass} pointerEvents="none" />
              <View style={styles.switchGrab} />
              <View style={styles.switchHead}>
                <Text style={styles.switchTitle}>Switch app</Text>
                <Pressable onPress={() => requestClose(onClose)} hitSlop={10} style={styles.switchX}><ExitIcon size={15} color="rgba(255,255,255,0.6)" /></Pressable>
              </View>
              <View style={styles.switchHero}>{tile('one01', 'One01', 'one01', true)}</View>
              <Text style={styles.switchSection}>YOUR APPS</Text>
              <View style={styles.switchGrid}>
                {SWITCHER_APPS.map((a) => tile(a.id, a.label, a.mark))}
              </View>
            </BlurView>
          </Animated.View>
        </View>
      </View>
    </Modal>
  );
}

function ExternalModal({ app, onClose }: { app: EcosystemApp | null; onClose: () => void }) {
  return (
    <Modal visible={!!app} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.scrim} onPress={onClose}>
        <Pressable style={[styles.menu, { backgroundColor: '#15161B', borderColor: 'rgba(255,255,255,0.1)' }]} onPress={() => {}}>
          {app && (
            <>
              <View style={[styles.projTile, { backgroundColor: DARK_TILE, alignSelf: 'center', width: 60, height: 60, borderRadius: 16 }]}>
                <Mark mark={app.mark} size={34} accent={markAccent(app.mark)} eye={DARK_TILE} />
              </View>
              <Text style={[styles.menuName, { color: '#fff' }]}>{app.name}</Text>
              <Text style={[styles.menuSmall, { color: 'rgba(255,255,255,0.6)', textAlign: 'center' }]}>{app.tagline} · {app.domain}</Text>
              <Pressable onPress={onClose} style={[styles.menuItem, { borderColor: app.accent }]}><Text style={[styles.menuItemTxt, { color: app.accent, textAlign: 'center' }]}>Got it</Text></Pressable>
            </>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function DetailOverlay({ th, wide, kind, item, topInset, onBack, onPrimary, onManage, onOpenSite, onToast }: { th: ShellTheme; wide: boolean; kind: DetailKind; item: HomeItem; topInset: number; onBack: () => void; onPrimary: () => void; onManage?: (productId: ProductId) => void; onOpenSite?: (productId: ProductId) => void; onToast?: (m: string) => void }) {
  const { height: winH } = useWindowDimensions();
  const sheetTop = topInset + 74;
  const sheetH = winH - sheetTop;
  const ty = useRef(new Animated.Value(sheetH)).current;
  const scrollY = useRef(0);

  useEffect(() => {
    if (wide) return;
    Animated.spring(ty, { toValue: 0, useNativeDriver: true, bounciness: 3, speed: 13 }).start();
  }, [wide, ty]);

  // close = slide the sheet down (the scrim fades with it via interpolation), then unmount
  const close = () => Animated.timing(ty, { toValue: sheetH, duration: 220, useNativeDriver: true }).start(() => onBack());

  // drag to dismiss from anywhere on the card — but only once the content is scrolled to the top
  const grabbed = useRef(false);
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => g.dy > 8 && g.dy > Math.abs(g.dx) * 1.5 && scrollY.current <= 2,
      onPanResponderGrant: () => { grabbed.current = true; },
      onPanResponderMove: (_, g) => { if (g.dy > 0) ty.setValue(g.dy); },
      onPanResponderRelease: (_, g) => {
        if (g.dy > 130 || g.vy > 0.8) close();
        else Animated.spring(ty, { toValue: 0, useNativeDriver: true }).start();
      },
    }),
  ).current;

  // web fallback: over the content ScrollView the native scroll claims vertical drags, so the
  // PanResponder above never grants there. Raw touch handlers bubble regardless — close on a
  // swipe-down that starts at the top, but only when the PanResponder did NOT take over.
  const touch = useRef({ startY: 0, lastY: 0, armed: false });
  const onTouchStart = (e: import('react-native').GestureResponderEvent) => {
    grabbed.current = false;
    const y = e.nativeEvent.pageY ?? 0;
    touch.current = { startY: y, lastY: y, armed: scrollY.current <= 2 };
  };
  const onTouchMove = (e: import('react-native').GestureResponderEvent) => {
    touch.current.lastY = e.nativeEvent.pageY ?? touch.current.lastY;
  };
  const onTouchEnd = () => {
    const dy = touch.current.lastY - touch.current.startY;
    if (!grabbed.current && touch.current.armed && dy > 80 && scrollY.current <= 2) close();
    touch.current.armed = false;
  };

  // desktop: a page below the top nav (which floats above it), not a popup card
  if (wide) {
    return (
      <View style={[StyleSheet.absoluteFill, { backgroundColor: th.bg, paddingTop: topInset + DESKTOP_NAV_H }]}>
        <DetailPage th={th} wide kind={kind} item={item} topPad={20} onBack={onBack} onPrimary={onPrimary} onManage={onManage} onOpenSite={onOpenSite} onToast={onToast} />
      </View>
    );
  }

  const scrimOpacity = ty.interpolate({ inputRange: [0, sheetH], outputRange: [0.42, 0], extrapolate: 'clamp' });

  // mobile: sheet rises from the bottom; the scrim behind FADES (opacity), never slides
  return (
    <View style={StyleSheet.absoluteFill}>
      <Pressable style={StyleSheet.absoluteFill} onPress={close}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#000', opacity: scrimOpacity }]} pointerEvents="none" />
      </Pressable>
      <Animated.View {...pan.panHandlers} onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd} style={[styles.detailSheet, { top: sheetTop, height: sheetH, backgroundColor: th.bg, transform: [{ translateY: ty }] }]}>
        <View style={styles.detailDrag}>
          <View style={[styles.detailGrab, { backgroundColor: th.border }]} />
        </View>
        <DetailPage th={th} kind={kind} item={item} onBack={close} onPrimary={onPrimary} onManage={onManage} onOpenSite={onOpenSite} onToast={onToast} onScroll={(e) => { scrollY.current = e.nativeEvent.contentOffset.y; }} />
      </Animated.View>
    </View>
  );
}

/* ─────────────────────────────── banner sheet ─────────────────────────────── */

function BannerPage({ th, slide, close, onScroll, onCta }: { th: ShellTheme; slide: ShellHero; close: () => void; onScroll?: (e: import('react-native').NativeSyntheticEvent<import('react-native').NativeScrollEvent>) => void; onCta: () => void }) {
  const insets = useSafeAreaInsets();
  const colors: [string, string, string] = th.mode === 'dark'
    ? [th.glow, `${th.glow}CC`, `${th.glow}3A`]
    : ['#DDE3EC', '#DDE3ECCC', '#DDE3EC4D'];
  const ctaFg = th.accent === '#F9D800' ? '#000' : '#fff';
  return (
    <View style={styles.flex}>
      <View style={[styles.header, { paddingTop: 12 }]}>
        <View style={styles.flex} />
        <Pressable onPress={close} hitSlop={10} style={[styles.round, { backgroundColor: th.surface }]}>
          <ExitIcon size={13} color={th.text} />
        </Pressable>
      </View>
      <ScrollView onScroll={onScroll} scrollEventThrottle={16} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: insets.bottom + 30 }}>
        <LinearGradient colors={colors} locations={[0, 0.52, 1]} start={{ x: 0, y: 1 }} end={{ x: 1, y: 0 }} style={styles.bannerHero}>
          {slide.art ? <Text style={styles.bannerArt} allowFontScaling={false}>{slide.art}</Text> : null}
          <View style={styles.bannerBadge}><Text style={styles.bannerBadgeTxt}>{slide.badge}</Text></View>
          <Text style={[styles.bannerHeroTitle, { color: th.text }]}>{slide.title}</Text>
        </LinearGradient>
        <Text style={[styles.bannerPageBody, { color: th.muted }]}>{slide.subtitle}</Text>
        <Pressable onPress={onCta} style={[styles.bannerPageCta, { backgroundColor: th.accent }]}>
          <Text style={[styles.bannerPageCtaTxt, { color: ctaFg }]}>{slide.ctaLabel}</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

/* ─────────────────────────────── search sheet ─────────────────────────────── */

function SearchSheet({ th, homeId, lang, close, onResult }: { th: ShellTheme; homeId: HomeId; lang: Lang; close: () => void; onResult: (r: SearchResult) => void }) {
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState('');
  const pid: ProductId = homeId === 'one01' ? 'one' : homeId;
  const home = HOME[homeId];
  const results = useMemo<SearchResult[]>(() => {
    const term = q.trim().toLowerCase();
    if (!term) return [];
    const out: SearchResult[] = [];
    home.items.forEach((it) => {
      if (it.title.toLowerCase().includes(term) || (it.subtitle ?? '').toLowerCase().includes(term)) out.push({ type: 'item', item: it });
    });
    MARKET[pid].pillars.forEach((p) => {
      if (p.title.toLowerCase().includes(term) || p.tagline.toLowerCase().includes(term)) out.push({ type: 'market', pillar: p });
    });
    return out.slice(0, 30);
  }, [q, home, pid]);

  return (
    <View style={styles.flex}>
      <View style={styles.searchHead}>
        <View style={[styles.searchBox, { backgroundColor: th.surface2, borderColor: th.border }]}>
          <SearchIcon size={17} color={th.muted} />
          <TextInput value={q} onChangeText={setQ} placeholder={`${tr(lang, 'Search')}…`} placeholderTextColor={th.muted} style={[styles.searchInput, { color: th.text }]} autoFocus returnKeyType="search" />
          {q ? <Pressable onPress={() => setQ('')} hitSlop={8}><ExitIcon size={12} color={th.muted} /></Pressable> : null}
        </View>
        <Pressable onPress={close} hitSlop={10}><Text style={[styles.searchCancel, { color: th.accent }]}>{tr(lang, 'Cancel')}</Text></Pressable>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: insets.bottom + 30 }}>
        {!q.trim() ? (
          <Text style={[styles.searchHint, { color: th.muted }]}>{tr(lang, 'Search games, projects, listings…')}</Text>
        ) : results.length === 0 ? (
          <Text style={[styles.searchHint, { color: th.muted }]}>{tr(lang, 'No results')}</Text>
        ) : (
          <View style={{ gap: 10, marginTop: 4 }}>
            {results.map((r, i) => {
              const title = r.type === 'item' ? r.item.title : r.pillar.title;
              const sub = r.type === 'item' ? r.item.subtitle : r.pillar.tagline;
              const emoji = r.type === 'item' ? r.item.emoji : r.pillar.emoji;
              const mark = r.type === 'item' ? r.item.mark : undefined;
              const bg = r.type === 'item' ? r.item.bg : undefined;
              const tag = r.type === 'market' ? tr(lang, 'Market') : tr(lang, home.sectionTitle);
              return (
                <Pressable key={`${r.type}_${i}`} onPress={() => onResult(r)} style={({ pressed }) => [styles.searchRow, { backgroundColor: th.surface, borderColor: th.border }, pressed && { opacity: 0.85 }]}>
                  <LinearGradient colors={bg ?? [DARK_TILE, '#0B0B0D']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.searchTile}>
                    {mark ? <Mark mark={mark} size={24} accent={markAccent(mark)} eye={DARK_TILE} /> : <Text style={{ fontSize: 22 }}>{emoji}</Text>}
                  </LinearGradient>
                  <View style={styles.flex}>
                    <Text style={[styles.projName, { color: th.text }]} numberOfLines={1}>{title}</Text>
                    <Text style={[styles.projSub, { color: th.muted }]} numberOfLines={1}>{sub}</Text>
                  </View>
                  <Text style={[styles.searchTag, { color: th.muted }]}>{tag}</Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

/* ══════════════════════════════════ styles ══════════════════════════════════ */

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  topGlow: { position: 'absolute', top: 0, left: 0, right: 0 },
  toastWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 60 },
  toast: { borderRadius: 999, paddingHorizontal: 18, paddingVertical: 10, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 6 },
  toastTxt: { fontSize: 13.5, fontWeight: '700' },

  /* mobile top bar */
  topBar: { position: 'absolute', top: 0, left: 0, right: 0, paddingBottom: 40 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 12 },
  surfaceHeadline: { fontSize: 24, fontWeight: '800', letterSpacing: -0.3, marginTop: 2 },
  walletBtn: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  walletAmt: { fontSize: 20, fontWeight: '800', fontVariant: ['tabular-nums'] },
  profileBtn: { alignItems: 'center', justifyContent: 'center' },
  rewardsBtn: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  rewardsDot: { position: 'absolute', top: 4, right: 4, width: 9, height: 9, borderRadius: 5, backgroundColor: '#ef4444', borderWidth: 1.5 },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatarImg: { width: 40, height: 40, borderRadius: 20 },
  profileBadge: { position: 'absolute', top: -6, right: -6, minWidth: 21, height: 21, borderRadius: 10.5, borderWidth: 2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, zIndex: 3, backgroundColor: '#FF3B30' },
  profileBadgeTxt: { fontSize: 11, fontWeight: '800', color: '#fff' },
  notifTitle: { fontSize: 20, fontWeight: '800' },
  notifRow: { flexDirection: 'row', alignItems: 'center', gap: 13, borderWidth: StyleSheet.hairlineWidth, borderRadius: 15, padding: 12 },
  notifTile: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  notifRowTitle: { fontSize: 14.5, fontWeight: '700' },
  notifRowBody: { fontSize: 12.5, marginTop: 2 },
  notifTime: { fontSize: 11.5, fontWeight: '600' },
  lvlPill: { marginTop: -9, borderWidth: 2, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 1.5, zIndex: 2 },
  lvlTxt: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.3, fontVariant: ['tabular-nums'] },
  avatarWrap: { alignItems: 'center' },
  avatarRing: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  avBadge: { position: 'absolute', top: -2, right: -2, minWidth: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  avBadgeTxt: { fontSize: 11, fontWeight: '800' },

  /* mobile bottom bar */
  bottomBar: { position: 'absolute', bottom: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 34, paddingTop: 46, paddingHorizontal: 24 },
  floatLogoBar: { position: 'absolute', bottom: 0, left: '50%', marginLeft: -44, width: 88, alignItems: 'center', paddingTop: 46 },
  navBtn: { width: 52, alignItems: 'center' },
  navCenterWrap: { alignItems: 'center' },
  navSpacer: { width: 60 },
  navCenter: { alignItems: 'center', justifyContent: 'center', marginTop: -20 },
  swipePane: { position: 'absolute', top: 0, left: 0, overflow: 'hidden' },
  hiddenPane: { display: 'none' },

  /* desktop nav */
  desktopNav: { position: 'absolute', top: 0, left: 0, right: 0, paddingBottom: 24 },
  desktopRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 40, paddingTop: 8, gap: 34 },
  desktopLogo: { marginRight: 6 },
  navWordmark: { fontSize: 20, fontWeight: '900', letterSpacing: 1 },
  desktopLinks: { flexDirection: 'row', gap: 26 },
  navLink: { fontSize: 15, fontWeight: '600' },

  /* desktop account group — wallet + profile kept close (no pill) */
  navAccount: { flexDirection: 'row', alignItems: 'center', gap: 16, zIndex: 60 },

  /* desktop hover dropdowns */
  navHover: { position: 'relative', zIndex: 60 },
  navDrop: { position: 'absolute', top: '100%', paddingTop: 10, zIndex: 100 },
  navDropLeft: { left: 0 },
  navDropRight: { right: 0 },
  menuPanel: { width: 258, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, padding: 14 },
  menuBal: { fontSize: 26, fontWeight: '800', marginTop: 10 },
  menuHold: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  menuBtn: { flex: 1, flexDirection: 'row', gap: 7, borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, paddingVertical: 10, alignItems: 'center', justifyContent: 'center' },
  menuBtnTxt: { fontSize: 13, fontWeight: '700' },
  menuAcct: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  avatarSm: { width: 28, height: 28, borderRadius: 14, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  menuUpgrade: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  upPill: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  upPillTxt: { fontSize: 11, fontWeight: '800' },
  upBar: { flex: 1, height: 6, borderRadius: 999, overflow: 'hidden' },
  upBarFill: { height: '100%', borderRadius: 999 },
  menuFoot: { flexDirection: 'row', alignItems: 'center', paddingTop: 8 },

  /* horizontal shelf + right-edge fade mask */
  shelf: { position: 'relative' },
  shelfScroll: { overflow: 'visible' },
  shelfFade: { position: 'absolute', top: 0, bottom: 0, right: -18, width: 56 },

  /* concave screen-curve edges */
  curveEdge: { position: 'absolute', top: 0, bottom: 0, width: '15%', maxWidth: 220 },

  /* banner */
  floatOrb: { position: 'absolute', top: 0, left: 0 },
  orbNudge: { position: 'absolute', top: 0, width: 180, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12, paddingVertical: 9, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 4 },
  orbNudgeTxt: { fontSize: 12.5, fontWeight: '700', lineHeight: 17 },
  homePinCats: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 5 },
  drawerUpdates: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, gap: 7, marginBottom: 14 },
  drawerUpdateTxt: { fontSize: 13.5, fontWeight: '600' },
  drawerNews: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 34, paddingRight: 18, marginTop: -16, marginBottom: 10 },
  drawerNewsDot: { width: 6, height: 6, borderRadius: 3 },
  drawerNewsTxt: { fontSize: 12.5, fontWeight: '600', flexShrink: 1 },
  shopCardWrap: { width: 118 },
  shopCard: { width: 118, height: 118, borderRadius: 18, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  shopEmoji: { fontSize: 52 },
  shopPrice: { position: 'absolute', top: 8, right: 8, backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  shopPriceTxt: { color: '#fff', fontSize: 11.5, fontWeight: '800', fontVariant: ['tabular-nums'] },
  shopName: { fontSize: 13.5, fontWeight: '800', marginTop: 8 },
  shopSub: { fontSize: 12, marginTop: 1 },
  worldCard: { borderRadius: 20, marginBottom: 14, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(46,216,167,0.28)' },
  worldCardBg: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 13, paddingHorizontal: 14 },
  worldOrbWrap: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center' },
  worldCardTitle: { fontSize: 16, fontWeight: '800', color: '#ECEEF4', letterSpacing: 0.2 },
  worldCardSub: { fontSize: 12.5, color: '#9FE9D1', marginTop: 2, fontWeight: '500' },
  worldCardArrow: { fontSize: 26, color: '#2ED8A7', fontWeight: '300', marginRight: 2 },
  banner: { height: 186, borderRadius: 22, padding: 20, marginRight: 12, justifyContent: 'space-between', overflow: 'hidden' },
  bannerArt: { position: 'absolute', right: 14, top: 6, fontSize: 82, lineHeight: 96, opacity: 0.97, transform: [{ rotate: '-7deg' }], textShadowColor: 'rgba(0,0,0,0.33)', textShadowOffset: { width: 0, height: 7 }, textShadowRadius: 16 },
  bannerBadge: { alignSelf: 'flex-start', backgroundColor: '#33E17A', borderRadius: 7, paddingHorizontal: 9, paddingVertical: 3 },
  bannerBadgeTxt: { fontSize: 12, fontWeight: '800', color: '#05331c' },
  bannerFooter: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  bannerTitle: { fontSize: 22, fontWeight: '800', letterSpacing: -0.3, lineHeight: 26 },
  bannerSub: { fontSize: 14, marginTop: 6 },
  bannerCta: { backgroundColor: '#fff', borderRadius: 999, paddingHorizontal: 20, paddingVertical: 11 },
  bannerCtaTxt: { fontSize: 14, fontWeight: '700', color: '#111' },
  bannerDots: { flexDirection: 'row', gap: 5, justifyContent: 'center', marginTop: 12 },
  bannerDot: { height: 6, borderRadius: 3 },

  /* search sheet */
  searchHead: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingTop: 10, paddingBottom: 12 },
  searchBox: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 9, borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, paddingHorizontal: 13, height: 44 },
  searchInput: { flex: 1, fontSize: 15.5, fontWeight: '600', paddingVertical: 0 },
  searchCancel: { fontSize: 15, fontWeight: '700' },
  searchHint: { fontSize: 14, lineHeight: 20, marginTop: 24, textAlign: 'center' },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 13, borderWidth: StyleSheet.hairlineWidth, borderRadius: 15, padding: 11 },
  searchTile: { width: 46, height: 46, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  searchTag: { fontSize: 11, fontWeight: '800', letterSpacing: 0.3, textTransform: 'uppercase' },

  /* banner sheet */
  bannerHero: { height: 200, borderRadius: 22, padding: 22, justifyContent: 'space-between', overflow: 'hidden', marginTop: 4 },
  bannerHeroTitle: { fontSize: 26, fontWeight: '800', letterSpacing: -0.4, lineHeight: 30 },
  bannerPageBody: { fontSize: 15, lineHeight: 22, marginTop: 18 },
  bannerPageCta: { borderRadius: 999, paddingVertical: 15, alignItems: 'center', marginTop: 24 },
  bannerPageCtaTxt: { fontSize: 16, fontWeight: '800' },

  /* categories */
  catRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 18 },
  catIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: 15, paddingVertical: 9 },
  pillTxt: { fontSize: 14, fontWeight: '600' },

  /* section */
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 24, marginBottom: 14 },
  sectionIcon: { fontSize: 18 },
  sectionIconBox: { alignItems: 'center', justifyContent: 'center', minWidth: 20 },
  sectionTitle: { fontSize: 18, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.3 },
  sectionCount: { fontSize: 15, fontWeight: '600' },
  sectionArrow: { fontSize: 20, fontWeight: '600' },

  /* project rows */
  rowsWrap: { gap: 12 },
  rowsWrapWide: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  projRow: { flexDirection: 'row', alignItems: 'center', gap: 14, borderWidth: StyleSheet.hairlineWidth, borderRadius: 18, padding: 12 },
  projCol: { gap: 12, width: 300 },
  projColWide: { width: 420 },
  projRowShelf: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, padding: 11, width: '100%' },
  projTileSm: { width: 50, height: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  projRowWide: { width: '48.5%' },
  projTile: { width: 64, height: 64, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  projName: { fontSize: 17, fontWeight: '700' },
  projSub: { fontSize: 13.5, marginTop: 3 },
  ctaPill: { borderRadius: 999, paddingHorizontal: 16, paddingVertical: 9 },
  ctaPillTxt: { fontSize: 13.5, fontWeight: '700' },
  getPill: { borderRadius: 999, paddingHorizontal: 18, paddingVertical: 7 },
  getPillTxt: { fontSize: 13, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.4 },

  /* artwork cards */
  artCard: { width: 168, height: 196, borderRadius: 18, padding: 14, justifyContent: 'space-between', overflow: 'hidden' },
  artEmoji: { fontSize: 54, textAlign: 'center', marginTop: 16 },

  /* game cube — transparent→colour gradient, big centred cut-out art */
  gameCard: { width: 158, height: 182, borderRadius: 22, overflow: 'hidden', justifyContent: 'flex-end', padding: 15, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.06)' },
  gameArt: { position: 'absolute', top: 18, left: 0, right: 0, textAlign: 'center', fontSize: 82, transform: [{ rotate: '-10deg' }], textShadowColor: 'rgba(0,0,0,0.3)', textShadowOffset: { width: 0, height: 8 }, textShadowRadius: 15 },
  gameFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  gameName: { fontSize: 17, fontWeight: '800', color: '#fff', textTransform: 'uppercase', letterSpacing: 0.3 },

  /* show card — wide rectangle, big art backdrop + colour scrim */
  showCard: { width: 272, height: 152, borderRadius: 18, overflow: 'hidden', justifyContent: 'flex-end', padding: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.06)' },
  showArt: { position: 'absolute', right: 8, top: 2, fontSize: 118, textShadowColor: 'rgba(0,0,0,0.3)', textShadowOffset: { width: 0, height: 8 }, textShadowRadius: 16 },
  showFooter: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  showName: { fontSize: 18, fontWeight: '800', color: '#fff' },
  viewersBadge: { position: 'absolute', top: 10, left: 10, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(0,0,0,0.42)', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  viewersTxt: { fontSize: 12, fontWeight: '800', color: '#fff' },
  artMark: { alignItems: 'center', justifyContent: 'center', marginTop: 24 },
  artCta: { backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 999, paddingHorizontal: 11, paddingVertical: 4 },
  artCtaTxt: { fontSize: 11, fontWeight: '800', color: '#fff' },

  /* project cubes (square brand tiles) */
  projCubeWrap: { width: 140 },
  projCube: { width: 140, height: 140, borderRadius: 28, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  projCubeCta: { position: 'absolute', bottom: 10, right: 10, backgroundColor: 'rgba(0,0,0,0.34)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  projCubeName: { fontSize: 15, fontWeight: '800', marginTop: 9 },
  projCubeSub: { fontSize: 12, marginTop: 1 },
  artFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  artTitle: { fontSize: 16, fontWeight: '800', color: '#fff', textTransform: 'uppercase', letterSpacing: 0.3 },
  artMetric: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  artDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#4ade80' },
  artMetricTxt: { fontSize: 12, fontWeight: '700', color: 'rgba(255,255,255,0.85)' },
  liveBadge: { position: 'absolute', top: 10, right: 10, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(0,0,0,0.4)', borderRadius: 7, paddingHorizontal: 7, paddingVertical: 3, zIndex: 2 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#22c55e' },
  liveTxt: { fontSize: 11, fontWeight: '800', color: '#fff' },

  /* drawers: people */
  personCard: { width: 108, borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, padding: 12, alignItems: 'center', gap: 4 },
  personAv: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  personName: { fontSize: 14, fontWeight: '800' },
  personMeta: { fontSize: 11.5, fontWeight: '600' },

  /* drawers: events */
  eventCard: { width: 190, height: 116, borderRadius: 18, padding: 14, justifyContent: 'space-between', overflow: 'hidden' },
  eventEmoji: { fontSize: 30 },
  eventTitle: { fontSize: 15, fontWeight: '800', color: '#fff' },
  eventMeta: { fontSize: 12, fontWeight: '600', color: 'rgba(255,255,255,0.82)', marginTop: 2 },

  /* drawers: stats */
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  statTile: { width: '48%', borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, padding: 14, gap: 3 },
  statTileWide: { width: '23.5%' },
  statBig: { fontSize: 22, fontWeight: '800', fontVariant: ['tabular-nums'] },
  statLabel: { fontSize: 12, fontWeight: '600' },
  statDelta: { fontSize: 12, fontWeight: '800', marginTop: 2 },

  /* drawers: live feed (now folded under Stats) */
  statFeedHead: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 18, marginBottom: 10 },
  statFeedTitle: { fontSize: 12.5, fontWeight: '800', letterSpacing: 0.4, textTransform: 'uppercase' },
  feedPill: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: StyleSheet.hairlineWidth, borderRadius: 13, paddingHorizontal: 14, paddingVertical: 11 },
  feedDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#22c55e' },
  feedTxt: { fontSize: 13.5, fontWeight: '600' },
  feedTime: { fontSize: 11.5, fontWeight: '600', fontVariant: ['tabular-nums'] },

  /* drawer header (shelf) — more space above each */
  drawerHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 42, marginBottom: 16 },
  drawerHeadIcon: { width: 26, alignItems: 'center', justifyContent: 'center' },

  /* drawer detail (focused page / sheet) */
  corner: { position: 'absolute', zIndex: 5, width: 42, height: 42, borderRadius: 21, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  chev: { fontSize: 28, fontWeight: '400', lineHeight: 30 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingTop: 10, paddingBottom: 6 },
  round: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  xmark: { fontSize: 17, fontWeight: '600' },
  drawerHeader: { paddingHorizontal: 18, paddingBottom: 14, alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth },
  drawerHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 10, width: '100%' },
  drawerBody: { width: '100%', paddingHorizontal: 18 },
  drawerTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6, marginBottom: 18 },
  drawerBigTitle: { fontSize: 24, fontWeight: '800', letterSpacing: -0.3 },
  drawerList: { gap: 10 },
  drawerRow: { flexDirection: 'row', alignItems: 'center', gap: 14, borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, padding: 12 },
  drawerAv: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  drawerEventCard: { borderRadius: 18, padding: 16, height: 118, justifyContent: 'space-between', overflow: 'hidden' },
  drawerCardGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  drawerCardWrap: { width: '48%' },
  drawerCardWrapWide: { width: '31.5%' },
  drawerArtCard: { width: '100%', height: 180, borderRadius: 18, padding: 14, justifyContent: 'space-between', overflow: 'hidden' },
  drawerCatRow: { gap: 8, paddingBottom: 14, paddingLeft: 18, paddingRight: 10 },
  drawerCatOuter: { flexDirection: 'row', alignItems: 'center' },
  drawerCatSearch: { marginLeft: 18, marginRight: 8 },
  drawerCatScroll: { gap: 8, paddingRight: 14, alignItems: 'center' },
  // bottom filter bar (quick-sort dock)
  drawerFilterWrap: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 26 },
  drawerFilterRow: { gap: 8, paddingHorizontal: 18, alignItems: 'center' },
  filterChip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: StyleSheet.hairlineWidth, borderRadius: 999, paddingHorizontal: 14, height: 36 },
  filterChipTxt: { fontSize: 13.5, fontWeight: '700' },
  // person profile sheet
  personAvatar: { width: 96, height: 96, borderRadius: 30, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
  personStats: { flexDirection: 'row', borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, marginTop: 20 },
  personStat: { flex: 1, alignItems: 'center', paddingVertical: 14, gap: 3 },
  personStatV: { fontSize: 17, fontWeight: '800' },
  personStatL: { fontSize: 11.5, fontWeight: '600' },
  personBtn: { flex: 1, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  personBtnTxt: { fontSize: 15, fontWeight: '800' },
  drawerGameCard: { width: '100%', height: 180, borderRadius: 18, overflow: 'hidden', justifyContent: 'flex-end', padding: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.06)' },
  drawerGameArt: { position: 'absolute', top: 14, left: 0, right: 0, textAlign: 'center', fontSize: 76, transform: [{ rotate: '-10deg' }], textShadowColor: 'rgba(0,0,0,0.3)', textShadowOffset: { width: 0, height: 8 }, textShadowRadius: 15 },
  drawerShowCard: { width: '100%', height: 150, borderRadius: 18, overflow: 'hidden', justifyContent: 'flex-end', padding: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.06)' },
  drawerShowArt: { position: 'absolute', right: 2, top: 2, fontSize: 100, textShadowColor: 'rgba(0,0,0,0.3)', textShadowOffset: { width: 0, height: 8 }, textShadowRadius: 16 },

  /* surface view */
  surfaceHead: { fontSize: 22, fontWeight: '800' },
  surfaceSub: { fontSize: 14, lineHeight: 20 },
  structure: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, padding: 14, marginTop: 12 },
  structureTxt: { fontSize: 13, lineHeight: 19, fontStyle: 'italic' },
  pillar: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, padding: 14, gap: 10 },
  pillarTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pillarEmoji: { width: 42, height: 42, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  pillarDetail: { fontSize: 13, lineHeight: 19 },
  price: { borderRadius: 999, paddingHorizontal: 11, paddingVertical: 5 },
  priceTxt: { fontSize: 13, fontWeight: '700' },

  /* fresh creator listings */
  youChip: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, marginLeft: 8 },
  youChipTxt: { fontSize: 10.5, fontWeight: '800' },
  freshHint: { borderWidth: StyleSheet.hairlineWidth, borderStyle: 'dashed', borderRadius: 14, paddingVertical: 12, alignItems: 'center', marginTop: 10 },
  freshHintTxt: { fontSize: 13, fontWeight: '600' },

  /* creator chat (studio) */
  ccMark: { width: 58, height: 58, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  ccGreetWrap: { height: 92, justifyContent: 'center', alignItems: 'center', marginTop: 8, marginBottom: 22 },
  ccGreet: { fontSize: 26, lineHeight: 33, fontWeight: '800', textAlign: 'center' },
  ccInputRow: { flexDirection: 'row', alignItems: 'center', borderWidth: StyleSheet.hairlineWidth, borderRadius: 18, paddingLeft: 16, paddingRight: 6, paddingVertical: 6, width: '100%', marginTop: 4 },
  ccInput: { flex: 1, fontSize: 15.5, paddingVertical: 8 },
  ccSend: { width: 38, height: 38, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  ccSendTxt: { fontSize: 18, fontWeight: '800' },
  ccSugLabel: { fontSize: 12.5, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6, alignSelf: 'flex-start', marginTop: 26, marginBottom: 12 },
  ccSugWrap: { width: '100%', gap: 10 },
  ccCard: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, padding: 12 },
  ccCardEmoji: { width: 46, height: 46, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  ccCardTitle: { fontSize: 15.5, fontWeight: '700' },
  ccCardSub: { fontSize: 12.5, marginTop: 2 },
  ccCardPlus: { fontSize: 20, fontWeight: '700' },
  ccTopRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingBottom: 8 },
  ccTopTitle: { fontSize: 17, fontWeight: '800' },
  ccBubble: { borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10 },
  ccBubbleTxt: { fontSize: 15, lineHeight: 21 },
  ccResult: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 16, padding: 12, marginTop: 4 },
  ccDock: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12 },
  ccPillWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  ccPill: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 10 },
  ccPillTxt: { fontSize: 14, fontWeight: '600' },
  ccNameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  ccCreate: { borderRadius: 999, paddingVertical: 15, alignItems: 'center' },
  ccCreateTxt: { fontSize: 15.5, fontWeight: '800' },
  ccGhost: { alignItems: 'center', paddingVertical: 4 },
  ccGhostTxt: { fontSize: 13.5, fontWeight: '700' },
  statusChip: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 999, paddingHorizontal: 11, paddingVertical: 6 },
  statusChipTxt: { fontSize: 12.5, fontWeight: '800' },
  vName: { fontSize: 22, fontWeight: '800' },
  vSecTitle: { fontSize: 13, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 24, marginBottom: 12 },
  vStageRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  vStage: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  vStageTxt: { fontSize: 12.5, fontWeight: '700' },
  vBar: { height: 12, borderRadius: 999, overflow: 'hidden', marginTop: 4 },
  vBarFill: { height: '100%', borderRadius: 999 },
  ccSeg: { flexDirection: 'row', borderWidth: StyleSheet.hairlineWidth, borderRadius: 999, padding: 3, marginTop: 24, marginBottom: 14, alignSelf: 'stretch' },
  ccSegBtn: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 999 },
  ccSegTxt: { fontSize: 13.5, fontWeight: '700' },
  ccMineEmpty: { fontSize: 14, textAlign: 'center', paddingVertical: 24 },
  ccCollect: { borderRadius: 999, paddingHorizontal: 13, paddingVertical: 8 },
  ccCollectTxt: { fontSize: 12.5, fontWeight: '800' },

  /* sheets */
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center', padding: 26 },
  scrimWide: { alignItems: 'flex-end', justifyContent: 'flex-start', paddingHorizontal: 40 },
  scrimWideLeft: { alignItems: 'flex-start', justifyContent: 'flex-start', paddingLeft: 40, paddingTop: 58, backgroundColor: 'transparent' },

  /* detail overlay */
  detailScrim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  detailCard: { width: '100%', maxWidth: 560, height: '86%', borderRadius: 24, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  detailSheet: { position: 'absolute', left: 0, right: 0, borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: 'hidden' },
  detailDrag: { paddingTop: 10, paddingBottom: 4, alignItems: 'center' },
  detailGrab: { width: 44, height: 5, borderRadius: 3, alignSelf: 'center' },

  /* desktop apps dropdown */
  appsDropdown: { width: 248, borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, padding: 10, gap: 2 },
  appsHead: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingTop: 4, paddingBottom: 8 },
  appsRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9, paddingHorizontal: 8, borderRadius: 11 },
  appsTile: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  appsRowTxt: { fontSize: 15, fontWeight: '700' },
  menu: { width: '100%', maxWidth: 360, borderWidth: StyleSheet.hairlineWidth, borderRadius: 22, padding: 18, gap: 8 },
  dropdown: { width: 240, borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, padding: 12, gap: 2 },
  avatarLg: { width: 60, height: 60, borderRadius: 30, borderWidth: 2, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginBottom: 4 },
  menuSmall: { fontSize: 11, fontWeight: '700', letterSpacing: 0.6, paddingHorizontal: 6, paddingTop: 4 },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, paddingHorizontal: 8, borderRadius: 10 },
  menuRowTxt: { fontSize: 15, fontWeight: '600' },
  menuDivider: { height: StyleSheet.hairlineWidth, marginVertical: 4 },
  menuName: { fontSize: 18, fontWeight: '800', textAlign: 'center', marginTop: 6 },
  menuItem: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 13, paddingVertical: 14, paddingHorizontal: 16, marginTop: 4 },
  menuItemTxt: { fontSize: 15, fontWeight: '700' },
  walletCard: { borderRadius: 18, padding: 20, gap: 4 },
  walletCardLbl: { fontSize: 13, fontWeight: '600' },
  walletCardAmt: { fontSize: 32, fontWeight: '800', fontVariant: ['tabular-nums'] },
  walletRow: { flexDirection: 'row', gap: 10 },

  /* app switcher */
  switchRoot: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)' },
  switchBottom: { flex: 1, justifyContent: 'flex-end' },
  switchSheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 12, paddingBottom: 40, paddingHorizontal: 24, alignItems: 'center', overflow: 'hidden' },
  switchGlass: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(18,18,24,0.42)', borderTopWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.12)' },
  switchGrab: { width: 44, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.3)', marginBottom: 12 },
  switchHead: { flexDirection: 'row', alignItems: 'center', width: '100%', marginBottom: 6 },
  switchTitle: { flex: 1, fontSize: 17, fontWeight: '800', color: '#fff' },
  switchX: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', marginRight: -6 },
  switchHero: { alignItems: 'center', marginBottom: 6 },
  switchSection: { alignSelf: 'flex-start', fontSize: 11.5, fontWeight: '700', letterSpacing: 0.6, color: 'rgba(255,255,255,0.4)', marginTop: 6, marginBottom: 16 },
  switchGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 16, maxWidth: 320 },
  switchItem: { width: 86, alignItems: 'center', gap: 8 },
  appTile: { width: 64, height: 64, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
  appTileBig: { width: 74, height: 74, borderRadius: 20 },
  appLabel: { fontSize: 13, fontWeight: '600', color: 'rgba(255,255,255,0.75)' },
  switchCheck: { position: 'absolute', top: -5, right: -5, width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: '#15161B', alignItems: 'center', justifyContent: 'center' },
  switchCheckTxt: { fontSize: 11, fontWeight: '900' },
  switchCloseTxt: { fontSize: 20, color: 'rgba(255,255,255,0.6)' },
});
