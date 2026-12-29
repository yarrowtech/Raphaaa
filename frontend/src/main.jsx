import "./utils/randomUUIDPolyfill"; // must stay first
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './storefront.css'
import App from './App.jsx'
import "slick-carousel/slick/slick.css";
import "slick-carousel/slick/slick-theme.css";
// ✅ Add this
import { GoogleOAuthProvider } from "@react-oauth/google";
import { HelmetProvider } from "react-helmet-async";
import ErrorBoundary from "./components/Common/ErrorBoundary.jsx";
import { installSecureImages } from "./utils/secureImages";

// Must run before React renders any <img>: hides Cloudinary URLs (see utils/secureImages.js)
installSecureImages();

const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <HelmetProvider>
        <GoogleOAuthProvider clientId={clientId}>
          <App />
        </GoogleOAuthProvider>
      </HelmetProvider>
    </ErrorBoundary>
  </StrictMode>,
)

// ✅ Register service worker for push
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("/sw.js")
      .then(() => {
        // console.log("✅ Service Worker registered:", registration.scope);
      })
      .catch((error) => {
        console.error("❌ Service Worker registration failed:", error);
      });
  });
}
