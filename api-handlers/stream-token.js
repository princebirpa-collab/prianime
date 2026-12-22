import { StreamChat } from "stream-chat";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const apiKey = process.env.STREAM_API_KEY || process.env.VITE_STREAM_API_KEY;
  const secret = process.env.STREAM_API_SECRET;
  if (!apiKey || !secret) return res.status(503).json({ error: "Stream Chat credentials are not configured on the server." });
  const { userId, name, image } = req.body || {};
  if (typeof userId !== "string" || !/^viewer_[a-z0-9]{6,20}$/i.test(userId)) return res.status(400).json({ error: "Invalid community user ID." });
  const chat = StreamChat.getInstance(apiKey, secret);
  const user = { id: userId, name: String(name || "Anime fan").slice(0, 60), ...(image ? { image: String(image).slice(0, 500) } : {}) };
  try {
    await chat.upsertUser(user);
    const world = chat.channel("messaging", "pri-anime-world", { name: "PRI-ANIME World", description: "Official community chat for anime fans", created_by_id: "pri-anime-bot" });
    try { await world.create(); } catch { /* channel may already exist */ }
    await chat.upsertUser({ id: "pri-anime-bot", name: "PRI-ANIME Community", role: "admin" });
    const state = await world.query({ messages: { limit: 1 } });
    if (!state.messages?.length) await world.sendMessage({ text: "Welcome to PRI-ANIME World! Chat about anime, share recommendations, and mark spoilers clearly.", user_id: "pri-anime-bot" });
    return res.status(200).json({ token: chat.createToken(userId), user, apiKey });
  } catch {
    return res.status(500).json({ error: "Unable to create a secure Stream Chat token." });
  }
}
