import { useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";

// The height check keeps phones turned sideways on the phone checkout.
const MODAL_SCREEN = "(min-width: 768px) and (min-height: 500px)";
// Pages that shouldn't sit behind the checkout.
const NOT_A_BACKGROUND = /^\/(login|register|forgot-password|reset-password|verify-mobile|cart|s|admin)(\/|$)/i;

/* On tablet, laptop and desktop, /checkout opens over the page the shopper was
   on. Returns the location the page routes should render, whether the modal is
   open, and how to close it. */
export default function useCheckoutModal() {
  const location = useLocation();
  const navigate = useNavigate();
  const background = useRef(null); // { location, index } of the last normal page
  const session = useRef(null); // decided once per checkout, so resizing or rotating can't interrupt a payment

  if (!/^\/checkout\/?$/i.test(location.pathname)) {
    session.current = null;
    if (!NOT_A_BACKGROUND.test(location.pathname)) {
      background.current = { location, index: window.history.state?.idx };
    }
    return { location, isModal: false };
  }

  if (!session.current) {
    const page = background.current?.location || { pathname: "/", search: "", hash: "", key: "checkout-background" };
    session.current = {
      isModal: window.matchMedia(MODAL_SCREEN).matches,
      // The cart drawer closes as the checkout opens.
      behind: { ...page, state: { ...page.state, cartOpen: false, checkoutOpen: true } },
    };
  }
  const { isModal, behind } = session.current;
  if (!isModal) return { location, isModal };

  const close = () => {
    const steps = background.current ? background.current.index - window.history.state?.idx : 0;
    if (steps) navigate(steps);
    else navigate("/", { replace: true });
  };
  return { location: behind, isModal, close };
}
