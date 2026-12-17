import { useMemo, useState } from "react";
import { Chat, Channel, ChannelList, Window, ChannelHeader, MessageList, MessageComposer, Thread, useCreateChatClient } from "stream-chat-react";
import { MessageCircle, Users, Hash, ShieldCheck, LoaderCircle, House, Search, ChartNoAxesColumn, Activity, UserRound } from "lucide-react";
import "stream-chat-react/dist/css/index.css";
import "./stream-community.css";
import { useProfile } from "@/lib/profile";

const apiKey = import.meta.env.VITE_STREAM_API_KEY || "strm_pk_en7d2kkawhur";
const tokenEndpoint = "/api/stream-token";
const tabs = [{ name: "Home", icon: House, href: "/" }, { name: "Search", icon: Search, href: "/browse" }, { name: "Insights", icon: ChartNoAxesColumn, href: "/library" }, { name: "Activity", icon: Activity, href: "/community" }, { name: "Profile", icon: UserRound, href: "/settings" }];

function FlowNavigation() {
  const [active, setActive] = useState(3);
  return <nav className="flow-glass-nav" aria-label="PRI-ANI-ANIME navigation">{tabs.map((tab, i) => { const Icon = tab.icon; return <a key={tab.name} href={tab.href} className={active === i ? "flow-tab is-active" : "flow-tab"} onClick={() => setActive(i)} aria-current={active === i ? "page" : undefined}><span className="flow-bead"><Icon size={22} strokeWidth={1.8}/></span><span className="flow-tab-label">{tab.name}</span></a>; })}</nav>;
}

function DiscordMark() {
  return <div className="stream-brand-mark discord-mark" aria-label="Discord community"><svg viewBox="0 0 24 24" role="img" aria-hidden="true"><path fill="currentColor" d="M19.7 5.2a17 17 0 0 0-4.2-1.3l-.5 1a15 15 0 0 0-6 0l-.5-1a17 17 0 0 0-4.2 1.3C1.7 9 1 12.7 1.4 16.4a17 17 0 0 0 5.1 2.6l1.1-1.8-1.7-.8.4-.3a12 12 0 0 0 11.4 0l.4.3-1.7.8 1.1 1.8a17 17 0 0 0 5.1-2.6c.5-4.3-.8-8-3.9-11.2ZM8.8 14.6c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Zm6.4 0c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Z"/></svg></div>;
}

export default function StreamCommunity() {
  const [profile] = useProfile();
  const user = useMemo(() => ({ id: profile.id, name: profile.name, image: profile.avatar || undefined }), [profile]);
  const client = useCreateChatClient({
    apiKey,
    userData: user,
    tokenOrProvider: async () => {
      const response = await fetch(tokenEndpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: profile.id, name: profile.name, image: profile.avatar || "" }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.token) throw new Error(data.error || "Stream token service is not configured.");
      return data.token;
    },
  });

  if (!client) return <main className="stream-community-shell"><header className="stream-community-hero"><DiscordMark/><div><p className="stream-kicker">PRI-ANI-ANIME / COMMUNITY</p><h1>Anime fans, <span>in sync.</span></h1><p>Live chat · channels · reactions · threads</p></div></header><div className="stream-loading"><LoaderCircle className="animate-spin"/>Connecting to PRI-ANIME World Chat…</div><FlowNavigation/></main>;
  return <main className="stream-community-shell"><header className="stream-community-hero"><DiscordMark/><div><p className="stream-kicker">PRI-ANI-ANIME / COMMUNITY</p><h1>Anime fans, <span>in sync.</span></h1><p>Live chat · channels · reactions · threads</p></div><span className="stream-online-pill">● WORLD CHAT</span></header><section className="stream-chat-frame"><Chat client={client} theme="str-chat__theme-dark stream-pri-theme"><ChannelList filters={{ type: "messaging" }} sort={{ last_message_at: -1 }} options={{ state: true, watch: true, presence: true }} /><Channel><Window><ChannelHeader/><MessageList/><MessageComposer/></Window><Thread/></Channel></Chat></section><p className="stream-community-safety"><ShieldCheck size={15}/> Keep it respectful. Label spoilers and never share private contact details.</p><FlowNavigation/></main>;
}
