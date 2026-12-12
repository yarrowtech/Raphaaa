import { useEffect, useState } from "react";

// Hide Cloudinary image URLs in the storefront.
//
// Every <img> that is given a res.cloudinary.com URL is intercepted *before*
// the browser requests it. The image bytes are fetched through our backend
// proxy (/api/img/…, so the Cloudinary account never shows in the Network tab)
// and the <img> is given a blob: URL instead — Inspect shows src="blob:…".
//
// Note: anything a browser displays can still be saved or screenshotted; this
// hides where images are hosted, it does not make them uncopyable.

const CLOUDINARY = /^https?:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/(.+)$/i;
const PROXY = `${import.meta.env.VITE_BACKEND_URL}/api/img/`;
// 1×1 transparent GIF shown for the instant before the blob is ready
const PLACEHOLDER = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

const cache = new Map(); // cloudinary url -> Promise<blob url>
// <img> -> the Cloudinary URL it should show. A WeakMap, not a data- attribute,
// so the original URL never appears in the page / Inspect.
const pending = new WeakMap();

const toBlobUrl = (url, rest) => {
  if (!cache.has(url)) {
    cache.set(
      url,
      fetch(PROXY + rest)
        .then((r) => {
          if (!r.ok) throw new Error(`image ${r.status}`);
          return r.blob();
        })
        .then((blob) => URL.createObjectURL(blob))
        .catch((e) => {
          cache.delete(url); // allow a retry on the next render
          throw e;
        })
    );
  }
  return cache.get(url);
};

let installed = false;

export const installSecureImages = () => {
  if (installed || typeof window === "undefined") return;
  installed = true;

  const proto = HTMLImageElement.prototype;
  const srcDesc = Object.getOwnPropertyDescriptor(proto, "src");
  const srcsetDesc = Object.getOwnPropertyDescriptor(proto, "srcset");
  const nativeSetAttribute = Element.prototype.setAttribute;

  const setSrc = (img, value) => srcDesc.set.call(img, value);

  // Returns true when the value was a Cloudinary URL and has been handled.
  const secure = (img, value) => {
    const m = CLOUDINARY.exec(String(value || ""));
    if (!m) return false;
    pending.set(img, value); // remember (privately) which image this element should show
    setSrc(img, PLACEHOLDER);
    toBlobUrl(value, m[1])
      .then((blobUrl) => {
        if (pending.get(img) === value) setSrc(img, blobUrl);
      })
      .catch(() => {
        // Proxy unavailable — fall back to the original so the shop never shows broken images
        if (pending.get(img) === value) setSrc(img, value);
      });
    return true;
  };

  Object.defineProperty(proto, "src", {
    configurable: true,
    enumerable: srcDesc.enumerable,
    get() {
      return srcDesc.get.call(this);
    },
    set(value) {
      if (!secure(this, value)) {
        pending.delete(this);
        setSrc(this, value);
      }
    },
  });

  // srcset with Cloudinary URLs would bypass the src swap — drop those entries.
  if (srcsetDesc) {
    Object.defineProperty(proto, "srcset", {
      configurable: true,
      enumerable: srcsetDesc.enumerable,
      get() {
        return srcsetDesc.get.call(this);
      },
      set(value) {
        srcsetDesc.set.call(this, /res\.cloudinary\.com/i.test(String(value || "")) ? "" : value);
      },
    });
  }

  // React and most libraries set <img src> via setAttribute.
  Element.prototype.setAttribute = function (name, value) {
    if (this instanceof HTMLImageElement) {
      const n = String(name).toLowerCase();
      if (n === "src") {
        this.src = value; // goes through the guarded setter above
        return;
      }
      if (n === "srcset" && /res\.cloudinary\.com/i.test(String(value || ""))) return;
    }
    return nativeSetAttribute.call(this, name, value);
  };
};

// Same image as a blob: URL, for places that are not <img> tags
// (e.g. a CSS background-image). Returns "" until it is ready.

export const useSecureImage = (url) => {
  const [blobUrl, setBlobUrl] = useState("");
  useEffect(() => {
    let cancelled = false;
    const m = CLOUDINARY.exec(String(url || ""));
    if (!m) {
      setBlobUrl(url || "");
      return;
    }
    setBlobUrl("");
    toBlobUrl(url, m[1])
      .then((b) => !cancelled && setBlobUrl(b))
      .catch(() => !cancelled && setBlobUrl(url));
    return () => {
      cancelled = true;
    };
  }, [url]);
  return blobUrl;
};

// Our own-domain address for a Cloudinary image — for share previews and
// search engines, which cannot read blob: URLs.
export const proxyImageUrl = (url) => {
  const m = CLOUDINARY.exec(String(url || ""));
  return m ? PROXY + m[1] : url || "";
};
