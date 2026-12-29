import Home from "../pages/Home";
import { SITE_URL } from "../utils/seo";
import { getCatalog, getCollabs, getMetaOptions, getOffers, apiJson } from "./seo-data.server";

export async function loader() {
  const [products, metaOptions, offers, collabs, heroSlides] = await Promise.all([
    getCatalog(), getMetaOptions(), getOffers(), getCollabs(),
    apiJson("/api/hero-slides", { optional: true }).then((value) => value || []),
  ]);
  const categories = metaOptions.filter((option) => option?.type === "category").map((option) => option.value);
  const genders = metaOptions.filter((option) => option?.type === "gender").map((option) => option.value);
  const secondCategory = categories.find((value) => /polo|shirt/i.test(value) && !/t.?shirt/i.test(value)) || categories[0] || null;
  const allProducts = Array.isArray(products) ? products : [];
  const secondProducts = secondCategory
    ? allProducts.filter((product) => String(product?.category || "").toLowerCase() === String(secondCategory).toLowerCase()).slice(0, 8)
    : [];
  const now = Date.now();
  const activeOffer = offers.find((offer) => offer?.isActive !== false && !offer?.couponCode && new Date(offer.startDate).getTime() <= now && new Date(offer.endDate).getTime() >= now) || null;
  return {
    mostWanted: allProducts.slice(0, 8), categories, genders, secondCategory, secondProducts,
    activeOffer, collabActive: false, heroSlide: heroSlides[0] || null,
  };
}

export const meta = () => [
  { title: "Raphaaa | Premium Streetwear, Shirts, T-Shirts & Fashion in India" },
  { name: "description", content: "Shop premium shirts, T-shirts, oversized fits, kurtis and exclusive fashion drops from Raphaaa. Designed for everyday style and delivered across India." },
  { tagName: "link", rel: "canonical", href: `${SITE_URL}/` },
  { property: "og:title", content: "Raphaaa | Premium Streetwear & Lifestyle" },
  { property: "og:description", content: "Discover premium everyday fashion and exclusive drops from Raphaaa." },
  { property: "og:url", content: `${SITE_URL}/` },
  { property: "og:image", content: `${SITE_URL}/favicon-512x512.png` },
  { name: "twitter:title", content: "Raphaaa | Premium Streetwear & Lifestyle" },
  { name: "twitter:description", content: "Discover premium everyday fashion and exclusive drops from Raphaaa." },
  { name: "twitter:image", content: `${SITE_URL}/favicon-512x512.png` },
];

export default function HomeRoute({ loaderData }) {
  return <Home initialData={loaderData} />;
}
