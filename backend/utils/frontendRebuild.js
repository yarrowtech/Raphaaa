let timer = null;
const pendingReasons = new Set();

/**
 * Request a new static storefront build after catalogue changes. Configure
 * FRONTEND_DEPLOY_HOOK_URL with a Vercel Deploy Hook. Calls are debounced so a
 * batch of admin edits creates one deployment rather than one per save.
 */
function requestFrontendRebuild(reason = "catalogue update") {
  const hook = String(process.env.FRONTEND_DEPLOY_HOOK_URL || "").trim();
  if (!hook) return;
  pendingReasons.add(reason);
  if (timer) clearTimeout(timer);
  timer = setTimeout(async () => {
    const reasons = [...pendingReasons];
    pendingReasons.clear();
    timer = null;
    try {
      const response = await fetch(hook, { method: "POST" });
      if (!response.ok) throw new Error(`deploy hook returned ${response.status}`);
      console.log(`[SEO] Frontend rebuild requested: ${reasons.join(", ")}`);
    } catch (error) {
      console.error("[SEO] Unable to request frontend rebuild:", error.message);
    }
  }, 30_000);
  timer.unref?.();
}

module.exports = { requestFrontendRebuild };
