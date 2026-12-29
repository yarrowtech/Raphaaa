import { slugifyProduct } from "./src/utils/seo.js";

const API_ORIGIN = process.env.SEO_API_URL || process.env.VITE_BACKEND_URL || "https://api.raphaaa.com";

async function getJson(path) {
  const response = await fetch(`${API_ORIGIN}${path}`);
  if (!response.ok) throw new Error(`SEO build request failed (${response.status}): ${path}`);
  return response.json();
}

export default {
  appDirectory: "src",
  ssr: false,
  async prerender() {
    const [products, metaOptions, collabs] = await Promise.all([
      getJson("/api/products?limit=1000"),
      getJson("/api/meta-options/public"),
      getJson("/api/collabs").catch(() => []),
    ]);

    const categories = [...new Set(
      (Array.isArray(metaOptions) ? metaOptions : [])
        .filter((option) => option?.type === "category" && option?.value)
        .map((option) => String(option.value).trim().toLowerCase())
    )];
    const dropSlugs = (Array.isArray(collabs) ? collabs : [])
      .flatMap((collab) => collab?.collaborators || [])
      .map((person) => slugifyProduct(person?.name))
      .filter(Boolean);
    const productPaths = (Array.isArray(products) ? products : [])
      .filter((product) => product?._id && product?.name && product?.isPublished !== false)
      .map((product) => `/product/${slugifyProduct(product.name)}/p/${product._id}`);

    return [
      "/",
      "/home",
      "/collections/all",
      ...categories.map((category) => `/collections/${encodeURIComponent(category)}`),
      ...productPaths,
      "/offers",
      "/exclusive-drop",
      ...dropSlugs.map((slug) => `/exclusive-drop/${slug}`),
      "/about",
      "/contact-us",
      "/privacy-policy",
      "/terms",
      "/shipping-policy",
      "/return-policy",
      "/cancellation-policy",
    ];
  },
};
