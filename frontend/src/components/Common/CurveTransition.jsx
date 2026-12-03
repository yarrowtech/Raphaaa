import { createContext, useCallback, useContext, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { gsap } from "gsap";

const CurveTransitionContext = createContext(() => {});

export const useCurveTransition = () => useContext(CurveTransitionContext);

const AMPLITUDE = 140;

const buildPath = (top, bottom, bulge, vw) =>
  `M0,${bottom} L0,${top} Q${vw / 2},${top - bulge} ${vw},${top} L${vw},${bottom} Z`;

export const CurveTransitionProvider = ({ children }) => {
  const svgRef = useRef(null);
  const pathRef = useRef(null);
  const busyRef = useRef(false);
  const navigate = useNavigate();

  const draw = (top, bottom, bulge) => {
    const path = pathRef.current;
    if (!path) return;
    path.setAttribute("d", buildPath(top, bottom, bulge, window.innerWidth));
  };

  const navigateWithCurve = useCallback(
    (to) => {
      if (busyRef.current) {
        navigate(to);
        return;
      }
      busyRef.current = true;

      const svg = svgRef.current;
      if (svg) svg.style.pointerEvents = "auto";

      const state = { p: 0 };
      const vh = window.innerHeight;
      draw(vh, vh, 0);

      // Phase 1: red curve rises from the bottom and covers the whole screen.
      gsap.to(state, {
        p: 1,
        duration: 0.6,
        ease: "power3.in",
        onUpdate: () => {
          const top = window.innerHeight * (1 - state.p);
          const bulge = AMPLITUDE * Math.sin(state.p * Math.PI);
          draw(top, window.innerHeight, bulge);
        },
        onComplete: () => {
          navigate(to);
          state.p = 0;

          // Phase 2: the whole red band keeps rising and exits off the top,
          // uncovering the new page underneath as it goes.
          gsap.to(state, {
            p: 1,
            duration: 0.6,
            delay: 0.1,
            ease: "power3.out",
            onUpdate: () => {
              const currentVh = window.innerHeight;
              const top = -currentVh * state.p;
              const bottom = currentVh * (1 - state.p);
              const bulge = AMPLITUDE * Math.sin(state.p * Math.PI);
              draw(top, bottom, bulge);
            },
            onComplete: () => {
              if (svg) svg.style.pointerEvents = "none";
              busyRef.current = false;
            },
          });
        },
      });
    },
    [navigate]
  );

  return (
    <CurveTransitionContext.Provider value={navigateWithCurve}>
      {children}
      <svg
        ref={svgRef}
        className="fixed inset-0 z-[9999]"
        style={{ width: "100vw", height: "100vh", pointerEvents: "none" }}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path ref={pathRef} fill="#ff0a0a" />
      </svg>
    </CurveTransitionContext.Provider>
  );
};
