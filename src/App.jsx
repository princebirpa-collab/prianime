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
import { installPriSmartExperience } from '@/lib/priSmart';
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

const routeMeta = {
  "/": ["PRI-ANIME — Anime Discovery", "Discover anime, explore trending titles and follow seasonal releases."],
  "/browse": ["Browse Anime — PRI-ANIME", "Explore anime catalogue, genres, popular and seasonal titles."],
  "/watch": ["Watch — PRI-ANIME", "Explore videos and official viewing sources."],
  "/library": ["Your Library — PRI-ANIME", "Your saved anime and viewing list."],
  "/settings": ["Settings — PRI-ANIME", "Manage your PRI-ANIME preferences."],
  "/music": ["Anime Music — PRI-ANIME", "Explore anime music."],
  "/games": ["Anime Games — PRI-ANIME", "Play anime-themed games."],
  "/reels": ["Anime Reels — PRI-ANIME", "Browse short anime-related clips."],
  "/manhwa": ["Manhwa — PRI-ANIME", "Explore manhwa titles."],
  "/community": ["Community — PRI-ANIME", "Community discussion and posts."],
  "/policy": ["Policy — PRI-ANIME", "Privacy and site policies."],
  "/about-owner": ["About Owner — PRI-ANIME", "About the creator of PRI-ANIME."]
};
function RouteMetadata() {
  const { pathname } = useLocation();
  const [title, description] = routeMeta[pathname] || (pathname.startsWith("/anime/") ? ["Anime title — PRI-ANIME", "Anime details, ratings, release information and official sources."] : ["PRI-ANIME", "Anime discovery and catalogue."]);
  useEffect(() => {
    document.title = title;
    const ensure = (selector, create, attr, value) => { let el = document.head.querySelector(selector); if (!el) { el = document.createElement(create); document.head.appendChild(el); } el.setAttribute(attr, value); return el; };
    ensure('meta[name="description"]', "meta", "name", "description").setAttribute("content", description);
    ensure('meta[property="og:title"]', "meta", "property", "og:title").setAttribute("content", title);
    ensure('meta[property="og:description"]', "meta", "property", "og:description").setAttribute("content", description);
    ensure('meta[property="og:type"]', "meta", "property", "og:type").setAttribute("content", pathname.startsWith("/anime/") ? "article" : "website");
    let canonical = document.head.querySelector('link[rel="canonical"]'); if (!canonical) { canonical = document.createElement("link"); canonical.rel = "canonical"; document.head.appendChild(canonical); }
    canonical.href = "https://pri-ani-anime.vercel.app" + pathname;
  }, [pathname, title, description]);
  return null;
}
const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings, authError, navigateToLogin } = useAuth();
  if (window.location.pathname === '/about-owner') {
    return <Suspense fallback={<div role="status" className="grid min-h-[100dvh] place-items-center bg-[#05040b] text-sm text-white/70">Loading About Owner…</div>}><Routes><Route path="/about-owner" element={<AboutOwner />} /></Routes></Suspense>;
  }
  if (isLoadingPublicSettings || isLoadingAuth) return <div className="fixed inset-0 flex items-center justify-center"><div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin"></div></div>;
  if (authError) { if (authError.type === 'user_not_registered') return <UserNotRegisteredError />; else if (authError.type === 'auth_required') { navigateToLogin(); return null; } }
  return <Suspense fallback={<div role="status" className="grid min-h-[50vh] place-items-center text-sm text-muted-foreground">Loading PRI-ANIME…</div>}><Routes><Route element={<Layout />}>
    <Route path="/" element={<Home />} /><Route path="/shop" element={<Shop />} /><Route path="/music" element={<MusicHub />} /><Route path="/games" element={<GameHub />} /><Route path="/browse" element={<Browse />} /><Route path="/category/:slug" element={<Category />} /><Route path="/anime/:id" element={<AnimeDetail />} /><Route path="/anilist-player/:id" element={<AniListPlayer />} /><Route path="/megaplay-server/:episodeId/:language?" element={<MegaPlayServerPage />} /><Route path="/reels" element={<Reels />} /><Route path="/watch" element={<Videos />} /><Route path="/watch/:id" element={<Watch />} /><Route path="/about-owner" element={<AboutOwner />} /><Route path="/library" element={<Library />} /><Route path="/settings" element={<Settings />} /><Route path="/admin" element={<Admin />} /><Route path="/policy" element={<Policy />} /><Route path="/missions" element={<Missions />} /><Route path="/arena" element={<Arena />} /><Route path="/watch-party" element={<WatchParty />} /><Route path="/manhwa" element={<Manhwa />} /></Route><Route path="*" element={<PageNotFound />} /></Routes></Suspense>;
};
function App() { useEffect(() => installPriSmartExperience(), []); return <ThemeProvider><IntroOverlay /><SeasonalSnowfall /><AuthProvider><QueryClientProvider client={queryClientInstance}><Router><RouteMetadata /><ScrollToTop /><AuthenticatedApp /></Router><Toaster /></QueryClientProvider></AuthProvider></ThemeProvider>; }
export default App
