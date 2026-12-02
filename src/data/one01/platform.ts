/**
 * ONE01 platform model — ported from the ONE Platform web app
 * (`Main/one/apps/web/lib/theme.ts`, `one01-surfaces.ts`,
 * `product-shell-content.ts`). Pure data, RN-safe (no web imports), consumed by
 * `screens/mvp/One01Platform.tsx`.
 *
 * ONE01 is the shared layer. Products (ONE / Winzi / MixStar) are apps that live
 * on it — same rails (wallet, identity, Market, Creator), different skin. The
 * hub lists the whole ecosystem; each product opens its own themed shell.
 */

export type ProductId = 'one' | 'winzi' | 'mixstar' | 'xit' | 'sodex';
export type MarkId = 'one' | 'winzi' | 'mixstar' | 'xit' | 'sodex' | 'one01' | 'dargwin';

/** Resolved per-home palette (shared by the shell and detail pages). */
export interface ShellTheme {
  homeId: 'one01' | ProductId;
  mode: 'light' | 'dark';
  mark: MarkId;
  name: string;
  accent: string;
  glow: string;
  bg: string;
  surface: string;
  surface2: string;
  text: string;
  muted: string;
  border: string;
}
export type CategoryId = 'all' | 'business' | 'finance' | 'health' | 'knowledge' | 'leisure';

export interface NavItem {
  icon: string;
  label: string;
  /** Which shell tab this routes to. */
  tab: 'home' | 'market' | 'wallet' | 'creator' | 'profile';
  isCenter?: boolean;
}

export interface ProductCanvas {
  bg: string;
  surface: string;
  surface2: string;
  text: string;
  muted: string;
  border: string;
}

export interface ProductTheme {
  id: ProductId;
  name: string;
  tagline: string;
  mark: MarkId;
  accent: string;
  accentFg: string;
  secondaryAccent: string;
  canvas: ProductCanvas;
  nav: NavItem[];
  features: {
    battles: boolean;
    characters: boolean;
    processes: boolean;
    betting: boolean;
    crypto: boolean;
    fiat: boolean;
  };
}

export const PRODUCTS: Record<ProductId, ProductTheme> = {
  one: {
    id: 'one',
    name: 'ONE',
    tagline: 'ONE01 hub — market, creator & wallet in one place',
    mark: 'one',
    accent: '#10B981',
    accentFg: '#000000',
    secondaryAccent: '#6366F1',
    canvas: { bg: '#0A0C0B', surface: '#14171A', surface2: '#1C2024', text: '#F3F6F4', muted: '#9BA6A1', border: '#242A28' },
    nav: [
      { icon: '◉', label: 'Home', tab: 'home' },
      { icon: '◈', label: 'Market', tab: 'market' },
      { icon: '◎', label: '', tab: 'wallet', isCenter: true },
      { icon: '✦', label: 'Creator', tab: 'creator' },
      { icon: '👤', label: 'Profile', tab: 'profile' },
    ],
    features: { battles: false, characters: false, processes: true, betting: false, crypto: false, fiat: true },
  },
  winzi: {
    id: 'winzi',
    name: 'Winzi',
    tagline: 'Skill games on ONE01 — ranked play & wallet',
    mark: 'winzi',
    accent: '#F9D800',
    accentFg: '#000000',
    secondaryAccent: '#8B5CF6',
    canvas: { bg: '#121006', surface: '#1D1A0C', surface2: '#272212', text: '#F8F5E8', muted: '#B3AA86', border: '#2E2914' },
    nav: [
      { icon: '🎮', label: 'Home', tab: 'home' },
      { icon: '🛒', label: 'Market', tab: 'market' },
      { icon: '👑', label: '', tab: 'wallet', isCenter: true },
      { icon: '🏆', label: 'Ranks', tab: 'creator' },
      { icon: '👤', label: 'Profile', tab: 'profile' },
    ],
    features: { battles: true, characters: false, processes: false, betting: true, crypto: true, fiat: false },
  },
  mixstar: {
    id: 'mixstar',
    name: 'MixStar',
    tagline: 'Interactive seasons on ONE01 — vote, bet, watch',
    mark: 'mixstar',
    accent: '#8B5CF6',
    accentFg: '#ffffff',
    secondaryAccent: '#EC4899',
    canvas: { bg: '#0F0A1C', surface: '#191130', surface2: '#221842', text: '#F3EEFB', muted: '#A99BC4', border: '#2A1F4A' },
    nav: [
      { icon: '📺', label: 'Home', tab: 'home' },
      { icon: '🎲', label: 'Market', tab: 'market' },
      { icon: '✦', label: '', tab: 'wallet', isCenter: true },
      { icon: '🗳️', label: 'Vote', tab: 'creator' },
      { icon: '👤', label: 'Profile', tab: 'profile' },
    ],
    features: { battles: false, characters: true, processes: false, betting: true, crypto: true, fiat: true },
  },
  xit: {
    id: 'xit',
    name: 'Xit',
    tagline: 'News-driven meme-coin terminal on ONE01 — trade trends, hedged & organized',
    mark: 'xit',
    accent: '#1FAE69',
    accentFg: '#F3FBF6',
    secondaryAccent: '#16A34A',
    canvas: { bg: '#06120C', surface: '#0E2016', surface2: '#153021', text: '#E7F7EC', muted: '#7FA98C', border: '#1C3A28' },
    nav: [
      { icon: '🪙', label: 'Home', tab: 'home' },
      { icon: '📊', label: 'Market', tab: 'market' },
      { icon: '💠', label: '', tab: 'wallet', isCenter: true },
      { icon: '🔥', label: 'Launch', tab: 'creator' },
      { icon: '👤', label: 'Profile', tab: 'profile' },
    ],
    features: { battles: false, characters: false, processes: false, betting: true, crypto: true, fiat: true },
  },
  sodex: {
    id: 'sodex',
    name: 'Sodex',
    tagline: 'Learn & teach — knowledge by people and eras, for value, on ONE01',
    mark: 'sodex',
    accent: '#C9A24E',
    accentFg: '#160F02',
    secondaryAccent: '#818CF8',
    canvas: { bg: '#0C0B14', surface: '#17161F', surface2: '#201E2C', text: '#F1EFF7', muted: '#9A95AD', border: '#2A2740' },
    nav: [
      { icon: '📚', label: 'Home', tab: 'home' },
      { icon: '🛒', label: 'Market', tab: 'market' },
      { icon: '✦', label: '', tab: 'wallet', isCenter: true },
      { icon: '🎓', label: 'Teach', tab: 'creator' },
      { icon: '👤', label: 'Profile', tab: 'profile' },
    ],
    features: { battles: false, characters: false, processes: true, betting: false, crypto: false, fiat: true },
  },
};

export const PRODUCT_ORDER: ProductId[] = ['one', 'winzi', 'mixstar', 'xit', 'sodex'];

/** Level + progress-to-next level, derived from activity (wallet tx count) so the
 *  profile ring actually fills as you use the app. Deterministic, no extra state. */
export const XP_PER_LEVEL = 500;
export function levelFor(txCount: number): { level: number; progress: number } {
  const xp = txCount * 65; // new accounts start at Level 1 and climb with activity
  return { level: 1 + Math.floor(xp / XP_PER_LEVEL), progress: (xp % XP_PER_LEVEL) / XP_PER_LEVEL };
}

/* ───────────────────────────── Featured slides (per product) ───────────────────────────── */

export interface ShellHero {
  badge: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  /** cut-out art that floats on the transparent side of the banner */
  art?: string;
}

export const FEATURED_SLIDES: Record<string, ShellHero[]> = {
  one01: [
    { badge: 'ONE01', title: 'Open digital square for makers & fans', subtitle: 'ONE01 is the shared layer: brands, landing pages, and live products meet in one automated marketplace — produce, list, and spend without splitting your stack.', ctaLabel: 'Explore Market', art: '🏛️' },
    { badge: 'News', title: 'Faster settlement on fiat rails', subtitle: 'Deposits and withdrawals clear with fewer steps. Wallet limits and corridors apply per product on the same ONE01 identity.', ctaLabel: 'Open wallet', art: '⚡' },
    { badge: 'Featured', title: 'Creator — publish in one flow', subtitle: 'Ship drops and workflows from ONE; reach audiences across apps born on ONE01. Early access for verified accounts.', ctaLabel: 'Try Creator', art: '🎨' },
  ],
  one: [
    { badge: 'ONE', title: 'ONE — your representative', subtitle: 'ONE speaks for you and shares only what a process needs. Start a request and let it handle the back-and-forth with providers.', ctaLabel: 'Start a process', art: '◉' },
    { badge: 'News', title: 'Selective disclosure, on by default', subtitle: 'Decide what each provider sees — open, ask, or private per field. ONE keeps the rest to itself.', ctaLabel: 'What ONE knows', art: '🔒' },
    { badge: 'Featured', title: 'Share a process with a code', subtitle: 'Hand a provider a live case through ONE — they join with a code and see only your open facts.', ctaLabel: 'Open processes', art: '🤝' },
  ],
  winzi: [
    { badge: 'Live', title: 'Winzi — skill matches, real stakes', subtitle: 'Built on ONE01: queue into battles, climb ranks, and cash out to your product wallet with the same rails as the rest of the ecosystem.', ctaLabel: 'Browse battles', art: '🎮' },
    { badge: 'News', title: 'Ranked season reset', subtitle: 'Leaderboards refresh Monday UTC. Placement matches determine your starting tier — play three to lock in.', ctaLabel: 'View ranks', art: '🏅' },
    { badge: 'Featured', title: 'Battle rooms — new pools', subtitle: 'Higher buy-ins this week on duel and bracket formats. Spectate live before you jump in.', ctaLabel: 'Enter lobby', art: '🏆' },
  ],
  mixstar: [
    { badge: 'S1', title: 'MixStar — votes that change the show', subtitle: 'A ONE01 show product: follow contestants, place calls, and watch odds move live as episodes air.', ctaLabel: 'Open market', art: '⭐' },
    { badge: 'News', title: 'Episode 6 — voting closes tonight', subtitle: 'Odds shift after the immunity round. Lock your picks before the window ends in your timezone.', ctaLabel: 'See contestants', art: '🗳️' },
    { badge: 'Featured', title: 'Wildcard drop — limited calls', subtitle: 'Double your vote weight on a single contestant this week. One use per account.', ctaLabel: 'Go to market', art: '🎟️' },
  ],
  xit: [
    { badge: 'Xit', title: 'Trade the news, not the noise', subtitle: 'Meme coins organized by trending topic — politics, animals, tech. Hedged pools, clear rails, on ONE01.', ctaLabel: 'Browse tokens', art: '🪙' },
    { badge: 'Trending', title: 'FORTNITE INFINITE is live', subtitle: 'Yesterday’s new-season announcement already pushed the coin past $614K market cap.', ctaLabel: 'Open token', art: '♾️' },
    { badge: 'News', title: 'JACKET hit $1M on the comeback', subtitle: 'The NVIDIA CEO is back — the famous-jacket coin ran to a million. Catch the next headline first.', ctaLabel: 'See movers', art: '🧥' },
  ],
  sodex: [
    { badge: 'Sodex', title: 'Learn and teach what matters', subtitle: 'Knowledge organized by people and eras — interpretation, chidushim, and sources. Earn by teaching.', ctaLabel: 'Browse topics', art: '📚' },
    { badge: 'Featured', title: 'Abraham — the first seeker', subtitle: 'A living card: commentary, novel insights, and sources, added and debated by the community.', ctaLabel: 'Open card', art: '✡️' },
    { badge: 'Live', title: 'Teach a class, get paid', subtitle: 'Open a session on any topic or era. Learners join, you earn — settled on ONE01.', ctaLabel: 'Start teaching', art: '🎓' },
  ],
};

/* ───────────────────────────── Ecosystem apps (ONE01 hub grid) ───────────────────────────── */

export interface EcosystemApp {
  id: string;
  name: string;
  tagline: string;
  domain: string;
  mark: MarkId;
  /** 'accent' → tinted tile; 'dark' → near-black tile (for marks designed on black). */
  tile: 'accent' | 'dark';
  accent: string;
  cta: string;
  /** Opens a product shell in-app when set; otherwise an external product. */
  product?: ProductId;
}

export const ECOSYSTEM_APPS: EcosystemApp[] = [
  { id: 'winzi', name: 'Winzi', tagline: 'Skill games on ONE01', domain: 'winzi.one', mark: 'winzi', tile: 'dark', accent: '#F9D800', cta: 'Play', product: 'winzi' },
  { id: 'mixstar', name: 'MixStar TV', tagline: 'Reality seasons on ONE01', domain: 'mixstar.one', mark: 'mixstar', tile: 'dark', accent: '#8B5CF6', cta: 'Watch', product: 'mixstar' },
  { id: 'xit', name: 'Xit', tagline: 'News & trends coins', domain: 'xit.one', mark: 'xit', tile: 'dark', accent: '#48FC84', cta: 'Open' },
  { id: 'sodex', name: 'Sodex', tagline: 'Spiritual intelligence', domain: 'sodex.one', mark: 'sodex', tile: 'dark', accent: '#D4D4D4', cta: 'Open' },
  { id: 'market', name: 'ONE Market', tagline: 'Liquidity across ONE01 apps', domain: 'one.market', mark: 'one01', tile: 'accent', accent: '#CA8A04', cta: 'Trade', product: 'one' },
  { id: 'creator', name: 'ONE Creator', tagline: 'Publish into the ONE01 graph', domain: 'creator.one', mark: 'one01', tile: 'accent', accent: '#9333EA', cta: 'Create', product: 'one' },
];

/* ───────────────────────────── Category filter chips ───────────────────────────── */

export const CATEGORY_FILTERS: { id: CategoryId; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'business', label: 'Business' },
  { id: 'finance', label: 'Finance' },
  { id: 'health', label: 'Health' },
  { id: 'knowledge', label: 'Knowledge' },
  { id: 'leisure', label: 'Leisure' },
];

/* ───────────────────────────── Market / Creator surfaces ───────────────────────────── */

export interface SurfacePillar {
  id: string;
  title: string;
  emoji: string;
  tagline: string;
  detail: string;
  category: CategoryId;
  price: string;
}

export interface MarketSurface {
  headline: string;
  subtitle: string;
  structureLine: string;
  pillars: SurfacePillar[];
}

export interface CreatorSurface {
  headline: string;
  subtitle: string;
  structureLine: string;
  title: string;
  pillars: SurfacePillar[];
}

export const MARKET: Record<ProductId, MarketSurface> = {
  one: {
    headline: 'Market on ONE01',
    subtitle: 'Acquire listings, services, and capacity — same settlement and identity as every other app on the platform.',
    structureLine: 'Market = buy. Creator = build. Both sit on ONE01 rails.',
    pillars: [
      { id: 'listings', title: 'Listings & SKUs', emoji: '◈', tagline: 'Digital goods, templates, and packs.', detail: 'Protocol packs, workflow templates, agent presets, and third-party services published into the ONE01 graph.', category: 'business', price: '◎ 40' },
      { id: 'services', title: 'Org & agent time', emoji: '◇', tagline: 'Book human or automated capacity.', detail: 'Blocks from verified organizations and agents — onboarding, compliance checks, or scripted automations.', category: 'business', price: '◎ 120' },
      { id: 'liquidity', title: 'Liquidity & credits', emoji: '◆', tagline: 'Top up product-specific balance.', detail: 'Move value into this product wallet to spend across Market odds, Creator publishes, and in-flow charges.', category: 'finance', price: '◎ —' },
      { id: 'data', title: 'Signals & feeds', emoji: '⬡', tagline: 'Data products and webhooks.', detail: 'Curated feeds, analytics slices, and webhook bundles for builders wiring agents on top of ONE01.', category: 'knowledge', price: '◎ 25' },
    ],
  },
  winzi: {
    headline: 'Winzi Market',
    subtitle: 'Everything you buy to play harder — still settled on ONE01, same Market pattern as ONE and MixStar.',
    structureLine: 'Market acquires assets; Studio authors new ones. Winzi focuses on play.',
    pillars: [
      { id: 'maps', title: 'Maps & arenas', emoji: '🗺️', tagline: 'Community maps and room layouts.', detail: 'Licensed or community-built maps, seasonal arenas, and featured playlists you drop into matchmaking.', category: 'leisure', price: '◎ 15' },
      { id: 'skins', title: 'Skins & cosmetics', emoji: '🎨', tagline: 'Visual identity for your profile.', detail: 'Character skins, weapon wraps, and profile flair — tradable or minted editions where applicable.', category: 'leisure', price: '◎ 30' },
      { id: 'modes', title: 'Modes & mutators', emoji: '⚙️', tagline: 'Rulesets and modifiers.', detail: 'Official or creator-authored game mutators: low-gravity weeks, draft rules, or ranked twists.', category: 'leisure', price: '◎ 10' },
      { id: 'tickets', title: 'Tournament tickets', emoji: '🏆', tagline: 'Entry and season passes.', detail: 'Paid brackets, league passes, and spectator bundles — pooled prizes settle through your Winzi wallet.', category: 'finance', price: '◎ 50' },
    ],
  },
  mixstar: {
    headline: 'MixStar Market',
    subtitle: 'Fan economy layer for the show — purchases mirror the same ONE01 Market shell as ONE and Winzi.',
    structureLine: 'Buy boosts and packs here; author formats and promos in Vote.',
    pillars: [
      { id: 'votes', title: 'Vote packs', emoji: '🗳️', tagline: 'Weighted votes and saves.', detail: 'Bundles that increase vote weight, redemption windows, or immunity tokens for specific episodes.', category: 'leisure', price: '◎ 12' },
      { id: 'odds', title: 'Odds & hedges', emoji: '📈', tagline: 'Market-priced calls.', detail: 'Liquidity around contestant outcomes — always labeled, always settled against your MixStar balance.', category: 'finance', price: '◎ —' },
      { id: 'merch', title: 'Digital merch', emoji: '✨', tagline: 'Collectibles and badges.', detail: 'Episode stamps, limited badges, and AR overlays tied to live moments.', category: 'leisure', price: '◎ 20' },
      { id: 'access', title: 'Access passes', emoji: '🎫', tagline: 'Backstage and early cuts.', detail: 'Time-boxed access to bonus scenes, rehearsal feeds, or director-commentary tracks.', category: 'leisure', price: '◎ 35' },
    ],
  },
  xit: {
    headline: 'Xit Market',
    subtitle: 'Tools to trade trends with an edge — signals, alerts, and hedging, settled on ONE01.',
    structureLine: 'Market = buy the edge. Launch = mint a token. Both on ONE01 rails.',
    pillars: [
      { id: 'signals', title: 'News signals', emoji: '📡', tagline: 'Headlines → tokens, in real time.', detail: 'A feed that maps breaking news and trending topics to the tokens most likely to move.', category: 'knowledge', price: '◎ 40' },
      { id: 'alerts', title: 'Price & launch alerts', emoji: '🔔', tagline: 'Never miss a mover.', detail: 'Set thresholds on market cap, volume, or new launches in a topic and get pinged instantly.', category: 'finance', price: '◎ 20' },
      { id: 'hedge', title: 'Hedge pools', emoji: '🛡️', tagline: 'Structured, capped risk.', detail: 'Pre-built hedged baskets per topic so a single rug doesn’t sink the position.', category: 'finance', price: '◎ —' },
      { id: 'bots', title: 'Trading bots', emoji: '🤖', tagline: 'Rules that trade for you.', detail: 'Configure entry/exit rules on a topic; the bot executes against your Xit wallet.', category: 'business', price: '◎ 120' },
    ],
  },
  sodex: {
    headline: 'Sodex Market',
    subtitle: 'Buy what helps you learn — courses, sources, and sessions, on ONE01.',
    structureLine: 'Market = learn. Teach = contribute. Knowledge compounds on ONE01.',
    pillars: [
      { id: 'courses', title: 'Courses & tracks', emoji: '📘', tagline: 'Structured paths by topic.', detail: 'Multi-lesson tracks on a person or era, authored by top teachers, with progress and certificates.', category: 'knowledge', price: '◎ 60' },
      { id: 'sources', title: 'Source packs', emoji: '📜', tagline: 'Curated primary sources.', detail: 'Collected texts, references, and commentary for a card — vetted and cross-linked.', category: 'knowledge', price: '◎ 30' },
      { id: 'sessions', title: 'Live sessions', emoji: '🎓', tagline: 'Join a teacher live.', detail: 'Book a seat in a live class or a 1-on-1 on any topic; settles to the teacher’s wallet.', category: 'knowledge', price: '◎ 25' },
      { id: 'tools', title: 'Study tools', emoji: '🧠', tagline: 'Notes, flashcards, recall.', detail: 'Spaced-repetition decks and note templates that plug into any Sodex card.', category: 'knowledge', price: '◎ 15' },
    ],
  },
};

export const CREATOR: Record<ProductId, CreatorSurface> = {
  one: {
    headline: 'Creator on ONE01',
    subtitle: 'Author the graph: organizations, agents, protocols, and processes — the control plane for how work runs.',
    structureLine: 'ONE Creator is the build surface; ONE Market is where those assets are discovered and purchased.',
    title: 'Creator',
    pillars: [
      { id: 'orgs', title: 'Organizations', emoji: '🏢', tagline: 'Legal and operating entities.', detail: 'Register teams, DAOs, or brands as first-class orgs with roles, treasury hooks, and shared wallets.', category: 'business', price: 'Build' },
      { id: 'agents', title: 'Agents', emoji: '🤖', tagline: 'Automations with guardrails.', detail: 'Deploy AI or scripted agents with scoped permissions: draft protocols, file tasks, or call APIs you approve.', category: 'knowledge', price: 'Build' },
      { id: 'protocols', title: 'Protocols', emoji: '📜', tagline: 'Rules encoded as flows.', detail: 'Turn policies and checklists into executable protocol graphs others can fork, audit, or buy on Market.', category: 'knowledge', price: 'Build' },
      { id: 'processes', title: 'Processes', emoji: '◎', tagline: 'Guided runs for humans.', detail: 'Step-by-step flows with milestones, costs, and handoffs — onboarding, launches, or compliance journeys.', category: 'business', price: 'Build' },
    ],
  },
  winzi: {
    headline: 'Winzi Studio',
    subtitle: 'Author what players buy: maps, skins, modes, and tournaments — same ONE01 Creator pattern, game-native tools.',
    structureLine: 'Studio outputs land in Market; rankings and wallet stay on Winzi / ONE01 rails.',
    title: 'Ranks',
    pillars: [
      { id: 'maps', title: 'Maps', emoji: '🗺️', tagline: 'Build arenas players queue into.', detail: 'Terrain kits, spawn logic, and lighting presets. Submit for review, publish editions, price on Market.', category: 'leisure', price: 'Build' },
      { id: 'skins', title: 'Skins', emoji: '🎨', tagline: 'Cosmetics with rarity curves.', detail: 'Mesh swaps, VFX trails, and audio stingers — bundle as drops or season passes.', category: 'leisure', price: 'Build' },
      { id: 'modes', title: 'Game modes', emoji: '🎮', tagline: 'Mutators and rule stacks.', detail: 'Compose official APIs into new modes: timers, loadouts, and scoring tables validated before going live.', category: 'leisure', price: 'Build' },
      { id: 'tournaments', title: 'Tournaments', emoji: '🏆', tagline: 'Brackets and prize pools.', detail: 'Define entry fees, seeding rules, and payout curves. Results post to ranks.', category: 'finance', price: 'Build' },
    ],
  },
  mixstar: {
    headline: 'MixStar Creator',
    subtitle: 'Shape the show: vote mechanics, promos, and fan-facing assets — still ONE01 Creator, tuned for episodic TV.',
    structureLine: 'What you author here is what fans later buy or unlock through MixStar Market.',
    title: 'Vote',
    pillars: [
      { id: 'formats', title: 'Vote formats', emoji: '🗳️', tagline: 'Mechanics per episode arc.', detail: 'Configure how votes land: ranked choice, duels, or team saves — with caps and anti-abuse defaults.', category: 'leisure', price: 'Build' },
      { id: 'promos', title: 'Promos & drops', emoji: '📣', tagline: 'Timed fan campaigns.', detail: 'Schedule double-vote windows, sponsor integrations, and social unlocks tied to broadcast beats.', category: 'business', price: 'Build' },
      { id: 'assets', title: 'Show assets', emoji: '🎬', tagline: 'Clips, AR, and overlays.', detail: 'Upload or link creative packs that Market sells as merch or access passes.', category: 'leisure', price: 'Build' },
      { id: 'story', title: 'Story branches', emoji: '✦', tagline: 'Optional narrative forks.', detail: 'Lightweight branching metadata so apps and agents know which storyline a fan is following.', category: 'knowledge', price: 'Build' },
    ],
  },
  xit: {
    headline: 'Launch on Xit',
    subtitle: 'Mint a token around a headline or trend — topic, supply, and a hedged launch pool.',
    structureLine: 'What you launch here lists in the Tokens feed; trading and wallet stay on ONE01 rails.',
    title: 'Launch',
    pillars: [
      { id: 'token', title: 'Token', emoji: '🪙', tagline: 'Mint around a trend.', detail: 'Name it, tag a topic, set supply. A hedged launch pool opens trading on your Xit wallet.', category: 'finance', price: 'Launch' },
      { id: 'topic', title: 'Topic', emoji: '🔥', tagline: 'Start a trending bucket.', detail: 'Define a new trending topic others can launch tokens into — politics, animals, tech, and beyond.', category: 'knowledge', price: 'Build' },
      { id: 'pool', title: 'Hedge pool', emoji: '🛡️', tagline: 'Group risk for a topic.', detail: 'Compose a basket of tokens with capped exposure so a topic can be traded as one position.', category: 'finance', price: 'Build' },
      { id: 'signal', title: 'Signal', emoji: '📡', tagline: 'Publish a news→token call.', detail: 'Turn a headline into a tradable signal others can subscribe to on Market.', category: 'knowledge', price: 'Build' },
    ],
  },
  sodex: {
    headline: 'Teach on Sodex',
    subtitle: 'Add a card, a lesson, or a source — contribute knowledge about a person or era and earn.',
    structureLine: 'What you teach here becomes a living card; learners find it in Topics.',
    title: 'Teach',
    pillars: [
      { id: 'card', title: 'Knowledge card', emoji: '📚', tagline: 'A person, era, or idea.', detail: 'Open a card with an overview; the community adds interpretation, chidushim, and sources over time.', category: 'knowledge', price: 'Build' },
      { id: 'lesson', title: 'Lesson', emoji: '📝', tagline: 'A structured unit.', detail: 'Author a lesson inside a card — text, sources, and a short check — priced or free.', category: 'knowledge', price: 'Build' },
      { id: 'session', title: 'Live session', emoji: '🎓', tagline: 'Teach in real time.', detail: 'Schedule a class or 1-on-1 on any topic; learners pay to join, settled on ONE01.', category: 'knowledge', price: 'Build' },
      { id: 'source', title: 'Source', emoji: '📜', tagline: 'Add a primary source.', detail: 'Contribute a vetted text or reference and link it into any related card.', category: 'knowledge', price: 'Build' },
    ],
  },
};

/* ───────────────────────────── Fresh creator listings (Creator → Market loop) ───────────────────────────── */

/** A creation someone published from Creator, now listed for sale on the Market.
 *  Your own published creations join this shelf alongside these seeded ones. */
export interface FreshListing {
  id: string;
  title: string;
  emoji: string;
  /** Who published it (a name from the community / NETWORK). */
  by: string;
  byEmoji: string;
  tagline: string;
  /** Credits to buy it. */
  price: number;
  /** Buyers so far (seed figure). */
  sales: number;
}

export const FRESH_LISTINGS: Record<ProductId, FreshListing[]> = {
  one: [
    { id: 'fl_one_1', title: 'KYC fast-track protocol', emoji: '📜', by: 'bolt', byEmoji: '🧑‍🔧', tagline: 'Clears onboarding in 3 steps', price: 180, sales: 212 },
    { id: 'fl_one_2', title: 'Inbox triage agent', emoji: '🤖', by: 'orbit', byEmoji: '🧑‍🚀', tagline: 'Sorts & drafts while you sleep', price: 140, sales: 489 },
    { id: 'fl_one_3', title: 'Launch checklist process', emoji: '◎', by: 'devk', byEmoji: '🧑‍💻', tagline: 'Ship day, nothing missed', price: 90, sales: 97 },
  ],
  winzi: [
    { id: 'fl_wz_1', title: 'Neon Rooftops map', emoji: '🗺️', by: 'Kofi', byEmoji: '🏓', tagline: 'Fast vertical arena', price: 25, sales: 1340 },
    { id: 'fl_wz_2', title: 'Phantom skin pack', emoji: '🎨', by: 'pulse', byEmoji: '⚡', tagline: '6 wraps + a VFX trail', price: 40, sales: 820 },
    { id: 'fl_wz_3', title: 'Low-grav mutator', emoji: '🎮', by: 'Vex', byEmoji: '🔥', tagline: 'Ranked twist weekend', price: 15, sales: 560 },
  ],
  mixstar: [
    { id: 'fl_ms_1', title: 'Duel vote format', emoji: '🗳️', by: 'Remy', byEmoji: '🎭', tagline: 'Head-to-head saves', price: 20, sales: 430 },
    { id: 'fl_ms_2', title: 'Finale AR overlay', emoji: '🎬', by: 'lune', byEmoji: '👩‍🎨', tagline: 'Live confetti + lower-thirds', price: 35, sales: 275 },
    { id: 'fl_ms_3', title: 'Backstage pass drop', emoji: '🎫', by: 'Zara', byEmoji: '🎤', tagline: 'Rehearsal feed access', price: 30, sales: 168 },
  ],
  xit: [
    { id: 'fl_xit_1', title: 'Politics movers signal', emoji: '📡', by: 'tape', byEmoji: '📈', tagline: 'Headlines → tokens, live', price: 45, sales: 612 },
    { id: 'fl_xit_2', title: 'Rug-guard hedge pool', emoji: '🛡️', by: 'degen_q', byEmoji: '🦍', tagline: 'Capped risk per topic', price: 80, sales: 203 },
    { id: 'fl_xit_3', title: 'Launch sniper bot', emoji: '🤖', by: 'zero', byEmoji: '⚡', tagline: 'First in on new mints', price: 120, sales: 388 },
  ],
  sodex: [
    { id: 'fl_sdx_1', title: 'Foundations of Abraham', emoji: '📘', by: 'R. Noam', byEmoji: '✡️', tagline: '6-lesson track + sources', price: 60, sales: 174 },
    { id: 'fl_sdx_2', title: 'Einstein: mind & method', emoji: '🧠', by: 'prof_lee', byEmoji: '🔬', tagline: 'How he actually thought', price: 50, sales: 240 },
    { id: 'fl_sdx_3', title: 'Renaissance source pack', emoji: '📜', by: 'aria', byEmoji: '🎨', tagline: 'Primary texts, cross-linked', price: 30, sales: 139 },
  ],
};

/* ───────────────────────────── Creation studio (chat-style Creator) ───────────────────────────── */

/** Rarity tier for cosmetics — drives edition count, price multiplier, and earn rate. */
export interface Rarity { id: string; label: string; emoji: string; mult: number; editions: number; }
export const RARITIES: Rarity[] = [
  { id: 'common', label: 'Common', emoji: '⚪', mult: 1, editions: 1000 },
  { id: 'rare', label: 'Rare', emoji: '🔵', mult: 2, editions: 250 },
  { id: 'epic', label: 'Epic', emoji: '🟣', mult: 4, editions: 50 },
  { id: 'legendary', label: 'Legendary', emoji: '🟡', mult: 8, editions: 10 },
];

/** Frame colour per rarity tier (for creation preview tiles). */
export const RARITY_COLOR: Record<string, string> = {
  common: '#9CA3AF', rare: '#3B82F6', epic: '#8B5CF6', legendary: '#F9D800',
};

/** Something you can make in a product's studio, with a one-question style step. */
export interface Creatable {
  id: string;
  title: string;
  emoji: string;
  /** Lowercase noun for chat phrasing ("a skin"). */
  noun: string;
  /** Base cost in credits (before rarity multiplier). */
  basePrice: number;
  /** Cosmetic — gets a rarity + editions step. */
  hasRarity?: boolean;
  /** The style question the AI asks. */
  styleQ: string;
  styles: { label: string; emoji: string }[];
}

export const CREATABLES: Record<ProductId, Creatable[]> = {
  one: [
    { id: 'agent', title: 'Agent', emoji: '🤖', noun: 'agent', basePrice: 120, styleQ: 'What should it handle?', styles: [{ label: 'Inbox', emoji: '📥' }, { label: 'Research', emoji: '🔎' }, { label: 'Ops', emoji: '⚙️' }, { label: 'Trading', emoji: '📈' }] },
    { id: 'process', title: 'Process', emoji: '◎', noun: 'process', basePrice: 80, styleQ: 'What kind of run?', styles: [{ label: 'Onboarding', emoji: '🚪' }, { label: 'Launch', emoji: '🚀' }, { label: 'Compliance', emoji: '✅' }, { label: 'Custom', emoji: '✨' }] },
    { id: 'protocol', title: 'Protocol', emoji: '📜', noun: 'protocol', basePrice: 100, styleQ: 'Encode which policy?', styles: [{ label: 'Payments', emoji: '💳' }, { label: 'Access', emoji: '🔑' }, { label: 'Review', emoji: '🧐' }, { label: 'Custom', emoji: '✨' }] },
    { id: 'org', title: 'Organization', emoji: '🏢', noun: 'organization', basePrice: 150, styleQ: 'What type of org?', styles: [{ label: 'Team', emoji: '👥' }, { label: 'DAO', emoji: '🗳️' }, { label: 'Brand', emoji: '🏷️' }, { label: 'Studio', emoji: '🎛️' }] },
  ],
  winzi: [
    { id: 'skin', title: 'Skin', emoji: '🎨', noun: 'skin', basePrice: 30, hasRarity: true, styleQ: "What's the vibe?", styles: [{ label: 'Neon', emoji: '🌈' }, { label: 'Phantom', emoji: '👻' }, { label: 'Retro', emoji: '🕹️' }, { label: 'Chrome', emoji: '🪩' }] },
    { id: 'map', title: 'Map', emoji: '🗺️', noun: 'map', basePrice: 45, styleQ: 'What setting?', styles: [{ label: 'Rooftops', emoji: '🏙️' }, { label: 'Desert', emoji: '🏜️' }, { label: 'Station', emoji: '🛰️' }, { label: 'Void', emoji: '🌌' }] },
    { id: 'mode', title: 'Game mode', emoji: '🎮', noun: 'game mode', basePrice: 40, styleQ: 'What rules?', styles: [{ label: 'Blitz', emoji: '⚡' }, { label: 'Survival', emoji: '🔥' }, { label: 'Draft', emoji: '📝' }, { label: 'Ranked', emoji: '🏅' }] },
    { id: 'tournament', title: 'Tournament', emoji: '🏆', noun: 'tournament', basePrice: 50, styleQ: 'What format?', styles: [{ label: 'Solo', emoji: '🧍' }, { label: 'Duo', emoji: '👥' }, { label: 'Squad', emoji: '🛡️' }, { label: 'Open', emoji: '🌍' }] },
  ],
  mixstar: [
    { id: 'format', title: 'Vote format', emoji: '🗳️', noun: 'vote format', basePrice: 20, styleQ: 'How do votes land?', styles: [{ label: 'Ranked', emoji: '🔢' }, { label: 'Duel', emoji: '⚔️' }, { label: 'Team save', emoji: '🛟' }, { label: 'Immunity', emoji: '🛡️' }] },
    { id: 'promo', title: 'Promo', emoji: '📣', noun: 'promo', basePrice: 25, styleQ: 'What drop?', styles: [{ label: 'Double-vote', emoji: '✖️' }, { label: 'Sponsor', emoji: '🤝' }, { label: 'Social', emoji: '📱' }, { label: 'Flash', emoji: '⚡' }] },
    { id: 'asset', title: 'Show asset', emoji: '🎬', noun: 'asset', basePrice: 35, hasRarity: true, styleQ: 'What kind of asset?', styles: [{ label: 'AR overlay', emoji: '🪄' }, { label: 'Clip pack', emoji: '🎞️' }, { label: 'Badge', emoji: '🏷️' }, { label: 'Stinger', emoji: '🔊' }] },
    { id: 'story', title: 'Story branch', emoji: '✦', noun: 'story branch', basePrice: 30, styleQ: 'What fork?', styles: [{ label: 'Twist', emoji: '🌀' }, { label: 'Redemption', emoji: '🕊️' }, { label: 'Rivalry', emoji: '⚔️' }, { label: 'Mystery', emoji: '🔍' }] },
  ],
  xit: [
    { id: 'token', title: 'Token', emoji: '🪙', noun: 'token', basePrice: 50, styleQ: 'Which trend?', styles: [{ label: 'Politics', emoji: '🏛️' }, { label: 'Animals', emoji: '🐸' }, { label: 'Tech', emoji: '💻' }, { label: 'Culture', emoji: '🎬' }] },
    { id: 'signal', title: 'Signal', emoji: '📡', noun: 'signal', basePrice: 40, styleQ: 'What news maps to it?', styles: [{ label: 'Breaking', emoji: '🚨' }, { label: 'Earnings', emoji: '📊' }, { label: 'Viral', emoji: '🔥' }, { label: 'Macro', emoji: '🌍' }] },
    { id: 'pool', title: 'Hedge pool', emoji: '🛡️', noun: 'hedge pool', basePrice: 80, styleQ: 'What exposure?', styles: [{ label: 'Topic', emoji: '🧺' }, { label: 'Capped', emoji: '🔒' }, { label: 'Market', emoji: '📈' }, { label: 'Custom', emoji: '✨' }] },
  ],
  sodex: [
    { id: 'card', title: 'Knowledge card', emoji: '📚', noun: 'card', basePrice: 40, styleQ: 'About what?', styles: [{ label: 'Person', emoji: '👤' }, { label: 'Era', emoji: '🏛️' }, { label: 'Idea', emoji: '💡' }, { label: 'Text', emoji: '📜' }] },
    { id: 'lesson', title: 'Lesson', emoji: '📝', noun: 'lesson', basePrice: 30, styleQ: 'What kind?', styles: [{ label: 'Intro', emoji: '🚪' }, { label: 'Deep dive', emoji: '🔍' }, { label: 'Debate', emoji: '⚖️' }, { label: 'Practice', emoji: '✍️' }] },
    { id: 'session', title: 'Live session', emoji: '🎓', noun: 'session', basePrice: 25, styleQ: 'What format?', styles: [{ label: 'Class', emoji: '👥' }, { label: '1-on-1', emoji: '🧑‍🏫' }, { label: 'Q&A', emoji: '❓' }, { label: 'Workshop', emoji: '🛠️' }] },
  ],
};

/** ONE01 (the factory) makes its own things — ventures, not ONE's agents. */
export const CREATABLES_ONE01: Creatable[] = [
  { id: 'venture', title: 'Venture', emoji: '🚀', noun: 'venture', basePrice: 200, styleQ: 'Which sector?', styles: [{ label: 'Fintech', emoji: '💳' }, { label: 'AI', emoji: '🧠' }, { label: 'Consumer', emoji: '🛍️' }, { label: 'Climate', emoji: '🌱' }] },
  { id: 'product', title: 'Product', emoji: '📦', noun: 'product', basePrice: 120, styleQ: 'What kind of product?', styles: [{ label: 'App', emoji: '📱' }, { label: 'Platform', emoji: '🧩' }, { label: 'Marketplace', emoji: '🛒' }, { label: 'Tool', emoji: '🔧' }] },
  { id: 'role', title: 'Role', emoji: '🧑‍💼', noun: 'role', basePrice: 60, styleQ: 'What function?', styles: [{ label: 'Engineering', emoji: '🛠️' }, { label: 'Design', emoji: '🎨' }, { label: 'Growth', emoji: '📈' }, { label: 'Ops', emoji: '⚙️' }] },
  { id: 'site', title: 'Landing site', emoji: '🌐', noun: 'landing site', basePrice: 40, styleQ: 'What look?', styles: [{ label: 'Minimal', emoji: '⬜' }, { label: 'Bold', emoji: '🔶' }, { label: 'Playful', emoji: '🎈' }, { label: 'Editorial', emoji: '📰' }] },
];

/** ONE01 Market — what a venture needs to go from idea to launch (buyable). */
export const MARKET_ONE01: MarketSurface = {
  headline: 'ONE01 Market',
  subtitle: 'Everything to take a venture from idea to launch — decks, sites, cap tables, intros.',
  structureLine: 'Spin up ventures in the studio; buy what they need here.',
  pillars: [
    { id: 'deck', title: 'Pitch deck kit', emoji: '📊', tagline: '12-slide investor deck', detail: 'A structured pitch-deck template — problem, market, traction, ask — ready to fill and present to your round.', category: 'business', price: '◎ 120' },
    { id: 'landing', title: 'Landing page template', emoji: '🌐', tagline: 'Launch-ready one-pager', detail: 'A responsive landing template with waitlist capture, wired to your venture in minutes.', category: 'business', price: '◎ 80' },
    { id: 'captable', title: 'Cap table', emoji: '📈', tagline: 'Equity & SAFE tracker', detail: 'Model ownership, SAFEs and option pools; export a clean cap table for your raise.', category: 'finance', price: '◎ 60' },
    { id: 'intros', title: 'Investor intro list', emoji: '🤝', tagline: 'Warm-intro targets', detail: 'A curated, filterable list of investors matched to your sector and stage.', category: 'business', price: '◎ 150' },
  ],
};

/** Kit a venture can buy from its page — each adds funding and makes rounds cheaper. */
export interface VentureKit { id: string; title: string; emoji: string; price: number; boost: number; }
export const VENTURE_KIT: VentureKit[] = [
  { id: 'deck', title: 'Pitch deck kit', emoji: '📊', price: 120, boost: 1500 },
  { id: 'landing', title: 'Landing page', emoji: '🌐', price: 80, boost: 900 },
  { id: 'captable', title: 'Cap table', emoji: '📈', price: 60, boost: 700 },
  { id: 'intros', title: 'Investor intros', emoji: '🤝', price: 150, boost: 2200 },
];

/* ───────────────────────────── Home skeleton content (per product) ───────────────────────────── */

export interface HomeCategory {
  id: string;
  label: string;
  emoji?: string;
}

export interface HomeItem {
  id: string;
  title: string;
  subtitle?: string;
  /** Card artwork stand-in (games/shows). */
  emoji?: string;
  /** Project-row brand mark (ONE01). */
  mark?: MarkId;
  /** Tap → open this product's shell. */
  product?: ProductId;
  /** Row CTA label (ONE01 projects), e.g. "Play". */
  cta?: string;
  /** Card gradient [from, to] (games/shows). */
  bg?: [string, string];
  /** Corner metric, e.g. "48", "13k". */
  metric?: string;
  live?: boolean;
  /** Category id for filtering (matches the home's category chips). */
  cat?: string;
  /** Long description (Market detail "About"). */
  blurb?: string;
  /** Price label for a Market listing, e.g. "◎ 40". */
  priceLabel?: string;
  /** Venture stage badge on an ONE01 project row (e.g. "Seed"). */
  status?: string;
  /** If set, this project row is a user venture — tapping opens its venture page. */
  ventureId?: string;
}

/** App switcher grid (long-press the logo). ONE01 is shown separately on top. */
export interface SwitcherApp {
  id: string;
  label: string;
  mark: MarkId;
  product?: ProductId;
}

export const SWITCHER_APPS: SwitcherApp[] = [
  { id: 'one', label: 'One', mark: 'one', product: 'one' },
  { id: 'winzi', label: 'Winzi', mark: 'winzi', product: 'winzi' },
  { id: 'mixstar', label: 'MixStar', mark: 'mixstar', product: 'mixstar' },
  { id: 'xit', label: 'Xit', mark: 'xit', product: 'xit' },
  { id: 'dargwin', label: 'DargWin', mark: 'dargwin' },
  { id: 'sodex', label: 'Sodex', mark: 'sodex', product: 'sodex' },
];

export interface HomeConfig {
  categories: HomeCategory[];
  sectionIcon: string;
  sectionTitle: string;
  sectionCount?: number;
  /** 'rows' = vertical project rows (ONE01); 'cards' = horizontal artwork cards. */
  layout: 'rows' | 'cards';
  items: HomeItem[];
}

export const HOME: Record<'one01' | ProductId, HomeConfig> = {
  one01: {
    categories: [
      { id: 'all', label: 'All' },
      { id: 'games', label: 'Games', emoji: '🎮' },
      { id: 'media', label: 'Media', emoji: '📺' },
      { id: 'finance', label: 'Finance', emoji: '💰' },
      { id: 'social', label: 'Social', emoji: '💬' },
      { id: 'tools', label: 'Tools', emoji: '🛠️' },
    ],
    sectionIcon: '🚀',
    sectionTitle: 'Ventures',
    sectionCount: 5,
    layout: 'rows',
    items: [
      { id: 'one', title: 'ONE', subtitle: 'Your representative', mark: 'one', product: 'one', cta: 'Open', bg: ['#123A2E', '#071A14'], cat: 'social' },
      { id: 'winzi', title: 'Winzi', subtitle: 'Play Games, Win Money', mark: 'winzi', product: 'winzi', cta: 'Play', bg: ['#3A3312', '#171205'], cat: 'games' },
      { id: 'mixstar', title: 'MixStar', subtitle: 'AI Reality TV', mark: 'mixstar', product: 'mixstar', cta: 'Watch', bg: ['#2A1A4D', '#140A26'], cat: 'media' },
      { id: 'xit', title: 'Xit', subtitle: 'News & trends coins', mark: 'xit', product: 'xit', cta: 'Open', bg: ['#103826', '#07160F'], cat: 'finance' },
      { id: 'sodex', title: 'Sodex', subtitle: 'Learn & teach', mark: 'sodex', product: 'sodex', cta: 'Open', bg: ['#26282B', '#131416'], cat: 'tools' },
      { id: 'dargwin', title: 'DargWin', subtitle: 'Prediction arena', mark: 'dargwin', cta: 'Open', bg: ['#3A2E0B', '#171205'], cat: 'games' },
      { id: 'onepay', title: 'ONE Pay', subtitle: 'Wallet & transfers', emoji: '💳', cta: 'Open', bg: ['#0E2A4D', '#071424'], cat: 'finance' },
      { id: 'circle', title: 'Circle', subtitle: 'Your people, one feed', emoji: '💬', cta: 'Open', bg: ['#3A1240', '#1A071D'], cat: 'social' },
      { id: 'reel', title: 'Reel', subtitle: 'Short live media', emoji: '🎞️', cta: 'Open', bg: ['#3A0E24', '#1A0610'], cat: 'media' },
      { id: 'vault', title: 'Vault', subtitle: 'Docs & disclosure', emoji: '🔐', cta: 'Open', bg: ['#25282B', '#121416'], cat: 'tools' },
    ],
  },
  one: {
    categories: [
      { id: 'all', label: 'All' },
      { id: 'business', label: 'Business', emoji: '💼' },
      { id: 'finance', label: 'Finance', emoji: '💰' },
      { id: 'health', label: 'Health', emoji: '❤️' },
      { id: 'legal', label: 'Legal', emoji: '⚖️' },
      { id: 'home', label: 'Home', emoji: '🏠' },
      { id: 'vehicle', label: 'Vehicle', emoji: '🚗' },
    ],
    sectionIcon: '◎',
    sectionTitle: 'Processes',
    layout: 'cards',
    items: [
      { id: 'license', title: 'Renew license', emoji: '🪪', bg: ['#065F46', '#032A20'], metric: '3', cat: 'vehicle' },
      { id: 'car', title: 'Car deal', emoji: '🚗', bg: ['#1E40AF', '#0F1F4D'], metric: '2', cat: 'vehicle' },
      { id: 'handyman', title: 'Handyman', emoji: '🔧', bg: ['#374151', '#1F2937'], metric: '1', cat: 'home' },
      { id: 'moving', title: 'Moving home', emoji: '📦', bg: ['#6D28D9', '#2E1065'], metric: '2', cat: 'home' },
      { id: 'tax', title: 'File taxes', emoji: '📑', bg: ['#0E7490', '#073947'], metric: '1', cat: 'finance' },
      { id: 'insurance', title: 'Insurance', emoji: '🛡️', bg: ['#1E3A8A', '#0F1F4D'], metric: '2', cat: 'finance' },
      { id: 'doctor', title: 'Book a doctor', emoji: '🩺', bg: ['#9D174D', '#4A0E27'], metric: '1', cat: 'health' },
      { id: 'lawyer', title: 'Legal advice', emoji: '⚖️', bg: ['#4A044E', '#240127'], metric: '1', cat: 'legal' },
      { id: 'startup', title: 'Register company', emoji: '🏢', bg: ['#374151', '#1F2937'], metric: '1', cat: 'business' },
    ],
  },
  winzi: {
    categories: [
      { id: 'all', label: 'All' },
      { id: 'action', label: 'Action', emoji: '🔫' },
      { id: 'sports', label: 'Sports', emoji: '🏀' },
      { id: 'arcade', label: 'Arcade', emoji: '🕹️' },
      { id: 'racing', label: 'Racing', emoji: '🏎️' },
      { id: 'puzzle', label: 'Puzzle', emoji: '🧩' },
      { id: 'strategy', label: 'Strategy', emoji: '♟️' },
    ],
    sectionIcon: '🎮',
    sectionTitle: 'Games',
    layout: 'cards',
    items: [
      { id: 'merge', title: '2048', emoji: '🔢', bg: ['#4A3A0A', '#1F1703'], metric: 'Puzzle', cat: 'puzzle', live: true, blurb: 'The real 2048 — slide to merge equal tiles and double them. Your pot climbs with your top tile (128→1×, 256→1.5×, 512→2.5×, 1024→5×); cash out any time, or chase the 2048 tile for the 10× jackpot. Swipe or use the arrow keys.' },
      { id: 'pong', title: 'Pong', emoji: '🏓', bg: ['#1E3A8A', '#0F1F4D'], metric: '2P', cat: 'arcade', live: true, blurb: 'Real 1-v-1 across two computers. Create a match, share the code, and the winner takes the pot. Drag or use the arrow keys.' },
      { id: 'sniper', title: 'Sniper', emoji: '🎯', bg: ['#14532D', '#0A2A17'], metric: '85', cat: 'action', live: true, blurb: 'A precision timing game — a reticle tightens on each target; fire at the split-second it’s smallest for a bullseye. 8 shots, beat the target score to double your stake.' },
      { id: 'jets', title: 'Jets', emoji: '✈️', bg: ['#3730A3', '#1E1B4B'], metric: '62', cat: 'action' },
      { id: 'racer', title: 'Racer', emoji: '🏎️', bg: ['#7C2D12', '#3B1206'], metric: '30', cat: 'racing', live: true, blurb: 'Endless lane-dodge — weave through traffic with taps or the arrow keys. Your pot climbs the further you go; bank it any time, or crash and lose the stake.' },
      { id: 'hoops', title: 'Hoops', emoji: '🏀', bg: ['#9A3412', '#431407'], metric: '54', cat: 'sports' },
      { id: 'chess', title: 'Chess', emoji: '♟️', bg: ['#1F2937', '#0B0F19'], metric: '21', cat: 'strategy' },
      { id: 'blocks', title: 'Blocks', emoji: '🧩', bg: ['#4C1D95', '#2A1065'], metric: '39', cat: 'puzzle' },
      { id: 'drift', title: 'Drift', emoji: '🏁', bg: ['#1E40AF', '#0F1F4D'], metric: '41', cat: 'racing', live: true, blurb: 'Endless lane-dodge — weave through traffic with taps or the arrow keys. Your pot climbs the further you go; bank it any time, or crash and lose the stake.' },
      { id: 'striker', title: 'Striker', emoji: '⚽', bg: ['#065F46', '#032A20'], metric: '77', cat: 'sports', live: true, blurb: 'Penalty shootout — the keeper tips their lean before each kick. Read it, pick the opposite corner, and score 3 of 5 to win.' },
      { id: 'dungeon', title: 'Dungeon', emoji: '🗡️', bg: ['#4A044E', '#240127'], metric: '33', cat: 'action' },
      { id: 'tetro', title: 'Tetro', emoji: '🔲', bg: ['#0E7490', '#073947'], metric: '28', cat: 'puzzle' },
      { id: 'raid', title: 'Raid', emoji: '👾', bg: ['#3730A3', '#1E1B4B'], metric: '46', cat: 'arcade' },
      { id: 'clash', title: 'Clash', emoji: '⚔️', bg: ['#7C2D12', '#3B1206'], metric: '58', cat: 'action', live: true },
      { id: 'speedway', title: 'Speedway', emoji: '🏁', bg: ['#1E3A8A', '#0F1F4D'], metric: '44', cat: 'racing', live: true },
      { id: 'minigolf', title: 'Mini Golf', emoji: '⛳', bg: ['#166534', '#0A2A17'], metric: '31', cat: 'sports', live: true },
      { id: 'bricks', title: 'Bricks', emoji: '🧱', bg: ['#4C1D95', '#2A1065'], metric: '27', cat: 'puzzle', live: true },
      { id: 'kart', title: 'Kart', emoji: '🏎️', bg: ['#B45309', '#5C2A06'], metric: '53', cat: 'racing', live: true },
    ],
  },
  mixstar: {
    categories: [
      { id: 'all', label: 'All' },
      { id: 'reality', label: 'Reality', emoji: '🎭' },
      { id: 'comedy', label: 'Comedy', emoji: '😂' },
      { id: 'drama', label: 'Drama', emoji: '🎬' },
      { id: 'music', label: 'Music', emoji: '🎵' },
      { id: 'sports', label: 'Sports', emoji: '🏀' },
    ],
    sectionIcon: '📺',
    sectionTitle: 'Shows',
    sectionCount: 18,
    layout: 'cards',
    items: [
      { id: 'lockdown', title: 'Lockdown', emoji: '🔒', bg: ['#0F2A3A', '#061520'], metric: 'LIVE', live: true, cat: 'reality', blurb: 'Five strangers, one exit. Every round the house votes someone out — you call who goes home and bet on it, then cast the deciding audience vote in the finale. A full interactive episode, not just a wager.' },
      { id: 'survive', title: 'Survive', emoji: '💀', bg: ['#166534', '#0A2A17'], metric: '13k', live: true, cat: 'reality' },
      { id: 'villa', title: 'Villa', emoji: '🏝️', bg: ['#9D174D', '#4A0E27'], metric: '8k', live: true, cat: 'reality' },
      { id: 'studio', title: 'Studio', emoji: '🎬', bg: ['#5B21B6', '#2E1065'], metric: '21k', live: true, cat: 'music' },
      { id: 'cookoff', title: 'Cook Off', emoji: '🍳', bg: ['#B45309', '#5C2A06'], metric: '9k', live: true, cat: 'reality' },
      { id: 'standup', title: 'Standup', emoji: '🎤', bg: ['#B91C1C', '#5A0E0E'], metric: '6k', cat: 'comedy' },
      { id: 'mansion', title: 'Mansion', emoji: '🏚️', bg: ['#1F2937', '#0B0F19'], metric: '11k', live: true, cat: 'drama' },
      { id: 'idol', title: 'Idol', emoji: '🎵', bg: ['#6D28D9', '#2E1065'], metric: '18k', live: true, cat: 'music' },
      { id: 'arena', title: 'Arena', emoji: '🏟️', bg: ['#065F46', '#032A20'], metric: '15k', live: true, cat: 'sports' },
      { id: 'roast', title: 'Roast', emoji: '🔥', bg: ['#9A3412', '#431407'], metric: '7k', cat: 'comedy' },
      { id: 'heist', title: 'Heist', emoji: '💰', bg: ['#374151', '#1F2937'], metric: '14k', live: true, cat: 'drama' },
      { id: 'chefwars', title: 'Chef Wars', emoji: '👨‍🍳', bg: ['#B45309', '#5C2A06'], metric: '10k', live: true, cat: 'reality' },
      { id: 'quiznight', title: 'Quiz Night', emoji: '❓', bg: ['#1E40AF', '#0F1F4D'], metric: '12k', live: true, cat: 'comedy' },
      { id: 'dance', title: 'Dance Off', emoji: '💃', bg: ['#9D174D', '#4A0E27'], metric: '16k', live: true, cat: 'music' },
    ],
  },
  xit: {
    categories: [
      { id: 'all', label: 'All' },
      { id: 'politics', label: 'Politics', emoji: '🏛️' },
      { id: 'animals', label: 'Animals', emoji: '🐸' },
      { id: 'tech', label: 'Tech', emoji: '💻' },
      { id: 'culture', label: 'Culture', emoji: '🎬' },
      { id: 'sports', label: 'Sports', emoji: '🏀' },
      { id: 'finance', label: 'Finance', emoji: '💰' },
    ],
    sectionIcon: '🪙',
    sectionTitle: 'Tokens',
    layout: 'cards',
    items: [
      { id: 'infinite', title: 'INFINITE', subtitle: 'Fortnite new season', emoji: '♾️', bg: ['#1E3A8A', '#0F1F4D'], metric: '$614K', cat: 'culture', live: true, blurb: 'INFINITE launched off Fortnite’s new-season reveal and crossed $614K market cap within a day. Trade it on a hedged Xit pool — capped downside, clear rails on ONE01.' },
      { id: 'jacket', title: 'JACKET', subtitle: 'NVIDIA CEO is back', emoji: '🧥', bg: ['#14532D', '#0A2A17'], metric: '$1.0M', cat: 'tech', live: true, blurb: 'The famous-jacket coin ran to $1M market cap on the NVIDIA CEO comeback headline. News-driven, topic-tagged, tradable on Xit.' },
      { id: 'oval', title: 'OVAL', subtitle: 'Election season', emoji: '🏛️', bg: ['#7C2D12', '#3B1206'], metric: '$420K', cat: 'politics', blurb: 'OVAL tracks election-season attention. Part of the Politics topic bucket on Xit.' },
      { id: 'frog', title: 'FROG', subtitle: 'Pond meta is back', emoji: '🐸', bg: ['#166534', '#0A2A17'], metric: '$88K', cat: 'animals', live: true, blurb: 'The animal meta never dies. FROG leads the Animals topic this week.' },
      { id: 'botcoin', title: 'BOT', subtitle: 'AI mania', emoji: '🤖', bg: ['#3730A3', '#1E1B4B'], metric: '$310K', cat: 'tech', blurb: 'BOT rides the AI news cycle — a Tech-topic token on Xit.' },
      { id: 'dunk', title: 'DUNK', subtitle: 'Finals hype', emoji: '🏀', bg: ['#9A3412', '#431407'], metric: '$150K', cat: 'sports', blurb: 'DUNK spikes with the Finals. Sports topic on Xit.' },
      { id: 'bull', title: 'BULL', subtitle: 'Rate-cut rally', emoji: '🐂', bg: ['#065F46', '#032A20'], metric: '$260K', cat: 'finance', live: true, blurb: 'BULL moves on macro headlines — the Finance topic’s lead token.' },
      { id: 'oscar', title: 'OSCAR', subtitle: 'Awards night', emoji: '🏆', bg: ['#4C1D95', '#2A1065'], metric: '$95K', cat: 'culture', blurb: 'OSCAR trends around awards season. Culture topic on Xit.' },
    ],
  },
  sodex: {
    categories: [
      { id: 'all', label: 'All' },
      { id: 'people', label: 'People', emoji: '👤' },
      { id: 'eras', label: 'Eras', emoji: '🏛️' },
      { id: 'science', label: 'Science', emoji: '🔬' },
      { id: 'faith', label: 'Faith', emoji: '✡️' },
      { id: 'philosophy', label: 'Philosophy', emoji: '📜' },
      { id: 'art', label: 'Art', emoji: '🎨' },
    ],
    sectionIcon: '📚',
    sectionTitle: 'Topics',
    layout: 'cards',
    items: [
      { id: 'abraham', title: 'Abraham', subtitle: 'Avraham Avinu', emoji: '✡️', bg: ['#4A044E', '#240127'], metric: '1.2k', cat: 'faith', blurb: 'A living card on Abraham — the first seeker. Overview, interpretation, chidushim, and sources, added and debated by the community. Learn, or teach a session and earn.' },
      { id: 'einstein', title: 'Einstein', subtitle: 'Relativity & mind', emoji: '🧠', bg: ['#1E40AF', '#0F1F4D'], metric: '3.4k', cat: 'science', blurb: 'How Einstein actually thought — from relativity to his method. Overview, interpretation, and sources, open to contribution.' },
      { id: 'renaissance', title: 'Renaissance', subtitle: 'The rebirth of ideas', emoji: '🏛️', bg: ['#7C2D12', '#3B1206'], metric: '980', cat: 'eras', blurb: 'An era card: how art, science, and commerce reignited together. Sources and commentary by the community.' },
      { id: 'socrates', title: 'Socrates', subtitle: 'The examined life', emoji: '📜', bg: ['#374151', '#1F2937'], metric: '1.6k', cat: 'philosophy', blurb: 'The father of the question. Method, dialogues, and interpretation — learn or teach on Sodex.' },
      { id: 'davinci', title: 'Da Vinci', subtitle: 'Art meets science', emoji: '🎨', bg: ['#9A3412', '#431407'], metric: '2.1k', cat: 'art', blurb: 'Where observation became art. Notebooks, works, and commentary on a living card.' },
      { id: 'maimonides', title: 'Maimonides', subtitle: 'The Rambam', emoji: '📖', bg: ['#065F46', '#032A20'], metric: '870', cat: 'faith', blurb: 'Philosopher, physician, codifier. Overview, chidushim, and sources, open to contribution.' },
      { id: 'curie', title: 'Marie Curie', subtitle: 'Radioactivity', emoji: '⚗️', bg: ['#4C1D95', '#2A1065'], metric: '1.1k', cat: 'science', blurb: 'Two Nobels, one method. The science and the story, taught by the community.' },
      { id: 'enlightenment', title: 'Enlightenment', subtitle: 'Reason & liberty', emoji: '💡', bg: ['#1F2937', '#0B0F19'], metric: '640', cat: 'eras', blurb: 'The age of reason — ideas that reshaped the world. Sources and interpretation on a living era card.' },
    ],
  },
};

/* ───────────────────────────── Sodex knowledge cards ─────────────────────────────
 * The real content behind a Sodex Topic detail: a living card with an overview, how
 * different traditions/fields read it (Interpretation), novel insights open to debate
 * (Chidushim), and primary Sources. Keyed by the home item id. Users add their own
 * chidushim on top of these seeds (store.contributions), which is the "teach" side. */

export interface KnowledgeNote { by: string; text: string; }
export interface KnowledgeSource { title: string; ref: string; }
export interface KnowledgeCard {
  overview: string;
  interpretations: KnowledgeNote[];
  chidushim: KnowledgeNote[];
  sources: KnowledgeSource[];
}

export const KNOWLEDGE: Record<string, KnowledgeCard> = {
  abraham: {
    overview: 'Abraham (Avraham) is remembered as the first to seek one God and to leave the world he was born into on the strength of an idea. His story opens the shared lineage of Judaism, Christianity, and Islam.',
    interpretations: [
      { by: 'Jewish tradition', text: 'The first to recognize the Creator through reason, then refined through ten trials — the model of covenant and chesed (loving-kindness).' },
      { by: 'Islamic tradition', text: 'Ibrahim, a hanif and friend of God (Khalil Allah), who rebuilds the Kaaba and submits completely.' },
    ],
    chidushim: [
      { by: 'community', text: 'The “ten trials” read less as obedience tests than as a curriculum: each one teaches Abraham to hold certainty and doubt at once.' },
    ],
    sources: [
      { title: 'Genesis 12–25', ref: 'Primary narrative' },
      { title: 'Bereshit Rabbah', ref: 'Classical midrash' },
    ],
  },
  einstein: {
    overview: 'Einstein reshaped physics twice — special and then general relativity — largely by imagining: riding a beam of light, falling in an elevator. His gift was turning a vivid thought experiment into exact mathematics.',
    interpretations: [
      { by: 'Physics', text: 'Relativity ties space and time into one fabric that mass and energy bend; gravity is geometry, not a force.' },
      { by: 'Method', text: 'He trusted principles — the speed of light is constant — over intuition, and followed them to strange but true conclusions.' },
    ],
    chidushim: [
      { by: 'teacher · mira', text: 'His “happiest thought” — a falling person feels no gravity — is the whole of general relativity in one sentence. Teach it first.' },
    ],
    sources: [
      { title: 'On the Electrodynamics of Moving Bodies', ref: '1905 · special relativity' },
      { title: 'Relativity: The Special and General Theory', ref: 'Einstein, for general readers' },
    ],
  },
  renaissance: {
    overview: 'A 14th–17th century rebirth in Europe where art, science, and commerce reignited each other. Rediscovered classical texts met new money and new tools, and the result was a new confidence in human capability.',
    interpretations: [
      { by: 'Art', text: 'Perspective, anatomy, and realism — the artist as observer and engineer, not only craftsman.' },
      { by: 'Economy', text: 'Banking and trade in Florence and Venice funded patronage; wealth bought ideas as much as paintings.' },
    ],
    chidushim: [
      { by: 'community', text: 'The “rebirth” framing can mislead — much continued from the medieval world. What changed most was who got to think in public.' },
    ],
    sources: [
      { title: 'Vasari — Lives of the Artists', ref: 'Contemporary account' },
      { title: 'Burckhardt — Civilization of the Renaissance in Italy', ref: 'Classic study' },
    ],
  },
  socrates: {
    overview: 'Socrates wrote nothing, yet founded a way of thinking. Through relentless questioning he exposed what people only thought they knew, insisting that “the unexamined life is not worth living.”',
    interpretations: [
      { by: 'Philosophy', text: 'The Socratic method: truth is approached by dialogue and refutation, not lecture.' },
      { by: 'Politics', text: 'His trial and death pose the still-open question of the thinker versus the city.' },
    ],
    chidushim: [
      { by: 'community', text: 'Claiming to “know nothing” is not humility theatre — it is the only honest starting point for inquiry.' },
    ],
    sources: [
      { title: 'Plato — Apology', ref: 'The trial' },
      { title: 'Plato — Euthyphro, Meno', ref: 'Method in action' },
    ],
  },
  davinci: {
    overview: 'Leonardo treated art and science as one practice. He dissected bodies to paint them, studied water and flight, and left thousands of notebook pages where observation becomes drawing becomes idea.',
    interpretations: [
      { by: 'Art', text: 'Sfumato and anatomy give his figures a living softness no one had matched.' },
      { by: 'Science', text: 'His notebooks anticipate flight, hydraulics, and geology — curiosity without a discipline’s walls.' },
    ],
    chidushim: [
      { by: 'community', text: 'He finished few works because understanding a thing mattered to him more than shipping it. A warning and an ideal at once.' },
    ],
    sources: [
      { title: 'Codex Leicester / Codex Atlanticus', ref: 'Notebooks' },
      { title: 'Mona Lisa, The Last Supper', ref: 'Works' },
    ],
  },
  maimonides: {
    overview: 'Moses Maimonides (the Rambam) was philosopher, physician, and legal codifier. He organized all of Jewish law in the Mishneh Torah and reconciled faith with Aristotelian reason in the Guide for the Perplexed.',
    interpretations: [
      { by: 'Law', text: 'The Mishneh Torah aimed to make the whole of halakha clear and reachable, without thickets of citation.' },
      { by: 'Philosophy', text: 'The Guide argues reason and revelation need not conflict — for those ready to be perplexed.' },
    ],
    chidushim: [
      { by: 'community', text: 'His negative theology — we can say what God is not, never what God is — is as bracing today as in the 12th century.' },
    ],
    sources: [
      { title: 'Mishneh Torah', ref: 'Legal code' },
      { title: 'Guide for the Perplexed', ref: 'Philosophy' },
    ],
  },
  curie: {
    overview: 'Marie Curie discovered polonium and radium, coined “radioactivity,” and remains the only person to win Nobel Prizes in two sciences. She built her results by hand, refining tons of ore to isolate grams.',
    interpretations: [
      { by: 'Science', text: 'Radioactivity showed the atom was not indivisible — matter has an inside, and it changes.' },
      { by: 'Story', text: 'She worked against the exclusions of her time and still set the standard of method.' },
    ],
    chidushim: [
      { by: 'community', text: 'Her refusal to patent radium — so anyone could research it — is a lesson about what knowledge is for.' },
    ],
    sources: [
      { title: 'Curie — Recherches sur les substances radioactives', ref: 'Doctoral thesis' },
      { title: 'Nobel Lectures, 1903 & 1911', ref: 'In her words' },
    ],
  },
  enlightenment: {
    overview: 'The 17th–18th century age of reason, when thinkers argued that observation, liberty, and government by consent — not inherited authority — should order human life. It set the terms for modern science and democracy.',
    interpretations: [
      { by: 'Ideas', text: 'Reason and evidence over tradition; rights that precede the state.' },
      { by: 'Legacy', text: 'Its ideals inspired revolutions — and later critiques of whom “universal” reason left out.' },
    ],
    chidushim: [
      { by: 'community', text: 'The Enlightenment’s best idea may be self-correction: a reason willing to turn on its own blind spots.' },
    ],
    sources: [
      { title: 'Kant — What Is Enlightenment?', ref: '1784 essay' },
      { title: 'Encyclopédie (Diderot & d’Alembert)', ref: 'The project' },
    ],
  },
};

/* ───────────────────────────── Home drawers (per product shelves) ─────────────────────────────
 * Below the main section each home shows extra "drawers": People, Events, Stats, and a
 * live-cycling Feed — content tuned to how each product is used. */

/* ───────────────────────────── Store (per-product items drawer) ─────────────────────────────
 * A home drawer of things you can get, tuned to each product: skins in Winzi, website/brand
 * templates in ONE01, real-world goods (cars, sofas…) in ONE, passes in MixStar, etc. Items
 * are HomeItems with a priceLabel, opened as a market detail (Get · ⟡). */
export interface ShopSection { label: string; categories?: HomeCategory[]; items: HomeItem[]; }

export const SHOPS: Partial<Record<'one01' | ProductId, ShopSection>> = {
  winzi: {
    label: 'Skins',
    categories: [{ id: 'all', label: 'All' }, { id: 'avatars', label: 'Avatars', emoji: '🧑‍🚀' }, { id: 'emotes', label: 'Emotes', emoji: '💃' }, { id: 'rare', label: 'Rare', emoji: '💎' }],
    items: [
      { id: 'sk_cyber', title: 'Cyber Boy', subtitle: 'Rare avatar', emoji: '🤖', bg: ['#1E3A8A', '#0F1F4D'], cat: 'avatars', priceLabel: '◎345', blurb: 'A rare Winzi avatar skin. Equip it in any match — limited supply.' },
      { id: 'sk_cat', title: 'Cat Girl', subtitle: 'Epic avatar', emoji: '🐱', bg: ['#6D28D9', '#2E1065'], cat: 'avatars', priceLabel: '◎500', blurb: 'An epic avatar skin. Flex it on the leaderboard.' },
      { id: 'sk_king', title: 'Cisaers', subtitle: 'Legendary', emoji: '👑', bg: ['#B45309', '#5C2A06'], cat: 'rare', priceLabel: '◎760', blurb: 'Legendary skin — one of the rarest on Winzi.' },
      { id: 'sk_elf', title: 'Elfa Quin', subtitle: 'Rare avatar', emoji: '🧝', bg: ['#065F46', '#032A20'], cat: 'avatars', priceLabel: '◎215', blurb: 'A rare elf avatar. Collectible and tradable.' },
      { id: 'sk_ninja', title: 'Shadow', subtitle: 'Epic avatar', emoji: '🥷', bg: ['#1F2937', '#0B0F19'], cat: 'rare', priceLabel: '◎480', blurb: 'Move in silence. Epic ninja skin.' },
      { id: 'sk_wave', title: 'Victory Wave', subtitle: 'Emote', emoji: '👋', bg: ['#9A3412', '#431407'], cat: 'emotes', priceLabel: '◎90', blurb: 'An emote to taunt after a win.' },
    ],
  },
  one01: {
    label: 'Templates',
    categories: [{ id: 'all', label: 'All' }, { id: 'sites', label: 'Websites', emoji: '🌐' }, { id: 'apps', label: 'Apps', emoji: '📱' }, { id: 'brand', label: 'Branding', emoji: '🎨' }],
    items: [
      { id: 'tp_landing', title: 'Landing Kit', subtitle: 'Website template', emoji: '🌐', bg: ['#1E40AF', '#0F1F4D'], cat: 'sites', priceLabel: '◎240', blurb: 'A ready landing page for your venture — hero, sections, footer. Buy once, edit in ONE01.' },
      { id: 'tp_app', title: 'App Starter', subtitle: 'Mobile template', emoji: '📱', bg: ['#4C1D95', '#2A1065'], cat: 'apps', priceLabel: '◎380', blurb: 'A mobile app shell to launch on — auth, wallet, home.' },
      { id: 'tp_brand', title: 'Brand Pack', subtitle: 'Logo + colors', emoji: '🎨', bg: ['#9D174D', '#4A0E27'], cat: 'brand', priceLabel: '◎160', blurb: 'Logo, palette, and assets for a new venture.' },
      { id: 'tp_store', title: 'Store Template', subtitle: 'Sell online', emoji: '🏪', bg: ['#065F46', '#032A20'], cat: 'sites', priceLabel: '◎300', blurb: 'A storefront template wired to the ONE01 wallet.' },
      { id: 'tp_deck', title: 'Pitch Deck', subtitle: 'Investor deck', emoji: '📑', bg: ['#374151', '#1F2937'], cat: 'brand', priceLabel: '◎90', blurb: 'A clean investor deck to share and raise.' },
    ],
  },
  one: {
    label: 'Marketplace',
    categories: [{ id: 'all', label: 'All' }, { id: 'vehicles', label: 'Vehicles', emoji: '🚗' }, { id: 'home', label: 'Home', emoji: '🛋️' }, { id: 'tech', label: 'Tech', emoji: '🔌' }],
    items: [
      { id: 'mk_car', title: 'Family car', subtitle: '2019 · verified seller', emoji: '🚗', bg: ['#1E40AF', '#0F1F4D'], cat: 'vehicles', priceLabel: '◎42000', blurb: 'A used family car from a verified ONE. Your ONE handles the paperwork and transfer.' },
      { id: 'mk_sofa', title: 'Sofa', subtitle: 'Like new', emoji: '🛋️', bg: ['#7C2D12', '#3B1206'], cat: 'home', priceLabel: '◎1200', blurb: 'A like-new three-seater. Delivery arranged through ONE.' },
      { id: 'mk_apt', title: 'Studio rent', subtitle: 'City center', emoji: '🏠', bg: ['#065F46', '#032A20'], cat: 'home', priceLabel: '◎3500', blurb: 'A studio to rent — ONE handles the lease and deposit disclosure.' },
      { id: 'mk_fridge', title: 'Fridge', subtitle: 'Energy A', emoji: '🧊', bg: ['#0E7490', '#073947'], cat: 'tech', priceLabel: '◎900', blurb: 'An efficient fridge from a trusted seller.' },
      { id: 'mk_bike', title: 'E-bike', subtitle: 'Barely used', emoji: '🚲', bg: ['#4A044E', '#240127'], cat: 'vehicles', priceLabel: '◎2100', blurb: 'A barely-used e-bike. ONE arranges the handover.' },
    ],
  },
  mixstar: {
    label: 'Passes',
    categories: [{ id: 'all', label: 'All' }, { id: 'passes', label: 'Passes', emoji: '🎟️' }, { id: 'chars', label: 'Characters', emoji: '🎭' }, { id: 'merch', label: 'Merch', emoji: '👕' }],
    items: [
      { id: 'ms_season', title: 'Season Pass', subtitle: 'All shows', emoji: '🎟️', bg: ['#6D28D9', '#2E1065'], cat: 'passes', priceLabel: '◎150', blurb: 'Vote and watch across every MixStar show this season.' },
      { id: 'ms_star', title: 'Custom star', subtitle: 'Your AI contestant', emoji: '🎭', bg: ['#9D174D', '#4A0E27'], cat: 'chars', priceLabel: '◎400', blurb: 'Design your own AI contestant and enter it into a show.' },
      { id: 'ms_tee', title: 'Show tee', subtitle: 'Limited', emoji: '👕', bg: ['#1F2937', '#0B0F19'], cat: 'merch', priceLabel: '◎80', blurb: 'Limited show merch, shipped to you.' },
    ],
  },
  xit: {
    label: 'Collectibles',
    categories: [{ id: 'all', label: 'All' }, { id: 'art', label: 'Art', emoji: '🖼️' }, { id: 'memes', label: 'Memes', emoji: '😂' }],
    items: [
      { id: 'xc_jacket', title: 'Jacket #1', subtitle: '1 of 100', emoji: '🧥', bg: ['#14532D', '#0A2A17'], cat: 'art', priceLabel: '◎600', blurb: 'A numbered collectible from the JACKET drop.' },
      { id: 'xc_frog', title: 'Frog OG', subtitle: 'Rare', emoji: '🐸', bg: ['#166534', '#0A2A17'], cat: 'memes', priceLabel: '◎250', blurb: 'An OG meme collectible on Xit.' },
    ],
  },
  sodex: {
    label: 'Library',
    categories: [{ id: 'all', label: 'All' }, { id: 'courses', label: 'Courses', emoji: '🎓' }, { id: 'books', label: 'Books', emoji: '📕' }],
    items: [
      { id: 'sd_course', title: 'Relativity 101', subtitle: '6 lessons', emoji: '🎓', bg: ['#1E40AF', '#0F1F4D'], cat: 'courses', priceLabel: '◎120', blurb: 'A guided course on Einstein and relativity.' },
      { id: 'sd_book', title: 'On Abraham', subtitle: 'Collected', emoji: '📕', bg: ['#4A044E', '#240127'], cat: 'books', priceLabel: '◎60', blurb: 'Collected sources and interpretations on Abraham.' },
      { id: 'sd_cert', title: 'Teacher cert', subtitle: 'Verified', emoji: '📜', bg: ['#065F46', '#032A20'], cat: 'courses', priceLabel: '◎200', blurb: 'Get verified to teach paid sessions on Sodex.' },
    ],
  },
};

export interface PersonChip { id: string; emoji: string; name: string; meta: string; cat?: string; }
export interface EventChip { id: string; emoji: string; title: string; meta: string; bg?: [string, string]; live?: boolean; cat?: string; }
export interface StatTile { k: string; label: string; value: string; delta?: string; }
export interface FeedLine { id: string; emoji: string; text: string; }

export interface HomeExtras {
  people: { label: string; categories?: HomeCategory[]; items: PersonChip[] };
  events: { label: string; categories?: HomeCategory[]; items: EventChip[] };
  stats: { label: string; tiles: StatTile[] };
  feed: { label: string; lines: FeedLine[] };
}

export const HOME_EXTRAS: Record<'one01' | ProductId, HomeExtras> = {
  one01: {
    people: {
      label: 'Makers',
      categories: [
        { id: 'all', label: 'All' },
        { id: 'builders', label: 'Builders', emoji: '🧑‍💻' },
        { id: 'creators', label: 'Creators', emoji: '🎨' },
        { id: 'agents', label: 'Agents', emoji: '🤖' },
        { id: 'orgs', label: 'Orgs', emoji: '🏢' },
      ],
      items: [
        { id: 'm1', emoji: '🧑‍💻', name: 'devk', meta: '3 products', cat: 'builders' },
        { id: 'm2', emoji: '👩‍🎨', name: 'lune', meta: 'Creator · ⟡21k', cat: 'creators' },
        { id: 'm3', emoji: '🧑‍🚀', name: 'orbit', meta: 'Agents', cat: 'agents' },
        { id: 'm4', emoji: '👩‍💼', name: 'mira', meta: 'Org · verified', cat: 'orgs' },
        { id: 'm5', emoji: '🧑‍🔧', name: 'bolt', meta: 'Protocols', cat: 'builders' },
      ],
    },
    events: {
      label: 'Launches',
      categories: [
        { id: 'all', label: 'All' },
        { id: 'games', label: 'Games', emoji: '🎮' },
        { id: 'shows', label: 'Shows', emoji: '📺' },
        { id: 'market', label: 'Market', emoji: '🛒' },
        { id: 'orgs', label: 'Orgs', emoji: '🪪' },
      ],
      items: [
        { id: 'e1', emoji: '🚀', title: 'Winzi season reset', meta: 'Monday · UTC', bg: ['#3B5BDB', '#1E2A6B'], live: true, cat: 'games' },
        { id: 'e2', emoji: '🏝️', title: 'MixStar S1 finale', meta: 'Sunday night', bg: ['#6D28D9', '#2E1065'], cat: 'shows' },
        { id: 'e3', emoji: '🛒', title: 'New Market feeds', meta: 'Live now', bg: ['#0E7C5A', '#06331F'], live: true, cat: 'market' },
        { id: 'e4', emoji: '🪪', title: 'Verified orgs wave', meta: 'This week', bg: ['#B45309', '#5C2A06'], cat: 'orgs' },
      ],
    },
    stats: {
      label: 'Platform stats', tiles: [
        { k: 'flow', label: 'Credits flowing', value: '⟡3.1M', delta: '+4.2%' },
        { k: 'accounts', label: 'Accounts', value: '128k', delta: '+1.1%' },
        { k: 'active', label: 'Active now', value: '6,240', delta: '+3.0%' },
        { k: 'products', label: 'Live products', value: '4' },
      ],
    },
    feed: {
      label: 'Across ONE01', lines: [
        { id: 'f1', emoji: '🏓', text: 'ace_27 won ⟡840 on Winzi' },
        { id: 'f2', emoji: '📺', text: 'a MixStar bet settled ⟡294' },
        { id: 'f3', emoji: '◎', text: 'a process reached a provider' },
        { id: 'f4', emoji: '🧱', text: 'a creation earned ⟡30' },
        { id: 'f5', emoji: '🪙', text: 'lune topped up ⟡1,000' },
        { id: 'f6', emoji: '📈', text: 'Winzi shares up 7.5%' },
        { id: 'f7', emoji: '🤖', text: 'orbit published an Agent' },
      ],
    },
  },
  one: {
    people: {
      label: 'Providers',
      categories: [
        { id: 'all', label: 'All' },
        { id: 'gov', label: 'Government', emoji: '🏛️' },
        { id: 'auto', label: 'Auto', emoji: '🚗' },
        { id: 'repairs', label: 'Repairs', emoji: '🔧' },
        { id: 'health', label: 'Health', emoji: '🏥' },
        { id: 'finance', label: 'Finance', emoji: '📑' },
      ],
      items: [
        { id: 'p1', emoji: '🏛️', name: 'City Licensing', meta: '★ 4.8', cat: 'gov' },
        { id: 'p2', emoji: '🚗', name: 'AutoDeal Co', meta: '★ 4.6', cat: 'auto' },
        { id: 'p3', emoji: '🔧', name: 'QuickFix', meta: '★ 4.9', cat: 'repairs' },
        { id: 'p4', emoji: '🏥', name: 'HealthLine', meta: '★ 4.7', cat: 'health' },
        { id: 'p5', emoji: '📑', name: 'TaxDesk', meta: '★ 4.5', cat: 'finance' },
      ],
    },
    events: {
      label: 'Coming up',
      categories: [
        { id: 'all', label: 'All' },
        { id: 'gov', label: 'Government', emoji: '🏛️' },
        { id: 'auto', label: 'Auto', emoji: '🚗' },
        { id: 'repairs', label: 'Repairs', emoji: '🔧' },
      ],
      items: [
        { id: 'e1', emoji: '🪪', title: 'License — step 2', meta: 'Provider replying', bg: ['#065F46', '#032A20'], live: true, cat: 'gov' },
        { id: 'e2', emoji: '🚗', title: 'Car viewing', meta: 'Tomorrow · 16:00', bg: ['#1E40AF', '#0F1F4D'], cat: 'auto' },
        { id: 'e3', emoji: '🔧', title: 'Handyman quote', meta: 'Due today', bg: ['#374151', '#1F2937'], cat: 'repairs' },
      ],
    },
    stats: {
      label: 'Your ONE', tiles: [
        { k: 'active', label: 'Active processes', value: '3' },
        { k: 'reached', label: 'Providers reached', value: '7', delta: '+2' },
        { k: 'saved', label: 'Saved via ONE', value: '⟡2,400' },
        { k: 'priv', label: 'Kept private', value: '92%' },
      ],
    },
    feed: {
      label: 'Live', lines: [
        { id: 'f1', emoji: '📨', text: 'your ONE reached a provider' },
        { id: 'f2', emoji: '🔒', text: 'only city + budget were shared' },
        { id: 'f3', emoji: '💬', text: 'a quote came back' },
        { id: 'f4', emoji: '✅', text: 'a step completed' },
        { id: 'f5', emoji: '🪪', text: 'license renewal advanced' },
        { id: 'f6', emoji: '🤝', text: 'a provider accepted' },
      ],
    },
  },
  winzi: {
    people: {
      label: 'Players',
      categories: [
        { id: 'all', label: 'All' },
        { id: 'top', label: 'Top', emoji: '🏆' },
        { id: 'friends', label: 'Friends', emoji: '👥' },
        { id: 'rivals', label: 'Rivals', emoji: '⚔️' },
      ],
      items: [
        { id: 'p1', emoji: '🥇', name: 'ace_27', meta: '⟡12,480', cat: 'top' },
        { id: 'p2', emoji: '🥈', name: 'nova', meta: '⟡11,905', cat: 'top' },
        { id: 'p3', emoji: '🥉', name: 'k1ng', meta: '⟡10,772', cat: 'rivals' },
        { id: 'p4', emoji: '🎮', name: 'zephyr', meta: '⟡9,310', cat: 'friends' },
        { id: 'p5', emoji: '⚡', name: 'pulse', meta: '⟡8,540', cat: 'friends' },
      ],
    },
    events: {
      label: 'Tournaments',
      categories: [
        { id: 'all', label: 'All' },
        { id: 'cups', label: 'Cups', emoji: '🏆' },
        { id: 'duels', label: 'Duels', emoji: '⚔️' },
        { id: 'brackets', label: 'Brackets', emoji: '🎟️' },
      ],
      items: [
        { id: 'e1', emoji: '🏆', title: 'Neon Cup', meta: '⟡50k pool · starts 2h', bg: ['#3B5BDB', '#1E2A6B'], live: true, cat: 'cups' },
        { id: 'e2', emoji: '⚔️', title: 'Duel ladder', meta: 'Live now', bg: ['#14532D', '#0A2A17'], live: true, cat: 'duels' },
        { id: 'e3', emoji: '🎟️', title: 'Bracket night', meta: 'Tonight · 21:00', bg: ['#7C2D12', '#3B1206'], cat: 'brackets' },
        { id: 'e4', emoji: '🏓', title: 'Pong rush', meta: 'Weekend', bg: ['#3730A3', '#1E1B4B'], cat: 'duels' },
      ],
    },
    stats: {
      label: 'Winzi stats', tiles: [
        { k: 'play', label: 'Credits in play', value: '⟡1.2M', delta: '+6.1%' },
        { k: 'players', label: 'Players', value: '48k' },
        { k: 'live', label: 'Live matches', value: '312', delta: '+18' },
        { k: 'pots', label: 'Pots today', value: '⟡86k' },
      ],
    },
    feed: {
      label: 'Live on Winzi', lines: [
        { id: 'f1', emoji: '🏓', text: 'ace_27 won ⟡840 in Pong' },
        { id: 'f2', emoji: '⚔️', text: 'a duel started for ⟡200' },
        { id: 'f3', emoji: '🎯', text: 'nova entered Neon Cup' },
        { id: 'f4', emoji: '💎', text: 'k1ng climbed to Diamond' },
        { id: 'f5', emoji: '🏆', text: 'Bracket night filled up' },
        { id: 'f6', emoji: '💰', text: 'pulse cashed out ⟡1,120' },
        { id: 'f7', emoji: '🔥', text: 'zephyr on a 7 win streak' },
      ],
    },
  },
  mixstar: {
    people: {
      label: 'Contestants',
      categories: [
        { id: 'all', label: 'All' },
        { id: 'leading', label: 'Leading', emoji: '📈' },
        { id: 'rising', label: 'Rising', emoji: '🌟' },
        { id: 'wildcard', label: 'Wildcard', emoji: '🃏' },
      ],
      items: [
        { id: 'c1', emoji: '🧑‍🎤', name: 'Remy', meta: '28% · 3.6×', cat: 'rising' },
        { id: 'c2', emoji: '👩‍🎤', name: 'Nalee', meta: '34% · 2.9×', cat: 'leading' },
        { id: 'c3', emoji: '🧑‍🎨', name: 'Kofi', meta: '21% · 4.8×', cat: 'rising' },
        { id: 'c4', emoji: '👨‍🚀', name: 'Vex', meta: '17% · 5.9×', cat: 'wildcard' },
      ],
    },
    events: {
      label: 'Airing now',
      categories: [
        { id: 'all', label: 'All' },
        { id: 'live', label: 'Live', emoji: '🔴' },
        { id: 'upcoming', label: 'Upcoming', emoji: '📅' },
      ],
      items: [
        { id: 'e1', emoji: '🔴', title: 'Episode 4 — Immunity', meta: 'Voting open', bg: ['#9D174D', '#4A0E27'], live: true, cat: 'live' },
        { id: 'e2', emoji: '🎬', title: 'Backstage cut', meta: 'In 20 min', bg: ['#5B21B6', '#2E1065'], cat: 'upcoming' },
        { id: 'e3', emoji: '🏝️', title: 'Villa finale', meta: 'Sunday', bg: ['#166534', '#0A2A17'], cat: 'upcoming' },
      ],
    },
    stats: {
      label: 'Show stats', tiles: [
        { k: 'watch', label: 'Watching now', value: '13k', delta: '+1.4k' },
        { k: 'votes', label: 'Votes cast', value: '2.4M' },
        { k: 'pool', label: 'Prize pool', value: '⟡40k' },
        { k: 'live', label: 'Live shows', value: '6' },
      ],
    },
    feed: {
      label: 'Live on MixStar', lines: [
        { id: 'f1', emoji: '🗳️', text: 'someone bet ⟡50 on Vex' },
        { id: 'f2', emoji: '📈', text: 'Nalee took the lead' },
        { id: 'f3', emoji: '🛡️', text: 'a save token was used' },
        { id: 'f4', emoji: '🔴', text: 'Episode 4 is live' },
        { id: 'f5', emoji: '💸', text: 'a ⟡294 bet just paid out' },
        { id: 'f6', emoji: '🌟', text: 'Remy trending in Comedy' },
        { id: 'f7', emoji: '🎭', text: 'Kofi pulled an upset' },
      ],
    },
  },
  xit: {
    people: {
      label: 'Traders',
      categories: [
        { id: 'all', label: 'All' },
        { id: 'whales', label: 'Whales', emoji: '🐋' },
        { id: 'snipers', label: 'Snipers', emoji: '🎯' },
        { id: 'friends', label: 'Friends', emoji: '👥' },
      ],
      items: [
        { id: 'xt1', emoji: '🦍', name: 'degen_q', meta: '+⟡18,400 · 7d', cat: 'whales' },
        { id: 'xt2', emoji: '⚡', name: 'zero', meta: 'Sniper · 92% hit', cat: 'snipers' },
        { id: 'xt3', emoji: '📈', name: 'tape', meta: 'News-first', cat: 'friends' },
        { id: 'xt4', emoji: '🐋', name: 'mega', meta: '+⟡64,100 · 30d', cat: 'whales' },
        { id: 'xt5', emoji: '🎯', name: 'pre', meta: 'Launch sniper', cat: 'snipers' },
      ],
    },
    events: {
      label: 'Trending',
      categories: [
        { id: 'all', label: 'All' },
        { id: 'politics', label: 'Politics', emoji: '🏛️' },
        { id: 'animals', label: 'Animals', emoji: '🐸' },
        { id: 'tech', label: 'Tech', emoji: '💻' },
      ],
      items: [
        { id: 'xe1', emoji: '🧥', title: 'NVIDIA CEO returns', meta: 'JACKET +240%', bg: ['#14532D', '#0A2A17'], live: true, cat: 'tech' },
        { id: 'xe2', emoji: '♾️', title: 'Fortnite: Infinite season', meta: 'INFINITE $614K', bg: ['#1E3A8A', '#0F1F4D'], live: true, cat: 'tech' },
        { id: 'xe3', emoji: '🏛️', title: 'Debate night', meta: 'OVAL heating up', bg: ['#7C2D12', '#3B1206'], cat: 'politics' },
        { id: 'xe4', emoji: '🐸', title: 'Pond meta revival', meta: 'FROG +88%', bg: ['#166534', '#0A2A17'], cat: 'animals' },
      ],
    },
    stats: {
      label: 'Xit stats',
      tiles: [
        { k: 'vol', label: 'Volume 24h', value: '$4.8M', delta: '+12%' },
        { k: 'tokens', label: 'Live tokens', value: '128' },
        { k: 'traders', label: 'Traders', value: '9,310', delta: '+3%' },
        { k: 'gain', label: 'Top gainer', value: 'JACKET', delta: '+240%' },
      ],
    },
    feed: {
      label: 'Live on Xit',
      lines: [
        { id: 'xf1', emoji: '🧥', text: 'JACKET crossed $1M market cap' },
        { id: 'xf2', emoji: '🟢', text: 'a buy of ⟡2,400 hit INFINITE' },
        { id: 'xf3', emoji: '🛡️', text: 'a hedge pool opened for Politics' },
        { id: 'xf4', emoji: '🚀', text: 'FROG launched 4m ago' },
        { id: 'xf5', emoji: '📈', text: 'BULL up 22% on the rate cut' },
        { id: 'xf6', emoji: '💸', text: 'zero took profit on OSCAR' },
      ],
    },
  },
  sodex: {
    people: {
      label: 'Scholars',
      categories: [
        { id: 'all', label: 'All' },
        { id: 'teachers', label: 'Teachers', emoji: '🎓' },
        { id: 'students', label: 'Students', emoji: '📖' },
        { id: 'top', label: 'Top', emoji: '⭐' },
      ],
      items: [
        { id: 'ss1', emoji: '✡️', name: 'R. Noam', meta: 'Teacher · ★ 4.9', cat: 'teachers' },
        { id: 'ss2', emoji: '🔬', name: 'prof_lee', meta: 'Teacher · Science', cat: 'teachers' },
        { id: 'ss3', emoji: '🎨', name: 'aria', meta: 'Sources · Art', cat: 'top' },
        { id: 'ss4', emoji: '📖', name: 'dov', meta: 'Learning · 12 cards', cat: 'students' },
        { id: 'ss5', emoji: '🧑‍🏫', name: 'mira', meta: 'Teacher · Philosophy', cat: 'teachers' },
      ],
    },
    events: {
      label: 'Live sessions',
      categories: [
        { id: 'all', label: 'All' },
        { id: 'live', label: 'Live', emoji: '🔴' },
        { id: 'upcoming', label: 'Upcoming', emoji: '📅' },
      ],
      items: [
        { id: 'se1', emoji: '✡️', title: 'Abraham: the call', meta: 'Live · 40 in', bg: ['#4A044E', '#240127'], live: true, cat: 'live' },
        { id: 'se2', emoji: '🧠', title: 'Relativity, simply', meta: 'In 30 min', bg: ['#1E40AF', '#0F1F4D'], cat: 'upcoming' },
        { id: 'se3', emoji: '📜', title: 'Socratic method lab', meta: 'Tonight · 21:00', bg: ['#374151', '#1F2937'], cat: 'upcoming' },
      ],
    },
    stats: {
      label: 'Sodex stats',
      tiles: [
        { k: 'learners', label: 'Learners', value: '24k', delta: '+5%' },
        { k: 'topics', label: 'Topics', value: '312' },
        { k: 'sessions', label: 'Live sessions', value: '18', delta: '+4' },
        { k: 'earned', label: 'Paid to teachers', value: '⟡96k' },
      ],
    },
    feed: {
      label: 'Live on Sodex',
      lines: [
        { id: 'sf1', emoji: '🎓', text: 'R. Noam opened a live session' },
        { id: 'sf2', emoji: '📘', text: 'someone finished the Einstein track' },
        { id: 'sf3', emoji: '✍️', text: 'a chidush was added to Abraham' },
        { id: 'sf4', emoji: '📜', text: '3 sources linked to Renaissance' },
        { id: 'sf5', emoji: '💰', text: 'prof_lee earned ⟡320 teaching' },
        { id: 'sf6', emoji: '⭐', text: 'Da Vinci card hit 2.1k learners' },
      ],
    },
  },
};

/* ───────────────────────────── Network (followers / following) ───────────────────────────── */

export interface Person {
  id: string;
  name: string;
  handle: string;
  emoji: string;
  accent: string;
  /** Short line under the name (what they do on ONE01). */
  meta: string;
  /** This person follows your ONE. */
  followsYou: boolean;
  /** Seed: you follow them by default (store overrides can change it). */
  followsBack: boolean;
  /** One-line bio shown on their ONE (person profile). */
  bio?: string;
  /** Products / roles they're known for — rendered as chips on their profile. */
  tags?: string[];
}

/** A curated slice of the people around your ONE (the "128" is the full community). */
export const NETWORK: Person[] = [
  { id: 'nova', name: 'nova', handle: '@nova', emoji: '🛰️', accent: '#6366F1', meta: 'Just followed your ONE', followsYou: true, followsBack: false, bio: 'Signal-hunter. Maps new ONEs the day they go live.', tags: ['ONE', 'Xit'] },
  { id: 'lune', name: 'lune', handle: '@lune', emoji: '👩‍🎨', accent: '#8B5CF6', meta: 'Creator · ⟡21k earned', followsYou: true, followsBack: true, bio: 'Illustrator building a MixStar show one frame at a time.', tags: ['MixStar', 'Creator'] },
  { id: 'bolt', name: 'bolt', handle: '@bolt', emoji: '🧑‍🔧', accent: '#F59E0B', meta: 'Builds protocols', followsYou: true, followsBack: false, bio: 'Writes the rails everyone else builds on.', tags: ['ONE', 'Sodex'] },
  { id: 'remy', name: 'Remy', handle: '@remy', emoji: '🎭', accent: '#8B5CF6', meta: 'MixStar · Comedy', followsYou: true, followsBack: true, bio: 'Stand-up on MixStar. Here for the bits.', tags: ['MixStar'] },
  { id: 'kofi', name: 'Kofi', handle: '@kofi', emoji: '🏓', accent: '#F9D800', meta: 'Winzi · Gold I', followsYou: true, followsBack: false, bio: 'Table-tennis grinder. Gold I and climbing.', tags: ['Winzi'] },
  { id: 'mira', name: 'mira', handle: '@mira', emoji: '👩‍💼', accent: '#10B981', meta: 'Verified org', followsYou: true, followsBack: true, bio: 'Verified org running real processes through ONE.', tags: ['ONE', 'Sodex'] },
  { id: 'orbit', name: 'orbit', handle: '@orbit', emoji: '🧑‍🚀', accent: '#6366F1', meta: 'Agents & automations', followsYou: true, followsBack: false, bio: 'Ships little agents that do the boring parts.', tags: ['ONE', 'Xit'] },
  { id: 'vex', name: 'Vex', handle: '@vex', emoji: '🔥', accent: '#EF4444', meta: 'MixStar · Survive', followsYou: true, followsBack: false, bio: 'Survival-mode regular. Never folds.', tags: ['MixStar', 'Winzi'] },
  { id: 'devk', name: 'devk', handle: '@devk', emoji: '🧑‍💻', accent: '#10B981', meta: 'Ships 3 products', followsYou: false, followsBack: true, bio: 'Three products live, two more in the oven.', tags: ['Creator', 'Xit'] },
  { id: 'zara', name: 'Zara', handle: '@zara', emoji: '🎤', accent: '#8B5CF6', meta: 'MixStar · Music', followsYou: false, followsBack: true, bio: 'Makes music on MixStar. Loud.', tags: ['MixStar'] },
  { id: 'pulse', name: 'pulse', handle: '@pulse', emoji: '⚡', accent: '#F59E0B', meta: 'Winzi streamer', followsYou: false, followsBack: true, bio: 'Streams Winzi runs most nights.', tags: ['Winzi'] },
  { id: 'sol', name: 'sol', handle: '@sol', emoji: '🌞', accent: '#10B981', meta: 'ONE power user', followsYou: false, followsBack: true, bio: 'Power-uses ONE for everything. Early.', tags: ['ONE'] },
];

/* ───────────────────────────── Hub (ONE01 landing) copy ───────────────────────────── */

export const HUB = {
  name: 'ONE01',
  tagline: 'The shared layer for makers & fans',
  intro: 'Brands, landing pages, and live products meet in one automated marketplace. Same wallet, identity, and rails — every app, one account.',
  stats: [
    { label: 'Live products', value: '4' },
    { label: 'Same rails', value: '1' },
    { label: 'Your account', value: '◉' },
  ],
};
