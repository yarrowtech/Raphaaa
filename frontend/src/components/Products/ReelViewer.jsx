import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import useModalFocus from "../../hooks/useModalFocus";

const round = "flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#111111] shadow-md hover:bg-sky-50";
const Icon = ({ d, fill = "none" }) => (
  <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill={fill} stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
);

/* Plays the shop's Instagram reels one after another. */
const ReelViewer = ({ reels, start, onClose }) => {
  const [at, setAt] = useState(start);
  const [paused, setPaused] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [muted, setMuted] = useState(false);
  const videoRef = useRef(null);
  const modalRef = useModalFocus(true, onClose);

  const reel = reels[at];
  const title = reel.caption || "Instagram reel";
  const go = (dir) => setAt((i) => (i + dir + reels.length) % reels.length);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (paused) { video.pause(); return; }
    video.play().catch((err) => {
      if (err.name !== "NotAllowedError") return;
      // The browser refuses sound here: play without it.
      video.muted = true;
      setMuted(true);
      video.play().catch(() => setPaused(true));
    });
  }, [at, paused]);

  return createPortal(
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-sky-100/70 p-3 backdrop-blur-md" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={modalRef} role="dialog" aria-modal="true" aria-label={`Reel: ${title}`} tabIndex={-1} className="relative aspect-[9/16] max-h-[min(88dvh,720px)] w-[min(100%,405px)] rounded-2xl bg-gray-200 shadow-2xl max-[460px]:h-[min(86dvh,680px)] max-[460px]:aspect-auto sm:h-[min(88dvh,720px)] sm:w-auto">
        <div className="absolute inset-0 overflow-hidden rounded-2xl">
          {reel.video ? (
            <>
              <video key={reel.id} ref={videoRef} src={reel.video} poster={reel.thumbnail} muted={muted} playsInline onEnded={() => (reels.length > 1 ? go(1) : setPaused(true))} className="absolute inset-0 h-full w-full bg-gray-200 object-cover" />
              <button type="button" aria-label={paused ? "Play" : "Pause"} onClick={() => setPaused((p) => !p)} className="absolute inset-0 flex items-center justify-center rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-400">
                {paused && <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/85 text-[#111111]"><Icon d="M8 5l11 7-11 7z" fill="currentColor" /></span>}
              </button>
            </>
          ) : (
            <img src={reel.thumbnail} alt="" className="absolute inset-0 h-full w-full object-cover" />
          )}
          <div className="absolute inset-x-3 bottom-3 rounded-xl bg-white/95 p-3 shadow-md">
            <h3 className="truncate text-[14px] font-bold text-[#111111]">{title}</h3>
            <div className="mt-2 flex gap-2">
              <a href={reel.link} target="_blank" rel="noopener noreferrer" onClick={() => setPaused(true)} className="flex-1 rounded-lg border border-gray-300 px-2 py-2 text-center text-[12px] font-bold text-[#111111] hover:border-gray-900">{reel.video ? "Like on Instagram" : "Watch on Instagram"}</a>
              <Link to="/collections/all?sortBy=newest" onClick={onClose} className="flex-1 rounded-lg bg-[#38B6F1] px-2 py-2 text-center text-[12px] font-bold text-[#111111] hover:bg-[#25a8e6]">Shop now</Link>
            </div>
          </div>
        </div>
        <div className="absolute right-3 top-7 flex flex-col gap-2.5">
          <button type="button" aria-label="Close reel" onClick={onClose} className={round}><Icon d="M6 6l12 12M18 6L6 18" /></button>
          {reel.video && <button type="button" aria-label={muted ? "Turn sound on" : "Turn sound off"} onClick={() => setMuted((m) => !m)} className={round}><Icon d={muted ? "M4 9v6h4l5 4V5L8 9zM17 9l5 6M22 9l-5 6" : "M4 9v6h4l5 4V5L8 9zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"} /></button>}
        </div>
        {reels.length > 1 && (
          <>
            <button type="button" aria-label="Previous reel" onClick={() => go(-1)} className={`${round} absolute left-2 top-1/2 -translate-y-1/2 sm:-left-14`}><Icon d="M15 5l-7 7 7 7" /></button>
            <button type="button" aria-label="Next reel" onClick={() => go(1)} className={`${round} absolute right-2 top-1/2 -translate-y-1/2 sm:-right-14`}><Icon d="M9 5l7 7-7 7" /></button>
          </>
        )}
      </div>
    </div>,
    document.body
  );
};

export default ReelViewer;
