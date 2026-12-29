export const SITE_URL = "https://www.raphaaa.com";

export const slugifyProduct = (value) => String(value || "")
  .normalize("NFKD")
  .replace(/[\u0300-\u036f]/g, "")
  .toLowerCase()
  .replace(/&/g, " and ")
  .replace(/[^a-z0-9]+/g, "-")
  .replace(/^-+|-+$/g, "");

export const stripHtml = (value) => String(value || "")
  .replace(/<[^>]*>/g, " ")
  .replace(/&nbsp;/gi, " ")
  .replace(/&amp;/gi, "&")
  .replace(/\s+/g, " ")
  .trim();

export const productPath = (product) =>
  `/product/${slugifyProduct(product?.name)}/p/${product?._id}`;

export const firstProductImage = (product) =>
  product?.colorVariants?.flatMap((variant) => variant?.images || []).find((image) => image?.url)?.url ||
  product?.images?.find((image) => image?.url)?.url ||
  `${SITE_URL}/favicon-512x512.png`;

export const productPrice = (product) => Number(
  product?.displayPrice ?? product?.activeSalePrice ?? product?.discountPrice ?? product?.price ?? 0
);

export function createProductSchema(product) {
  const url = `${SITE_URL}${productPath(product)}`;
  const stock = Number(product?.countInStock || 0);
  const schema = {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${url}#product`,
    name: product?.name,
    description: stripHtml(product?.description || product?.name),
    image: [
      ...(product?.colorVariants || []).flatMap((variant) => variant?.images || []),
      ...(product?.images || []),
    ].map((image) => image?.url).filter(Boolean),
    sku: product?.sku || product?._id,
    brand: { "@type": "Brand", name: product?.brand || "Raphaaa" },
    category: product?.category,
    offers: {
      "@type": "Offer",
      url,
      priceCurrency: "INR",
      price: productPrice(product).toFixed(2),
      availability: stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition",
      seller: { "@type": "Organization", name: "Raphaaa" },
    },
  };
  if (Number(product?.rating) > 0 && Number(product?.numReviews) > 0) {
    schema.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: Number(product.rating).toFixed(1),
      reviewCount: Number(product.numReviews),
      bestRating: "5",
      worstRating: "1",
    };
  }
  return schema;
}

export const createBreadcrumbSchema = (items) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: items.map((item, index) => ({
    "@type": "ListItem",
    position: index + 1,
    name: item.name,
    item: `${SITE_URL}${item.path}`,
  })),
});
