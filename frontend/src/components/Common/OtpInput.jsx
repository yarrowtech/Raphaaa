import { useEffect, useRef } from "react";

/**
 * Segmented OTP input: one box per digit.
 * - Auto-advances on type, Backspace moves back, arrows navigate
 * - Paste a full code into any box fills all boxes
 * - SMS/WhatsApp autofill via autocomplete="one-time-code"
 * - Calls onComplete(code) when every box is filled
 */
const OtpInput = ({ length = 6, value = "", onChange, onComplete, autoFocus = true, disabled = false, status = "idle" }) => {
  const refs = useRef([]);
  const digits = Array.from({ length }, (_, i) => (value[i] && value[i] !== " " ? value[i] : ""));

  useEffect(() => {
    if (autoFocus) refs.current[0]?.focus();
  }, [autoFocus]);

  // After a wrong code is cleared, put the cursor back in the first box.
  useEffect(() => {
    if (!disabled && !value) refs.current[0]?.focus();
  }, [disabled, value]);

  const tone =
    status === "success"
      ? "border-green-500 bg-green-50 text-green-700"
      : status === "error"
        ? "border-red-400 bg-red-50 text-red-600"
        : null;

  const focusAt = (i) => {
    const el = refs.current[Math.max(0, Math.min(length - 1, i))];
    el?.focus();
    el?.select();
  };

  const toValue = (arr) => arr.map((c) => c || " ").join("").trimEnd();

  const commit = (next) => {
    const code = next.slice(0, length);
    onChange?.(code);
    if (code.length === length && !code.includes(" ")) onComplete?.(code);
  };

  const fillFrom = (index, text) => {
    const clean = text.replace(/\D/g, "");
    if (!clean) return;
    const arr = [...digits];
    for (let k = 0; k < clean.length && index + k < length; k++) arr[index + k] = clean[k];
    commit(toValue(arr));
    focusAt(Math.min(index + clean.length, length - 1));
  };

  const handleChange = (i, e) => {
    const v = e.target.value.replace(/\D/g, "");
    if (!v) return;
    // >2 chars = autofill/paste; otherwise take the newly typed digit
    fillFrom(i, v.length > 2 ? v : v.slice(-1));
  };

  const handleKeyDown = (i, e) => {
    if (e.key === "Backspace") {
      e.preventDefault();
      const arr = [...digits];
      if (arr[i]) {
        arr[i] = "";
        onChange?.(toValue(arr));
      } else if (i > 0) {
        arr[i - 1] = "";
        onChange?.(toValue(arr));
        focusAt(i - 1);
      }
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      focusAt(i - 1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      focusAt(i + 1);
    }
  };

  const handlePaste = (i, e) => {
    e.preventDefault();
    fillFrom(i, e.clipboardData.getData("text"));
  };

  return (
    <div className={`flex justify-between gap-2 sm:gap-3 ${status === "error" ? "otp-shake" : ""}`} role="group" aria-label={`${length}-digit code`}>
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => (refs.current[i] = el)}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          maxLength={length}
          value={d}
          disabled={disabled}
          aria-label={`Digit ${i + 1}`}
          onChange={(e) => handleChange(i, e)}
          onKeyDown={(e) => handleKeyDown(i, e)}
          onPaste={(e) => handlePaste(i, e)}
          onFocus={(e) => e.target.select()}
          className={`w-full min-w-0 aspect-square max-w-[56px] text-center text-xl sm:text-2xl font-bold rounded-xl border-2 outline-none transition-all duration-200
            ${tone || (d ? "border-sky-400 bg-white text-[#111111]" : "border-[#E3E2E4] bg-white text-[#111111]")}
            focus:border-sky-500 focus:ring-4 focus:ring-sky-100 disabled:cursor-default`}
          style={{ fontFamily: "Manrope, sans-serif", height: "auto" }}
        />
      ))}
    </div>
  );
};

export default OtpInput;
