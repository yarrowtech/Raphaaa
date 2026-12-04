import useContent from "../../hooks/useContent";
import aboutImg from "../../assets/product3.jpg";
import cleanHtml from "../../utils/sanitizeHtml";

const About = () => {
  const { data, loading, error, retry } = useContent("/api/settings/about");
  const aboutContent = data?.content || "";

  return (
    <div
      className="relative min-h-screen w-full overflow-hidden bg-white text-[#0b0b0b]"
      style={{ fontFamily: "Arial, Helvetica, sans-serif" }}
    >
      {/* Background curve: sweeps from bottom-left up to top-right */}
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full"
        viewBox="0 0 1200 900"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M -50 950 C 250 820, 420 560, 650 500 C 880 440, 980 220, 1250 -40"
          fill="none"
          stroke="#ff0a0a"
          strokeWidth="3"
          strokeLinecap="round"
          opacity="0.22"
        />
        <path
          d="M -50 1020 C 300 870, 480 620, 720 560 C 950 500, 1040 260, 1270 20"
          fill="none"
          stroke="#ff0a0a"
          strokeWidth="1.5"
          strokeLinecap="round"
          opacity="0.12"
        />
      </svg>

      <div className="relative z-10 max-w-6xl mx-auto px-6 md:px-10 pt-16 md:pt-24 pb-16 md:pb-24">
        {/* Hero */}
        <p className="uppercase tracking-[0.25em] text-xs md:text-sm text-[#ff0a0a] font-semibold mb-4">
          About Us
        </p>
        <h1
          className="font-medium leading-[0.92] -tracking-[0.03em] mb-6"
          style={{ fontSize: "clamp(40px, 7vw, 96px)" }}
        >
          The story behind{" "}
          <em
            style={{ fontFamily: "Georgia, 'Times New Roman', serif", fontStyle: "italic", fontWeight: 400, color: "#7DD3FC" }}
          >
            Raphaaa
          </em>
        </h1>

        {/* Body */}
        <div className="grid md:grid-cols-5 gap-x-16 gap-y-10 border-t border-black/10 pt-12 md:pt-16">
          <div className="md:col-span-2">
            <div className="rounded-2xl overflow-hidden">
              <img
                src={aboutImg}
                alt="About Raphaaa"
                className="h-full w-full object-cover"
                loading="lazy"
                decoding="async"
              />
            </div>
          </div>

          <div className="md:col-span-3 text-black/70">
            {error ? (
              <p role="alert" className="text-black/60">
                Unable to load content.{" "}
                <button onClick={retry} className="text-[#ff0a0a] underline underline-offset-4">
                  Retry
                </button>
              </p>
            ) : aboutContent ? (
              <div
                className="text-lg md:text-xl leading-relaxed space-y-4"
                dangerouslySetInnerHTML={{ __html: cleanHtml(aboutContent) }}
              />
            ) : (
              <p className="text-black/45">{loading ? "Loading content…" : "Content coming soon."}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default About;
