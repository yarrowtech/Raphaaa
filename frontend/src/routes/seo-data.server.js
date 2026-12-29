const API_ORIGIN = process.env.SEO_API_URL || process.env.VITE_BACKEND_URL || "https://api.raphaaa.com";
const cache = new Map();

export async function apiJson(path, { optional = false } = {}) {
  if (!cache.has(path)) {
    cache.set(path, fetch(`${API_ORIGIN}${path}`).then(async (response) => {
      if (!response.ok) {
        if (optional) return null;
        throw new Response(`Upstream request failed: ${path}`, { status: response.status });
      }
      return response.json();
    }));
  }
  return cache.get(path);
}

export const getCatalog = () => apiJson("/api/products?limit=1000");
export const getMetaOptions = () => apiJson("/api/meta-options/public", { optional: true }).then((value) => value || []);
export const getOffers = () => apiJson("/api/offers/public", { optional: true }).then((value) => value || []);
export const getCollabs = () => apiJson("/api/collabs", { optional: true }).then((value) => value || []);

export async function getProduct(id) {
  const products = await getCatalog();
  return (Array.isArray(products) ? products : []).find((product) => String(product?._id) === String(id));
}
