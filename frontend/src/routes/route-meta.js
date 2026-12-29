import { SITE_URL } from "../utils/seo";

export const pageMeta = ({ title, description, path, image = "/favicon-512x512.png", type = "website" }) => {
  const url = `${SITE_URL}${path}`;
  const imageUrl = image.startsWith("http") ? image : `${SITE_URL}${image}`;
  return [
    { title }, { name: "description", content: description },
    { tagName: "link", rel: "canonical", href: url },
    { property: "og:type", content: type }, { property: "og:site_name", content: "Raphaaa" },
    { property: "og:title", content: title }, { property: "og:description", content: description },
    { property: "og:url", content: url }, { property: "og:image", content: imageUrl },
    { name: "twitter:card", content: "summary_large_image" }, { name: "twitter:title", content: title },
    { name: "twitter:description", content: description }, { name: "twitter:image", content: imageUrl },
  ];
};
