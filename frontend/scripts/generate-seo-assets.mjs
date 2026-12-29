import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const API = process.env.SEO_API_URL || process.env.VITE_BACKEND_URL || "https://api.raphaaa.com";
const SITE = "https://www.raphaaa.com";
const escapeXml = (value) => String(value).replace(/[<>&'\"]/g, (char) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[char]);
const slugify = (value) => String(value || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const getJson = async (path) => {
  const response = await fetch(`${API}${path}`);
  if (!response.ok) throw new Error(`Unable to generate SEO assets: ${path} returned ${response.status}`);
  return response.json();
};
const entry = (path, { lastmod, changefreq = "weekly", priority = "0.5", image } = {}) => `  <url>
    <loc>${escapeXml(`${SITE}${path}`)}</loc>${lastmod ? `\n    <lastmod>${escapeXml(lastmod)}</lastmod>` : ""}
    <changefreq>${changefreq}</changefreq>
    <priority>${priority}</priority>${image ? `\n    <image:image><image:loc>${escapeXml(image)}</image:loc></image:image>` : ""}
  </url>`;

const [products, options, collabs] = await Promise.all([
  getJson("/api/products?limit=1000"), getJson("/api/meta-options/public"), getJson("/api/collabs").catch(() => []),
]);
const staticPages = [
  ["/", "daily", "1.0"], ["/collections/all", "daily", "0.9"], ["/offers", "daily", "0.8"],
  ["/exclusive-drop", "weekly", "0.7"], ["/about", "monthly", "0.6"], ["/contact-us", "monthly", "0.5"],
  ["/privacy-policy", "yearly", "0.3"], ["/terms", "yearly", "0.3"], ["/shipping-policy", "yearly", "0.3"],
  ["/return-policy", "yearly", "0.3"], ["/cancellation-policy", "yearly", "0.3"],
].map(([path, changefreq, priority]) => entry(path, { changefreq, priority }));
const categories = [...new Set((options || []).filter((option) => option?.type === "category" && option?.value).map((option) => String(option.value).trim().toLowerCase()))]
  .map((category) => entry(`/collections/${encodeURIComponent(category)}`, { changefreq: "daily", priority: "0.8" }));
const productPages = (products || []).filter((product) => product?.isPublished !== false).map((product) => {
  const image = product?.colorVariants?.flatMap((variant) => variant?.images || []).find((item) => item?.url)?.url || product?.images?.find((item) => item?.url)?.url;
  return entry(`/product/${slugify(product.name)}/p/${product._id}`, {
    lastmod: product.updatedAt ? new Date(product.updatedAt).toISOString().slice(0, 10) : undefined,
    changefreq: "weekly", priority: "0.8", image,
  });
});
const dropPages = (collabs || []).flatMap((collab) => collab?.collaborators || []).map((person) => entry(`/exclusive-drop/${slugify(person.name)}`, { changefreq: "weekly", priority: "0.7", image: person.image }));
const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${[...staticPages, ...categories, ...productPages, ...dropPages].join("\n")}
</urlset>\n`;
await writeFile(resolve("public/sitemap.xml"), xml, "utf8");
console.log(`Generated sitemap with ${staticPages.length + categories.length + productPages.length + dropPages.length} URLs.`);
