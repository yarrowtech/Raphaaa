import React, { useEffect } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import axios from "axios";

/* /s/:code — short share link opened on the storefront domain.
   Looks up the product and replaces the URL with the product page. */
const ShortLinkRedirect = () => {
  const { code } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  useEffect(() => {
    let alive = true;
    axios
      .get(`${import.meta.env.VITE_BACKEND_URL}/api/share/resolve/${encodeURIComponent(code || "")}`)
      .then(({ data }) => {
        if (!alive) return;
        const qs = new URLSearchParams({
          utm_source: searchParams.get("src") || "share",
          utm_medium: "social",
          utm_campaign: "product_share",
        });
        navigate(`${data.path}?${qs}`, { replace: true });
      })
      .catch(() => alive && navigate("/", { replace: true }));
    return () => {
      alive = false;
    };
  }, [code]);

  return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <div className="h-8 w-8 rounded-full border-2 border-sky-200 border-t-[#0284C7] animate-spin" />
    </div>
  );
};

export default ShortLinkRedirect;
