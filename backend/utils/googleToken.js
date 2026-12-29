const crypto = require("crypto");
const jwt = require("jsonwebtoken");

// The Google sign-in client id of the storefront. It is public (it is in the
// website's own code). Must be the same as VITE_GOOGLE_CLIENT_ID.
const DEFAULT_CLIENT_ID =
  "29281154402-20od3s31mrt08q4cbpcch6bmod3nl1hc.apps.googleusercontent.com";
const clientId = () => (process.env.GOOGLE_CLIENT_ID || "").trim() || DEFAULT_CLIENT_ID;

const CERTS_URL = "https://www.googleapis.com/oauth2/v3/certs";
const MIN_REFETCH_MS = 60 * 1000;
let certs = { keys: new Map(), expires: 0, fetchedAt: 0 };
let loading = null;

const loadCerts = async () => {
  const res = await fetch(CERTS_URL, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`Google keys: HTTP ${res.status}`);
  const { keys } = await res.json();
  const maxAge = Number(/max-age=(\d+)/.exec(res.headers.get("cache-control") || "")?.[1]) || 3600;
  const now = Date.now();
  certs = {
    keys: new Map(keys.map((k) => [k.kid, crypto.createPublicKey({ key: k, format: "jwk" })])),
    expires: now + maxAge * 1000,
    fetchedAt: now,
  };
};

const getKey = async (kid) => {
  const now = Date.now();
  // An unknown key id may mean Google changed its keys, but do not let
  // made-up ids trigger a request to Google each time.
  const unknown = !certs.keys.has(kid) && now - certs.fetchedAt > MIN_REFETCH_MS;
  if (now >= certs.expires || unknown) {
    loading = loading || loadCerts().finally(() => { loading = null; });
    await loading;
  }
  return certs.keys.get(kid);
};

/**
 * Checks the ID token that Google gave the browser and returns the person it
 * belongs to, or null if it is not a genuine, current token for this site.
 * Throws only when Google's keys cannot be loaded.
 */
const verifyGoogleToken = async (credential) => {
  if (typeof credential !== "string" || !credential) return null;
  const header = jwt.decode(credential, { complete: true })?.header;
  if (header?.alg !== "RS256" || typeof header.kid !== "string") return null;

  const key = await getKey(header.kid);
  if (!key) return null;

  try {
    const p = jwt.verify(credential, key, {
      algorithms: ["RS256"],
      audience: clientId(),
      issuer: ["accounts.google.com", "https://accounts.google.com"],
      clockTolerance: 30,
    });
    if (!p.exp || !p.email || p.email_verified !== true) return null;
    const email = String(p.email).toLowerCase();
    return { email, name: p.name || email.split("@")[0], photo: p.picture || "" };
  } catch {
    return null;
  }
};

module.exports = { verifyGoogleToken };
