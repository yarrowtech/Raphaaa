import { useEffect } from "react";
import { Links, Meta, Outlet, Scripts, ScrollRestoration } from "react-router";
import { Provider } from "react-redux";
import { GoogleOAuthProvider } from "@react-oauth/google";
import { HelmetProvider } from "react-helmet-async";
import { ToastContainer } from "react-toastify";
import { Toaster } from "sonner";
import store from "./redux/store";
import ErrorBoundary from "./components/Common/ErrorBoundary";
import AutoLogout from "./components/Common/AutoLogout";
import ScrollToTop from "./components/Common/ScrollToTop";
import SiteTracker from "./components/Common/SiteTracker";
import { CurveTransitionProvider } from "./components/Common/CurveTransition";
import {
  captureAttribution,
  rememberCampaignClick,
  trackCampaignImpression,
  trackCampaignLanding,
} from "./utils/attribution";
import "./index.css";
import "./storefront.css";
import "slick-carousel/slick/slick.css";
import "slick-carousel/slick/slick-theme.css";
import "react-toastify/dist/ReactToastify.css";

const organizationSchema = {
  "@context": "https://schema.org",
  "@type": "Organization",
  "@id": "https://www.raphaaa.com/#organization",
  name: "Raphaaa",
  alternateName: "Raphaaa by Citimart",
  url: "https://www.raphaaa.com/",
  logo: "https://www.raphaaa.com/favicon-512x512.png",
  sameAs: [
    "https://www.instagram.com/raphaaaofficial",
    "https://www.facebook.com/RaphaaaStore",
  ],
};

const websiteSchema = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": "https://www.raphaaa.com/#website",
  name: "Raphaaa",
  url: "https://www.raphaaa.com/",
  publisher: { "@id": "https://www.raphaaa.com/#organization" },
  potentialAction: {
    "@type": "SearchAction",
    target: "https://www.raphaaa.com/collections/all?search={search_term_string}",
    "query-input": "required name=search_term_string",
  },
};

export const links = () => [
  { rel: "icon", href: "/favicon.ico" },
  { rel: "icon", type: "image/png", sizes: "32x32", href: "/favicon-32x32.png" },
  { rel: "apple-touch-icon", sizes: "192x192", href: "/favicon-192x192.png" },
  { rel: "preconnect", href: "https://fonts.googleapis.com" },
  { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
  { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Instrument+Serif:ital@0;1&display=swap" },
];

export const meta = () => [
  { title: "Raphaaa by Citimart Group | Premium Streetwear & Lifestyle" },
  { name: "description", content: "Shop premium shirts, T-shirts, oversized fits, kurtis and exclusive fashion drops from Raphaaa. Free delivery above ₹999 across India." },
  { name: "robots", content: "index,follow,max-image-preview:large" },
  { property: "og:site_name", content: "Raphaaa" },
  { property: "og:type", content: "website" },
  { property: "og:image", content: "https://www.raphaaa.com/favicon-512x512.png" },
  { name: "twitter:card", content: "summary_large_image" },
];

export function Layout({ children }) {
  return (
    <html lang="en-IN">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationSchema) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteSchema) }} />
      </head>
      <body className="bg-gradient-to-b from-sky-100 via-sky-200 to-sky-30">
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function Root() {
  useEffect(() => {
    captureAttribution();
    rememberCampaignClick();
    trackCampaignLanding().catch(() => {});
    trackCampaignImpression();
  }, []);

  return (
    <ErrorBoundary>
      <Provider store={store}>
        <HelmetProvider>
          <GoogleOAuthProvider clientId={import.meta.env.VITE_GOOGLE_CLIENT_ID || ""}>
            <CurveTransitionProvider>
              <ToastContainer position="top-right" autoClose={2000} />
              <Toaster position="top-right" duration={2000} />
              <AutoLogout />
              <ScrollToTop />
              <SiteTracker />
              <Outlet />
            </CurveTransitionProvider>
          </GoogleOAuthProvider>
        </HelmetProvider>
      </Provider>
    </ErrorBoundary>
  );
}
