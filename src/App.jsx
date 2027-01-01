import { lazy, Suspense, useEffect } from 'react';
import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { BrowserRouter as Router, Route, Routes, useLocation } from 'react-router-dom';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';
import ScrollToTop from './components/ScrollToTop';
import { ThemeProvider } from '@/lib/theme';
import Layout from '@/components/layout/Layout';
import IntroOverlay from '@/components/IntroOverlay';
import SeasonalSnowfall from '@/components/SeasonalSnowfall';
import GlobalFluidCursor from '@/components/fluid-cursor-kit/GlobalFluidCursor';
import CursorSettingsCorner from '@/components/fluid-cursor-kit/CursorSettingsCorner';
import { installPriSmartExperience } from '@/lib/priSmart';
import PrivateGate from '@/components/PrivateGate';
import PrivateIntro from '@/components/PrivateIntro';
import { AmbientPrefsProvider } from '@/components/player/ambient';
import WatchHistorySync from '@/components/WatchHistorySync';
const Player = lazy(() => import('@/pages/Player'));
const AbyssPlayer = lazy(() => import('@/pages/AbyssPlayer'));
const Home = lazy(() => import('@/pages/Home'));
const Browse = lazy(() => import('@/pages/Browse'));
const Category = lazy(() => import('@/pages/Category'));
const AnimeDetail = lazy(() => import('@/pages/AnimeDetail'));
const Reels = lazy(() => import('@/pages/Reels'));
const Videos = lazy(() => import('@/pages/Videos'));
const Watch = lazy(() => import('@/pages/Watch'));
const AniListPlayer = lazy(() => import('@/pages/AniListPlayer'));
const MegaPlayServerPage = lazy(() => import('@/pages/MegaPlayServerPage'));
const AboutOwner = lazy(() => import('@/pages/AboutOwner'));
const Library = lazy(() => import('@/pages/Library'));
const Settings = lazy(() => import('@/pages/Settings'));
const Admin = lazy(() => import('@/pages/Admin'));
const Policy = lazy(() => import('@/pages/Policy'));
const Missions = lazy(() => import('@/pages/Missions'));
const Arena = lazy(() => import('@/pages/Arena'));
const WatchParty = lazy(() => import('@/pages/WatchParty'));
const Manhwa = lazy(() => import('@/pages/Manhwa'));
const Shop = lazy(() => import('@/pages/Shop'));
const MusicHub = lazy(() => import('@/pages/MusicHub'));
const GameHub = lazy(() => import('@/pages/GameHub'));
const MediaCatalogue = lazy(() => import('@/pages/MediaCatalogue'));
const MediaDetail = lazy(() => import('@/pages/MediaDetail'));
const ReleaseCalendar = lazy(() => import('@/pages/ReleaseCalendar'));
const StreamCommunity = lazy(() => import('@/pages/StreamCommunity'));

const AuthenticatedApp = () => {
  const { pathname } = useLocation();
  const normalizedPath = pathname.endsWith('/') && pathname.length > 1 ? pathname.slice(0, -1) : pathname;
  const { isLoadingAuth, isLoadingPublicSettings, authError, navigateToLogin } = useAuth();
  if (normalizedPath === '/player.php') {
    return <Suspense fallback={<div role="status" className="grid min-h-screen place-items-center bg-black text-sm text-white/70">Loading Abyss player…</div>}><Routes><Route path="/player.php" element={<AbyssPlayer />} /></Routes></Suspense>;
  }
  if (normalizedPath === '/player') {
    return <Suspense fallback={<div role="status" className="grid min-h-screen place-items-center bg-black text-sm text-white/70">Loading player…</div>}><Routes><Route path="/player" element={<Player />} /></Routes></Suspense>;
  }
  if (normalizedPath === '/about-owner') {
    return <Suspense fallback={<div role="status" className="grid min-h-[100dvh] place-items-center bg-[#05040b] text-sm text-white/70">Loading About Owner…</div>}><Routes><Route path="/about-owner" element={<AboutOwner />} /></Routes></Suspense>;
  }
  if (isLoadingPublicSettings || isLoadingAuth) return <div className="fixed inset-0 flex items-center justify-center"><div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin"></div></div>;
  if (authError) { if (authError.type === 'user_not_registered') return <UserNotRegisteredError />; else if (authError.type === 'auth_required') { navigateToLogin(); return null; } }
  return <Suspense fallback={<div role="status" className="grid min-h-[50vh] place-items-center text-sm text-muted-foreground">Loading PRI-ANIME…</div>}><Routes><Route element={<Layout />}>
    <Route path="/" element={<Home />} /><Route path="/shop" element={<Shop />} /><Route path="/music" element={<MusicHub />} /><Route path="/games" element={<GameHub />} /><Route path="/browse" element={<Browse />} /><Route path="/shows" element={<MediaCatalogue kind="tv" />} /><Route path="/releases" element={<ReleaseCalendar />} /><Route path="/community" element={<StreamCommunity />} /><Route path="/media/:kind/:id" element={<MediaDetail />} /><Route path="/movies" element={<MediaCatalogue kind="movie" />} /><Route path="/category/:slug" element={<Category />} /><Route path="/anime/:id" element={<AnimeDetail />} /><Route path="/anilist-player/:id" element={<AniListPlayer />} /><Route path="/megaplay-server/:episodeId/:language?" element={<MegaPlayServerPage />} /><Route path="/reels" element={<Reels />} /><Route path="/watch" element={<Videos />} /><Route path="/watch/:id" element={<Watch />} /><Route path="/about-owner" element={<AboutOwner />} /><Route path="/library" element={<Library />} /><Route path="/settings" element={<Settings />} /><Route path="/admin" element={<Admin />} /><Route path="/policy" element={<Policy />} /><Route path="/missions" element={<Missions />} /><Route path="/arena" element={<Arena />} /><Route path="/watch-party" element={<WatchParty />} /><Route path="/manhwa" element={<Manhwa />} /></Route><Route path="*" element={<PageNotFound />} /></Routes></Suspense>;
};
function App() { useEffect(() => installPriSmartExperience(), []); return <AmbientPrefsProvider><ThemeProvider><SeasonalSnowfall /><Router><ScrollToTop /><PrivateGate><IntroOverlay /><AuthProvider><QueryClientProvider client={queryClientInstance}><AuthenticatedApp /><WatchHistorySync /></QueryClientProvider></AuthProvider></PrivateGate></Router><GlobalFluidCursor /><CursorSettingsCorner /><Toaster /></ThemeProvider></AmbientPrefsProvider>; }
export default App
