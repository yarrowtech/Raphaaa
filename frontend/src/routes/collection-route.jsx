import CollectionPage from "../pages/CollectionPage";
import { SITE_URL, createBreadcrumbSchema } from "../utils/seo";
import { getCatalog, getMetaOptions, getOffers } from "./seo-data.server";

const pretty = (value) => String(value || "all").replace(/-/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

export async function loader({ params }) {
  const [catalog, metaOptions, offers] = await Promise.all([getCatalog(), getMetaOptions(), getOffers()]);
  const collection = params.collection || "all";
  const products = collection === "all" ? catalog : catalog.filter((product) =>
    [product?.category, product?.collections].some((value) => String(value || "").toLowerCase().replace(/\s+/g, "-") === collection.toLowerCase())
  );
  return { products, metaOptions, offers };
}

export function meta({ params }) {
  const collection = params.collection || "all";
  const name = collection === "all" ? "All Products" : pretty(collection);
  const url = `${SITE_URL}/collections/${collection}`;
  const description = `Shop ${name} at Raphaaa. Explore premium quality clothing, current colours, sizes and prices with delivery across India.`;
  return [
    { title: `${name} Collection | Raphaaa` },
    { name: "description", content: description },
    { tagName: "link", rel: "canonical", href: url },
    { property: "og:title", content: `${name} Collection | Raphaaa` },
    { property: "og:description", content: description },
    { property: "og:url", content: url },
    { property: "og:type", content: "website" },
    { name: "twitter:title", content: `${name} Collection | Raphaaa` },
    { name: "twitter:description", content: description },
  ];
}

export default function CollectionRoute({ loaderData, params }) {
  const breadcrumbs = createBreadcrumbSchema([
    { name: "Home", path: "/" },
    { name: params.collection === "all" ? "All Products" : pretty(params.collection), path: `/collections/${params.collection}` },
  ]);
  return <><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbs) }} /><CollectionPage initialData={loaderData} /></>;
}
