import React, { useEffect } from "react";
import { stageClass } from "../../utils/fulfillment";

export const cx = (...c) => c.filter(Boolean).join(" ");
export const FIELD = "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-sky-500";
export const MAIN = "inline-flex h-9 items-center justify-center rounded-lg bg-sky-500 px-4 text-sm font-semibold text-white hover:bg-sky-600 disabled:opacity-60";
export const PLAIN = "inline-flex h-9 items-center justify-center rounded-lg border border-gray-300 bg-white px-3 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50";
export const CARD = "rounded-xl border border-gray-200 bg-white p-4";

export const Badge = ({ stage, children }) => (
  <span className={cx("inline-block whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-bold", stageClass(stage))}>{children}</span>
);

export const Heading = ({ title, text, children }) => (
  <div className="flex flex-wrap items-center justify-between gap-3">
    <div><h1 className="text-xl font-bold">{title}</h1>{text && <p className="text-xs text-gray-500">{text}</p>}</div>
    {children && <div className="flex flex-wrap gap-2">{children}</div>}
  </div>
);

export const Skeleton = ({ rows = 5 }) => (
  <div className="space-y-2" aria-label="Loading" role="status">
    {Array.from({ length: rows }, (_, i) => <div key={i} className="h-14 animate-pulse rounded-xl bg-gray-200/70" />)}
  </div>
);
export const Empty = ({ children }) => <p className="rounded-xl border border-dashed border-gray-300 bg-white py-10 text-center text-sm text-gray-500">{children}</p>;
export const Problem = ({ text, onRetry }) => (
  <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
    <span className="flex-1">{text}</span>{onRetry && <button type="button" onClick={onRetry} className={PLAIN}>Try again</button>}
  </div>
);

export const Pager = ({ page, pages, total, onPage }) => pages > 1 && (
  <nav aria-label="Pages" className="flex items-center justify-between gap-3 text-xs text-gray-500">
    <span>{total} in total</span>
    <span className="flex items-center gap-2">
      <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)} className={PLAIN}>Previous</button>
      {page} of {pages}
      <button type="button" disabled={page >= pages} onClick={() => onPage(page + 1)} className={PLAIN}>Next</button>
    </span>
  </nav>
);

export const Tick = ({ checked, onChange, children }) => (
  <label className="flex cursor-pointer items-center gap-2 text-sm">
    <input type="checkbox" checked={Boolean(checked)} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 shrink-0 accent-sky-500" /> {children}
  </label>
);

export const Labelled = ({ label, children }) => <label className="block text-xs font-semibold text-gray-600">{label}<span className="mt-1 block font-normal">{children}</span></label>;

/* A small window. It is a form when "onSubmit" is given. */
export const Dialog = ({ title, busy, onClose, onSubmit, submit = "Confirm", children }) => {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);
  return (
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-[90] flex items-center justify-center bg-black/40 p-4" onClick={() => !busy && onClose()}>
      <form onSubmit={(e) => { e.preventDefault(); onSubmit(); }} onClick={(e) => e.stopPropagation()} className="max-h-[90vh] w-full max-w-md space-y-3 overflow-y-auto rounded-xl bg-white p-5 shadow-xl">
        <h2 className="text-base font-bold">{title}</h2>
        {children}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" autoFocus disabled={busy} onClick={onClose} className={PLAIN}>Close</button>
          <button type="submit" disabled={busy} className={MAIN}>{busy ? "Working…" : submit}</button>
        </div>
      </form>
    </div>
  );
};
