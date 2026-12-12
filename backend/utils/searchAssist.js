// Search helper: spelling correction, synonyms and "we don't sell that" detection.
// The vocabulary is built from the live catalogue, so corrections always point at
// words that will actually return products.
const Product = require("../models/Product");

const VOCAB_TTL_MS = 5 * 60 * 1000;
let vocabCache = { at: 0, words: new Map() }; // word -> frequency

// Everyday words shoppers type → the words our catalogue uses.
const SYNONYMS = {
  tee: "t-shirt", tees: "t-shirt", tshirt: "t-shirt", tshirts: "t-shirt", tshrt: "t-shirt",
  kurta: "kurti", kurtas: "kurti", kurtis: "kurti", kurthi: "kurti",
  frock: "dress", gown: "dress", dresses: "dress", maxi: "dress", onepiece: "dress",
  blouse: "top", tops: "top", tank: "top", camisole: "top",
  coat: "jacket", blazer: "jacket", shrug: "jacket", jackets: "jacket", outerwear: "jacket",
  ethnic: "ethnics", traditional: "ethnics",
  shirts: "shirt", formal: "shirt",
  tunics: "tunic",
};

// Things shoppers search for that the store doesn't carry.
const UNAVAILABLE = new Set([
  "shoe", "shoes", "sneaker", "sneakers", "footwear", "sandal", "sandals", "slipper", "slippers",
  "boot", "boots", "heel", "heels", "chappal", "chappals", "loafer", "loafers", "flipflop", "flipflops",
  "bag", "bags", "handbag", "handbags", "backpack", "wallet", "wallets", "belt", "belts",
  "watch", "watches", "jewellery", "jewelry", "earring", "earrings", "necklace", "ring", "rings",
  "perfume", "perfumes", "cap", "caps", "hat", "hats", "sunglasses", "socks",
]);

const STOP = new Set(["and", "for", "the", "with", "men", "mens", "women", "womens", "kids"]);

const tokenize = (s) =>
  String(s || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/[\s-]+/)
    .filter((w) => w.length >= 3 && !/^\d+$/.test(w));

const levenshtein = (a, b) => {
  if (a === b) return 0;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length];
};

const getVocabulary = async () => {
  if (Date.now() - vocabCache.at < VOCAB_TTL_MS && vocabCache.words.size) return vocabCache.words;
  const docs = await Product.find({ isPublished: true })
    .select("name category brand tags collections material")
    .lean();
  const words = new Map();
  for (const d of docs) {
    const text = [d.name, d.category, d.brand, d.material, ...(d.tags || []), ...(Array.isArray(d.collections) ? d.collections : [d.collections])]
      .filter(Boolean)
      .join(" ");
    for (const w of tokenize(text)) words.set(w, (words.get(w) || 0) + 1);
  }
  vocabCache = { at: Date.now(), words };
  return words;
};

const singular = (w) => (w.endsWith("es") && w.length > 4 ? w.slice(0, -2) : w.endsWith("s") && w.length > 3 ? w.slice(0, -1) : w);

// Closest catalogue word for one typed word, or null.
const correctWord = (word, vocab) => {
  if (vocab.has(word)) return word;
  if (SYNONYMS[word]) return SYNONYMS[word];
  const single = singular(word);
  if (vocab.has(single)) return single;
  if (SYNONYMS[single]) return SYNONYMS[single];

  let best = null;
  for (const [cand, freq] of vocab) {
    if (cand[0] !== word[0] || Math.abs(cand.length - word.length) > 3) continue;
    const full = levenshtein(word, cand);
    // "shig" → "shir…": treat a near-match on the start of a word as a likely typo
    const prefix = cand.length > word.length ? levenshtein(word, cand.slice(0, word.length)) + 0.5 : Infinity;
    const score = Math.min(full, prefix);
    if (!best || score < best.score || (score === best.score && freq > best.freq)) best = { cand, score, freq };
  }
  const limit = word.length <= 4 ? 1.5 : word.length <= 7 ? 2 : 3;
  return best && best.score <= limit ? best.cand : null;
};

/**
 * Analyse a search phrase.
 * @returns {{ corrected: string|null, unavailable: string[], terms: string[] }}
 *   corrected   – a better phrase when it differs from what was typed
 *   unavailable – typed words for things the store doesn't sell
 *   terms       – catalogue words to search for
 */
const analyseSearch = async (raw) => {
  const words = tokenize(raw).filter((w) => !STOP.has(w));
  if (!words.length) return { corrected: null, unavailable: [], terms: [] };
  const vocab = await getVocabulary();

  const unavailable = [];
  const terms = [];
  let changed = false;
  for (const w of words) {
    if (UNAVAILABLE.has(w) && !vocab.has(w)) {
      unavailable.push(w);
      continue;
    }
    const fixed = correctWord(w, vocab);
    if (fixed) {
      terms.push(fixed);
      if (fixed !== w) changed = true;
    }
  }
  const corrected = changed && terms.length ? terms.join(" ") : null;
  return { corrected, unavailable, terms };
};

// Mongo filter for the terms in the main product fields.
// all = true: every term must match (best results); false: any term.
const termsFilter = (terms, all = false) => {
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const one = (t) => {
    const rx = { $regex: esc(t), $options: "i" };
    return [{ name: rx }, { category: rx }, { tags: rx }, { brand: rx }];
  };
  if (all && terms.length > 1) return { $and: terms.map((t) => ({ $or: one(t) })) };
  return { $or: terms.flatMap(one) };
};

module.exports = { analyseSearch, termsFilter, getVocabulary };
