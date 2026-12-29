import { useEffect, useRef } from "react";

const COLORS = ["#38B6F1", "#14B8A0", "#FFC93C", "#FF6B6B", "#7C5CFF", "#FF8FD2"];
const DURATION = 2600;

/* Confetti over the nearest positioned parent. Each new `burst` number fires
   once; 0 fires nothing. Skipped for people who prefer reduced motion. */
const ConfettiBurst = ({ burst }) => {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!burst || !ctx || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;

    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.scale(dpr, dpr);

    // Two cannons, from the bottom corners towards the middle. Speeds are px/s.
    const lift = Math.sqrt(h) * 42;
    const pieces = Array.from({ length: 130 }, (_, i) => {
      const left = i % 2 === 0;
      return {
        x: left ? 0 : w,
        y: h * 0.78,
        vx: (left ? 1 : -1) * w * (0.15 + Math.random() * 0.95),
        vy: -lift * (0.55 + Math.random() * 0.5),
        size: 5 + Math.random() * 5,
        color: COLORS[i % COLORS.length],
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 12,
        round: i % 4 === 0,
      };
    });

    let frame;
    let last = performance.now();
    const start = last;
    const draw = (now) => {
      const dt = Math.min(0.04, Math.max(0, now - last) / 1000);
      last = now;
      const elapsed = now - start;
      ctx.clearRect(0, 0, w, h);
      if (elapsed >= DURATION) return;
      ctx.globalAlpha = Math.min(1, (DURATION - elapsed) / 600);
      for (const p of pieces) {
        p.vx *= 1 - 1.1 * dt;
        p.vy += 1050 * dt;
        p.x += p.vx * dt;
        p.y += Math.min(p.vy, 420) * dt;
        p.angle += p.spin * dt;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.scale(1, Math.cos(p.angle * 1.6)); // flutter
        ctx.fillStyle = p.color;
        if (p.round) {
          ctx.beginPath();
          ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
        }
        ctx.restore();
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      ctx.clearRect(0, 0, w, h);
    };
  }, [burst]);

  return <canvas ref={canvasRef} aria-hidden className="absolute inset-0 w-full h-full pointer-events-none z-20" />;
};

export default ConfettiBurst;
