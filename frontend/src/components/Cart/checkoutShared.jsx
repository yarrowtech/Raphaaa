import React from "react";

// Shared design tokens + step indicator used across the Bag → Details & Payment
// → Confirmation flow, so all three steps look and feel like one connected flow.
export const RC = {
  navy: "#101736",
  accent: "#3D5BFF",
  border: "#D9DCE6",
  border2: "#E8EAF1",
  border3: "#DFE3EE",
  muted: "#5D6275",
  text2: "#3C4157",
  green: "#0F7A3D",
  greenD: "#0B5E2F",
  greenBg: "#E3F3E9",
  orange: "#A34700",
  pageBg: "#E8ECF8",
  cardBg2: "#FBFBFD",
};

export const CHECKOUT_STEPS = [
  { id: 1, label: "Bag" },
  { id: 2, label: "Details & payment" },
  { id: 3, label: "Confirmation" },
];

export const CheckoutProgress = ({ currentStep = 1, compact = false }) => {
  const fs = compact ? 13 : 16;
  const padY = compact ? "8px" : "16px";

  return (
    <nav
      aria-label="Checkout steps"
      className="flex items-center gap-1"
      style={{ background: "#FFFFFF", borderRadius: 999, padding: compact ? 5 : 10, fontWeight: 600, fontSize: fs }}
    >
      {CHECKOUT_STEPS.map((s) => {
        const done = s.id < currentStep;
        const active = s.id === currentStep;
        return (
          <span
            key={s.id}
            aria-current={active ? "step" : undefined}
            className="flex items-center gap-1.5 whitespace-nowrap"
            style={{
              padding: active ? `${padY} ${compact ? 14 : 32}px` : `${padY} ${compact ? 12 : 28}px`,
              borderRadius: 999,
              background: active ? RC.navy : "transparent",
              color: active ? "#FFFFFF" : done ? RC.green : RC.muted,
            }}
          >
            {done && (
              <svg width={compact ? 14 : 22} height={compact ? 14 : 22} viewBox="0 0 24 24" fill="none" stroke={RC.green} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 12l5 5L20 7" />
              </svg>
            )}
            {s.label}
          </span>
        );
      })}
    </nav>
  );
};

// Shared top bar — mobile sticky header with back arrow + compact progress,
// desktop header with the wordmark centered progress. `onBack` defaults to -1.
export const CheckoutHeader = ({ currentStep, onBack, navigate }) => (
  <>
    <div className="lg:hidden sticky top-0 z-30 bg-white">
      <div className="grid grid-cols-[44px_1fr_44px] items-center px-4 pt-2.5">
        <button
          onClick={onBack || (() => navigate(-1))}
          aria-label="Go back"
          className="w-11 h-11 flex items-center justify-center"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#101736" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 12H5M12 19l-7-7 7-7" />
          </svg>
        </button>
        <span className="text-center font-bold text-[20px] tracking-[0.02em] text-[#101736]" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
          RAPHAAA
        </span>
        <span />
      </div>
      <div className="flex justify-center px-4 py-3.5">
        <CheckoutProgress currentStep={currentStep} compact />
      </div>
    </div>

    <header className="hidden lg:grid max-w-[1240px] mx-auto px-7 py-5 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-4">
      <a
        href="/"
        onClick={(e) => { e.preventDefault(); navigate("/"); }}
        className="font-bold text-[26px] tracking-[0.02em] text-[#101736] no-underline"
        style={{ fontFamily: "'Space Grotesk', sans-serif" }}
      >
        RAPHAAA
      </a>
      <div className="justify-self-center"><CheckoutProgress currentStep={currentStep} /></div>
      <div aria-hidden="true" />
    </header>
  </>
);
