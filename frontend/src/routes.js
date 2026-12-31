import { index, layout, route } from "@react-router/dev/routes";

export default [
  layout("./routes/storefront-layout.jsx", [
    index("./routes/home-route.jsx"),
    route("home", "./routes/home-alias-route.jsx"),
    route("collections/:collection", "./routes/collection-route.jsx"),
    route("product/:slug", "./routes/product-short-route.jsx"),
    route("product/:slug/p/:sku", "./routes/product-route.jsx"),
    route("offers", "./routes/offers-route.jsx"),
    route("exclusive-drop", "./routes/drops-route.jsx"),
    route("exclusive-drop/:slug", "./routes/drop-detail-route.jsx"),
    route("about", "./routes/about-route.jsx"),
    route("contact-us", "./routes/contact-route.jsx"),
    route("privacy-policy", "./routes/privacy-route.jsx"),
    route("terms", "./routes/terms-route.jsx"),
    route("shipping-policy", "./routes/shipping-route.jsx"),
    route("return-policy", "./routes/return-route.jsx"),
    route("cancellation-policy", "./routes/cancellation-route.jsx"),
    route("*", "./routes/legacy-storefront.jsx"),
  ]),
  route("administrator", "./routes/administrator-route.jsx"),
  route("admin/*", "./routes/legacy-admin.jsx"),
  route("executive/*", "./routes/executive-route.jsx"),
];
