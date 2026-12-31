import { useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";

// The height check keeps phones turned sideways on the phone checkout.
const CHECKOUT_MODAL_SCREEN = "(min-width: 768px) and (min-height: 500px)";
// Pages that shouldn't sit behind a modal.
const NOT_A_BACKGROUND = /^\/(login|register|forgot-password|reset-password|verify-mobile|cart|checkout|s|admin|administrator|executive)(\/|$)/i;
// These send a logged-out visitor to /login, so they can't sit behind it either.
const NEEDS_LOGIN = /^\/(profile|wishlist|my-activity|prebookings|refer|track)(\/|$)/i;
const HOME = { pathname: "/", search: "", hash: "", key: "modal-background" };

/* /login (always) and /checkout (tablet and larger) open over the page the
   shopper was on. Returns the location the page routes should render, which
   modal is open ("login", "checkout" or ""), and how to close it. */
export default function useRouteModal() {
  const location = useLocation();
  const navigate = useNavigate();
  const lastPage = useRef(null); // { location, index }
  const lastPublicPage = useRef(null);
  const session = useRef(null); // decided once per visit, so resizing or rotating can't interrupt a payment

  const route = location.pathname.match(/^\/(login|checkout)\/?$/i)?.[1].toLowerCase();
  if (!route) {
    session.current = null;
    if (!NOT_A_BACKGROUND.test(location.pathname)) {
      lastPage.current = { location, index: window.history.state?.idx };
      if (!NEEDS_LOGIN.test(location.pathname)) lastPublicPage.current = lastPage.current;
    }
    return { location, modal: "" };
  }

  if (session.current?.route !== route) {
    const page = (route === "login" ? lastPublicPage : lastPage).current;
    const behind = page?.location || HOME;
    session.current = {
      route,
      isModal: route === "login" || window.matchMedia(CHECKOUT_MODAL_SCREEN).matches,
      index: page?.index,
      // The cart drawer closes as the modal opens.
      behind: { ...behind, state: { ...behind.state, cartOpen: false, checkoutOpen: route === "checkout" } },
    };
  }
  const { isModal, behind, index } = session.current;
  if (!isModal) return { location, modal: "" };

  const close = () => {
    const steps = index == null ? 0 : index - window.history.state?.idx;
    if (steps) navigate(steps);
    else navigate("/", { replace: true });
  };
  return { location: behind, modal: route, close };
}
