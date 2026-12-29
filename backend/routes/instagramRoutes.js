const express = require("express");
const crypto = require("crypto");
const InstagramToken = require("../models/InstagramToken");

const router = express.Router();

const API = "https://graph.instagram.com";
const DAY = 24 * 60 * 60 * 1000;
const FRESH_MS = 15 * 60 * 1000;
const RETRY_MS = 2 * 60 * 1000;
const MAX_REELS = 8;

const call = async (path, params) => {
  const res = await fetch(`${API}/${path}?${new URLSearchParams(params)}`, { signal: AbortSignal.timeout(10_000) });
  const data = await res.json().catch(() => ({}));
  // Never put the address in the error: it holds the key.
  if (!res.ok || data.error) throw new Error(data.error?.message || `HTTP ${res.status}`);
  return data;
};

// The key from .env, or its renewed version. Renewed once a week.
const getToken = async (envToken) => {
  const seed = crypto.createHash("sha256").update(envToken).digest("hex");
  const saved = await InstagramToken.findOneAndUpdate(
    { seed },
    { $setOnInsert: { token: envToken, refreshedAt: new Date() } },
    { upsert: true, new: true }
  );
  if (Date.now() - saved.refreshedAt.getTime() < 7 * DAY) return saved.token;
  try {
    const { access_token: token } = await call("refresh_access_token", { grant_type: "ig_refresh_token", access_token: saved.token });
    if (!token) return saved.token;
    await InstagramToken.updateOne({ seed }, { token, refreshedAt: new Date() });
    return token;
  } catch (err) {
    console.error("Instagram key could not be renewed:", err.message);
    return saved.token;
  }
};

const loadReels = async (envToken) => {
  const token = await getToken(envToken);
  const { data } = await call("me/media", {
    fields: "id,caption,media_type,media_url,thumbnail_url,permalink,timestamp",
    limit: 40,
    access_token: token,
  });
  return (data || [])
    .filter((m) => m.media_type === "VIDEO" && m.thumbnail_url && m.permalink)
    .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
    .slice(0, MAX_REELS)
    .map((m) => ({
      id: m.id,
      caption: (m.caption || "").slice(0, 200),
      thumbnail: m.thumbnail_url,
      video: m.media_url || "", // Instagram leaves this out for some reels, e.g. with licensed music
      link: m.permalink,
    }));
};

let cache = { reels: [], until: 0 };
let loading = null;

// @route GET /api/instagram/reels
// @desc Newest reels of the shop's Instagram account ([] when not connected)
// @access Public
router.get("/reels", async (req, res) => {
  const envToken = (process.env.INSTAGRAM_ACCESS_TOKEN || "").trim();
  if (!envToken) return res.json([]);

  if (Date.now() >= cache.until) {
    loading = loading || loadReels(envToken)
      .then((reels) => { cache = { reels, until: Date.now() + FRESH_MS }; })
      .catch((err) => {
        console.error("Instagram reels could not be loaded:", err.message);
        cache = { reels: cache.reels, until: Date.now() + RETRY_MS };
      })
      .finally(() => { loading = null; });
    await loading;
  }
  res.json(cache.reels);
});

module.exports = router;
