const FEATURES = [
  { title: "Fast & Reliable Delivery", text: "Across India", icon: <><path d="M6 5h9v12H9.500M4.500 17H3v-4M15 9h3.500L22 13v4h-2" /><path d="M1.500 8H7M1.500 10.500H5.500" /><circle cx="7" cy="17.500" r="2" /><circle cx="17.500" cy="17.500" r="2" /></> },
  { title: "Easy Returns & Exchange", text: "Hassle-free within 7 days", icon: <><path d="M4 9.500A8.500 8.500 0 0 1 19.500 8M20 14.500A8.500 8.500 0 0 1 4.500 16" /><path d="M20 3.500V8h-4.500M4 20.500V16h4.500" /></> },
  { title: "Secure Payments", text: "100% safe & encrypted", icon: <><path d="M12 2.500l8 3v6c0 5-3.500 8.500-8 10-4.500-1.500-8-5-8-10v-6z" /><path d="M8.500 12l2.500 2.500 4.500-5" /></> },
  { title: "COD Available", text: "Pay on delivery", icon: <><rect x="1.500" y="5.500" width="21" height="13" rx="1.500" /><circle cx="12" cy="12" r="2.500" /><path d="M5.500 9v.01M18.500 15v.01" /></> },
];

/* Delivery, returns, payment and COD promises below the home banner. */
const HomeFeatures = () => (
  <section aria-label="Why shop with us" className="px-3 pt-3 sm:px-6 sm:pt-5 lg:px-8">
    <ul className="mx-auto grid max-w-[1400px] grid-cols-2 gap-y-4 rounded-xl bg-[#F3F3F9] px-2 py-4 lg:grid-cols-4 lg:py-3.5" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
      {FEATURES.map(({ title, text, icon }, i) => (
        <li key={title} className={`flex items-center gap-2 border-[#D9D9E3] px-2 text-[#111111] sm:justify-center sm:gap-4 lg:gap-2.5 xl:gap-4 ${i % 2 ? "border-l" : ""} ${i === 2 ? "lg:border-l" : ""}`}>
          <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.700" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6 shrink-0 sm:h-9 sm:w-9">{icon}</svg>
          <span className="min-w-0 leading-snug sm:w-[180px]">
            <span className="block text-[12px] font-bold sm:text-[14px] lg:text-[13px] xl:text-[14px]">{title}</span>
            <span className="block text-[11px] text-[#3E4152] sm:text-[13px] lg:text-[12px] xl:text-[13px]">{text}</span>
          </span>
        </li>
      ))}
    </ul>
  </section>
);

export default HomeFeatures;
