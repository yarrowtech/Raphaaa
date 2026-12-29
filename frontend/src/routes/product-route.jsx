import ProductDetails from "../components/Products/ProductDetails";
import {
  SITE_URL, createBreadcrumbSchema, createProductSchema, firstProductImage,
  productPath, productPrice, stripHtml,
} from "../utils/seo";
import { getProduct } from "./seo-data.server";

const routeId = (params) => params.sku || params.slug;

export async function loader({ params }) {
  const product = await getProduct(routeId(params));
  if (!product) throw new Response("Product not found", { status: 404 });
  return { product };
}

export async function clientLoader({ params, serverLoader }) {
  try { return await serverLoader(); } catch {
    const response = await fetch(`${import.meta.env.VITE_BACKEND_URL}/api/products/${routeId(params)}`);
    if (!response.ok) throw new Response("Product not found", { status: 404 });
    return { product: await response.json() };
  }
}

export function meta({ data }) {
  const product = data?.product;
  if (!product) return [{ title: "Product not found | Raphaaa" }, { name: "robots", content: "noindex,nofollow" }];
  const url = `${SITE_URL}${productPath(product)}`;
  const title = `${product.name} | Buy Online at Raphaaa`;
  const description = stripHtml(product.description || `Shop ${product.name} at Raphaaa.`).slice(0, 160);
  const image = firstProductImage(product);
  return [
    { title }, { name: "description", content: description },
    { tagName: "link", rel: "canonical", href: url },
    { property: "og:type", content: "product" }, { property: "og:site_name", content: "Raphaaa" },
    { property: "og:title", content: title }, { property: "og:description", content: description },
    { property: "og:url", content: url }, { property: "og:image", content: image },
    { property: "product:price:amount", content: String(productPrice(product)) },
    { property: "product:price:currency", content: "INR" },
    { name: "twitter:card", content: "summary_large_image" }, { name: "twitter:title", content: title },
    { name: "twitter:description", content: description }, { name: "twitter:image", content: image },
  ];
}

export default function ProductRoute({ loaderData }) {
  const product = loaderData.product;
  const schemas = [createProductSchema(product), createBreadcrumbSchema([
    { name: "Home", path: "/" },
    { name: product.category || "Collections", path: `/collections/${String(product.category || "all").toLowerCase().replace(/\s+/g, "-")}` },
    { name: product.name, path: productPath(product) },
  ])];
  return <><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schemas) }} /><ProductDetails initialProduct={product} /></>;
}
