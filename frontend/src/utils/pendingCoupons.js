// Coupons a shopper "applied" from a product page, kept until checkout.
// Stored in localStorage so they survive navigation and reloads.

const KEY = "pendingCoupons";
const EVENT = "pending-coupons-changed";

const normalize = (code) => String(code || "").trim().toUpperCase();

export const getPendingCoupons = () => {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "[]");
    if (!Array.isArray(raw)) return [];
    return [...new Set(raw.map(normalize).filter(Boolean))].slice(0, 5);
  } catch {
    return [];
  }
};

// Coupons the shopper removed this session, so auto-apply doesn't put them back.
const DISMISSED_KEY = "dismissedCoupons";
const getDismissed = () => {
  try {
    const raw = JSON.parse(sessionStorage.getItem(DISMISSED_KEY) || "[]");
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
};
const setDismissed = (list) => {
  try {
    sessionStorage.setItem(DISMISSED_KEY, JSON.stringify(list));
  } catch {
    // ignore quota / private-mode errors
  }
};
export const isCouponDismissed = (code) => getDismissed().includes(normalize(code));

const persist = (list) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
    window.dispatchEvent(new CustomEvent(EVENT, { detail: list }));
  } catch {
    // ignore quota / private-mode errors
  }
};

export const addPendingCoupon = (code) => {
  const c = normalize(code);
  if (!c) return getPendingCoupons();
  setDismissed(getDismissed().filter((x) => x !== c));
  const next = [...new Set([...getPendingCoupons(), c])].slice(0, 5);
  persist(next);
  return next;
};

export const removePendingCoupon = (code) => {
  const c = normalize(code);
  setDismissed([...new Set([...getDismissed(), c])]);
  const next = getPendingCoupons().filter((x) => x !== c);
  persist(next);
  return next;
};

export const clearPendingCoupons = () => {
  setDismissed([]);
  persist([]);
};

export const onPendingCouponsChange = (handler) => {
  const wrapped = () => handler(getPendingCoupons());
  window.addEventListener(EVENT, wrapped);
  window.addEventListener("storage", wrapped);
  return () => {
    window.removeEventListener(EVENT, wrapped);
    window.removeEventListener("storage", wrapped);
  };
};
