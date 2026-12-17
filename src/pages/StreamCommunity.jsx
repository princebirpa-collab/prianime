import { useMemo, useState } from "react";
import { Chat, Channel, ChannelList, Window, ChannelHeader, MessageList, MessageInput, Thread, useCreateChatClient } from "stream-chat-react";
import { MessageCircle, Users, Hash, ShieldCheck, LoaderCircle } from "lucide-react";
import "stream-chat-react/dist/css/v2/index.css";
import "./stream-community.css";
import { useProfile } from "@/lib/profile";

const apiKey = import.meta.env.VITE_STREAM_API_KEY || "";
const tokenEndpoint = "/api/stream-token";
const channelFilter = { type: "messaging", members: { $in: [] } };

export default function StreamCommunity() {
  const [profile] = useProfile();
  const [tokenState, setTokenState] = useState("loading");
  const [tokenData, setTokenData] = useState(null);
  const user = useMemo(() => ({ id: profile.id, name: profile.name, image: profile.avatar || undefined }), [profile]);
  const client = useCreateChatClient({
    apiKey,
    user,
    tokenOrProvider: async () => {
      const response = await fetch(tokenEndpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: profile.id, name: profile.name, image: profile.avatar || "" }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.token) throw new Error(data.error || "Stream token service is not configured.");
      setTokenData(data); setTokenState("ready"); return data.token;
    },
  });

  if (!apiKey) return <main className="stream-community-shell"><header className="stream-community-hero"><div className="stream-brand-mark"><MessageCircle/></div><div><p className="stream-kicker">PRI-ANI-ANIME / COMMUNITY</p><h1>Anime fans, <span>in sync.</span></h1><p>Real-time community channels, conversations and reactions.</p></div></header><section className="stream-setup-state"><ShieldCheck/><div><h2>Stream Chat UI is ready for credentials</h2><p>Stream app ID <strong>1738685</strong> is noted. Add the Stream API key as <code>VITE_STREAM_API_KEY</code> and server-only secret as <code>STREAM_API_SECRET</code> in Vercel Environment Variables. The app ID is not itself the API key.</p><p>Keep the secret only on the server. Once credentials are set, this page connects and loads the live channels.</p></div></section><div className="stream-chat-preview"><aside><div className="stream-preview-title">PRI-ANIME WORLD</div>{["general","anime-talk","recommendations","spoilers"].map(name=><div className="stream-preview-channel" key={name}><Hash size={14}/>{name}</div>)}</aside><section><div className="stream-preview-head"><Users size={18}/> # general <span>Community chat</span></div><div className="stream-preview-welcome"><MessageCircle/><h2>Welcome to the chat</h2><p>Share anime recommendations, reactions and theories. Keep spoilers labeled and personal information private.</p></div><div className="stream-preview-composer">Message #general <span>Send ↗</span></div></section></div></main>;

  if (!client) return <main className="stream-community-shell"><div className="stream-loading"><LoaderCircle className="animate-spin"/>Connecting to PRI-ANIME Chat…</div></main>;
  return <main className="stream-community-shell"><header className="stream-community-hero"><div className="stream-brand-mark"><MessageCircle/></div><div><p className="stream-kicker">PRI-ANI-ANIME / COMMUNITY</p><h1>Anime fans, <span>in sync.</span></h1><p>Live chat · channels · reactions · threads</p></div><span className="stream-online-pill">● LIVE CHAT</span></header><section className="stream-chat-frame"><Chat client={client} theme="str-chat__theme-dark stream-pri-theme"><ChannelList filters={{ type: "messaging" }} sort={{ last_message_at: -1 }} options={{ state: true, watch: true, presence: true }} /><Channel><Window><ChannelHeader/><MessageList/><MessageInput/></Window><Thread/></Channel></Chat></section><p className="stream-community-safety"><ShieldCheck size={15}/> Keep it respectful. Label spoilers and never share private contact details.</p></main>;
}
