import React from "react";

// After a new deploy, a browser tab left open (or one with a stale cached
// index.html) still points at the old bundle's chunk hashes — those files
// are gone from the live deployment, so the dynamic import 404s and the
// host's SPA fallback serves index.html instead (wrong MIME type). Recover
// automatically with a single hard reload rather than showing a crash page.
const isStaleChunkError = (error) => {
  const message = String(error?.message || "");
  return (
    /error loading dynamically imported module/i.test(message) ||
    /Failed to fetch dynamically imported module/i.test(message) ||
    /Importing a module script failed/i.test(message) ||
    /Unable to preload CSS for/i.test(message) ||
    /ChunkLoadError/i.test(error?.name || "")
  );
};

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, reloading: false };
  }

  static getDerivedStateFromError(error) {
    // For a stale-chunk error, skip the crash screen entirely — reloading
    // is already in flight (see componentDidCatch) and there's nothing
    // useful for the user to look at in the meantime.
    if (isStaleChunkError(error)) {
      return { hasError: true, reloading: true };
    }
    return { hasError: true, reloading: false };
  }

  componentDidCatch(error, info) {
    console.error("Unhandled UI error:", error, info);

    if (isStaleChunkError(error)) {
      const reloadKey = "stale-chunk-reload-at";
      const lastReload = Number(sessionStorage.getItem(reloadKey) || 0);
      // Only auto-reload once per minute to avoid a loop if the deploy is
      // genuinely broken.
      if (Date.now() - lastReload > 60_000) {
        sessionStorage.setItem(reloadKey, String(Date.now()));
        window.location.reload();
      }
    }
  }

  render() {
    if (this.state.reloading) {
      return null;
    }
    if (this.state.hasError) {
      return (
        <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24, textAlign: "center" }}>
          <div>
            <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 8 }}>Something went wrong</h1>
            <p style={{ color: "#666", marginBottom: 16 }}>Please reload the page and try again.</p>
            <button
              onClick={() => window.location.reload()}
              style={{ padding: "10px 20px", borderRadius: 8, background: "#0284c7", color: "#fff", border: 0, cursor: "pointer" }}
            >
              Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default ErrorBoundary;
