import { useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";

/* The cart drawer's open state lives in the history entry, not in a store, so
   the phone's Back button closes it and Back from checkout reopens it. */
export default function useCartDrawer() {
  const location = useLocation();
  const navigate = useNavigate();
  const isOpen = Boolean(location.state?.cartOpen);

  const openCart = useCallback(() => {
    if (isOpen) return;
    navigate(
      { pathname: location.pathname, search: location.search, hash: location.hash },
      { state: { ...location.state, cartOpen: true, cartPushed: true }, preventScrollReset: true }
    );
  }, [isOpen, location, navigate]);

  const closeCart = useCallback(() => {
    if (!isOpen) return;
    if (location.state.cartPushed) {
      navigate(-1);
      return;
    }
    // Opened by visiting /cart directly: there is no earlier entry to go back to.
    navigate(
      { pathname: location.pathname, search: location.search, hash: location.hash },
      { replace: true, state: { ...location.state, cartOpen: false } }
    );
  }, [isOpen, location, navigate]);

  return { isOpen, openCart, closeCart };
}
