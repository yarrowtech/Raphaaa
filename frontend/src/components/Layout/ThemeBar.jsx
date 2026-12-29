import { useState } from "react";
import { toast } from "sonner";
import useHomeTheme, { toWideSrcSet } from "../../hooks/useHomeTheme";

const Line = ({ show = "@3xl:block" }) => <span aria-hidden className={`hidden h-3.5 w-px shrink-0 bg-current opacity-40 ${show}`} />;
const Icon = ({ children }) => (
  <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">{children}</svg>
);

/* Sizes follow the width of the bar itself, so the admin preview can show the phone version too. */
export const ThemeBarView = ({ theme, onCopy, onClose, preview = false }) => {
  const showOffer = !theme.barCode || theme.barCodeLive;
  const offer = showOffer && theme.barOffer;
  const code = showOffer && theme.barCode;
  return (
    <div className="@container relative w-full overflow-hidden border-b border-gray-200 bg-white" style={{ color: theme.textColor, fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
      {theme.image && (() => {
        const { src, srcSet } = toWideSrcSet(theme.image);
        return <img src={src} srcSet={srcSet} sizes="100vw" alt="" fetchPriority="low" className="absolute inset-0 h-full w-full object-cover" />;
      })()}
      <div inert={preview ? "" : undefined} className="relative mx-auto flex h-10 max-w-[1436px] items-center justify-center gap-6 pl-3 pr-10 text-[11.5px] font-semibold @3xl:justify-between @3xl:gap-4 @3xl:pl-6 @3xl:pr-12 @5xl:text-[13px] @6xl:pl-10 @6xl:pr-14">
        <div className="flex min-w-0 items-center gap-2 @3xl:gap-3.5">
          {theme.barTitle && <span className={`truncate font-extrabold ${offer || code ? "hidden @4xl:block" : ""}`}>{theme.barTitle}</span>}
          {theme.barTitle && offer && <Line show="@4xl:block" />}
          {offer && <span className="truncate">{offer}</span>}
          {code && (
            <>
              {(theme.barTitle || offer) && <Line show={offer ? undefined : "@4xl:block"} />}
              <span className="flex shrink-0 items-center gap-1.5">
                <span className="hidden @5xl:inline">Use Code:</span>
                <button type="button" onClick={() => onCopy?.(code)} aria-label={`Copy code ${code}`} title="Copy code" className="rounded-full border border-current px-2.5 py-0.5 text-[11px] font-extrabold tracking-wide @5xl:text-[12px]" style={{ background: theme.buttonColor, color: theme.buttonTextColor }}>{code}</button>
              </span>
            </>
          )}
        </div>
        <div className="hidden shrink-0 items-center gap-3.5 @3xl:flex">
          {theme.barShipping && <span className="flex items-center gap-1.5"><Icon><path d="M2 6h12v10H2zM14 10h4l4 3.5V16h-8z" /><circle cx="6.5" cy="17.5" r="2" /><circle cx="17.5" cy="17.5" r="2" /></Icon>{theme.barShipping}</span>}
          {theme.barShipping && theme.barPayment && <Line />}
          {theme.barPayment && <span className="flex items-center gap-1.5"><Icon><path d="M12 2.5l8 3v6c0 5-3.4 8.5-8 10-4.6-1.5-8-5-8-10v-6zM8.5 12l2.5 2.5 4.5-5" /></Icon>{theme.barPayment}</span>}
        </div>
        <button type="button" onClick={onClose} aria-label="Close the top bar" title="Close" className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full opacity-90 transition hover:opacity-100 @3xl:right-2 @6xl:right-4">
          <Icon><path d="M6 6l12 12M18 6L6 18" /></Icon>
        </button>
      </div>
    </div>
  );
};

// Kept in memory only: stays closed while moving between pages, shows again after a refresh.
let closedByUser = false;

/* Bar above the navbar. Edited in Admin → Website Settings → Add Theme. */
const ThemeBar = () => {
  const theme = useHomeTheme();
  const [closed, setClosed] = useState(closedByUser);
  const close = () => {
    closedByUser = true;
    setClosed(true);
  };
  const copy = (code) =>
    (navigator.clipboard?.writeText(code) ?? Promise.reject())
      .then(() => toast.success(`Code ${code} copied`))
      .catch(() => toast(`Use code ${code} at checkout`));

  if (closed || (theme && !theme.barEnabled)) return null;
  return <div id="theme-bar" className="min-h-10">{theme && <ThemeBarView theme={theme} onCopy={copy} onClose={close} />}</div>;
};

export default ThemeBar;
