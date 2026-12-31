const same = (a, b) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();

/* The colour and size that were saved with a wishlist product.
   Saved from a product card there is no size, and the colour is the one the card shows: the first. */
export const wishlistChoice = (item) => {
  const variants = item?.colorVariants || [];
  const saved = item?.wishlisted || {};
  const variant = (saved.color && variants.find((v) => same(v.color, saved.color))) || variants[0];
  const size = saved.size && variant?.sizes?.find((s) => same(s.size, saved.size));
  return { variant, size: size || null };
};
