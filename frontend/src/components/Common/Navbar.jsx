import React, { useState, useEffect, useRef, useMemo } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { HiOutlineShoppingBag, HiChevronDown } from "react-icons/hi";
import { HiMiniBars3BottomRight } from "react-icons/hi2";
import SearchBar from "./SearchBar";
import WishlistDrawer from "../Layout/WishlistDrawer";
import { IoIosClose } from "react-icons/io";
import { useDispatch, useSelector } from "react-redux";
import { logout } from "../../redux/slices/authSlice";
import axios from "axios";
import { gsap } from "gsap";
import { GiTreasureMap } from "react-icons/gi"; // example icon
import useSmartLoader from "../../hooks/useSmartLoader";
import { toast } from "sonner";
import Logo from "../../assets/logo1.png";
import useAvailableGenders from "../../hooks/useAvailableGenders";
import useCartDrawer from "../../hooks/useCartDrawer";
import { cachedGet } from "../../utils/httpCache";

// Desktop header action: an icon with its name below.
const ActionLabel = ({ children }) => <span className="text-[11px] font-semibold leading-none text-[#111111] whitespace-nowrap">{children}</span>;
const CountBadge = ({ count }) =>
  count > 0 && (
    <span
      className="absolute flex items-center justify-center font-bold text-white"
      style={{ top: "-8px", right: "-8px", minWidth: "16px", height: "16px", padding: "0 4px", borderRadius: "9999px", fontSize: "10px", background: "#FF0000" }}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
const UserIcon = () => (
  <svg aria-hidden width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#111111" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
    <circle cx="12" cy="8" r="4" />
    <path d="M4 20.5c.8-4 4-6 8-6s7.2 2 8 6" />
  </svg>
);

const Navbar = () => {
  const { openCart } = useCartDrawer();
  const [wishlistDrawerOpen, setWishlistDrawerOpen] = useState(false);
  const [wishlistItems, setWishlistItems] = useState([]);
  const [navDrawerOpen, setNavDrawerOpen] = useState(false);
  const [isNavbarFixed, setIsNavbarFixed] = useState(false);
  const [hideOnMobileProfileSubmenu, setHideOnMobileProfileSubmenu] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [drawerGender, setDrawerGender] = useState(null);
  const { cart } = useSelector((state) => state.cart);
  const { user } = useSelector((state) => state.auth);
  const location = useLocation();
  const dropdownRef = useRef();
  const [profileOpen, setProfileOpen] = useState(false);
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const [collabActive, setCollabActive] = useState(false);

  /* ── Gender nav hover dropdowns (Men / Women / Kids → categories) ── */
  const [openGender, setOpenGender] = useState(null);
  const availableGenders = useAvailableGenders();
  const navGenders = useMemo(() => availableGenders || ["Men", "Women"], [availableGenders]);
  const [genderCategories, setGenderCategories] = useState({});
  const genderDropdownRefs = useRef({});
  const genderCloseTimer = useRef(null);
  const categoriesFetchedFor = useRef(new Set());

  const fetchGenderCategories = (gender) => {
    if (categoriesFetchedFor.current.has(gender)) return;
    categoriesFetchedFor.current.add(gender);
    axios
      .get(`${import.meta.env.VITE_BACKEND_URL}/api/products/facets?gender=${gender}`)
      .then(({ data }) => {
        const cats = Array.isArray(data?.categories)
          ? [...data.categories].sort((a, b) => b.count - a.count).slice(0, 10)
          : [];
        setGenderCategories((prev) => ({ ...prev, [gender]: cats }));
      })
      .catch(() => {
        categoriesFetchedFor.current.delete(gender);
      });
  };

  const openGenderDropdown = (gender) => {
    clearTimeout(genderCloseTimer.current);
    fetchGenderCategories(gender);
    setOpenGender(gender);
  };

  const scheduleCloseGenderDropdown = () => {
    clearTimeout(genderCloseTimer.current);
    genderCloseTimer.current = setTimeout(() => setOpenGender(null), 150);
  };

  useEffect(() => {
    navGenders.forEach((gender) => {
      const el = genderDropdownRefs.current[gender];
      if (!el) return;
      gsap.killTweensOf(el);
      if (openGender === gender) {
        gsap.set(el, { pointerEvents: "auto" });
        gsap.fromTo(
          el,
          { autoAlpha: 0, y: -10 },
          { autoAlpha: 1, y: 0, duration: 0.32, ease: "power3.out" }
        );
      } else {
        gsap.to(el, {
          autoAlpha: 0,
          y: -10,
          duration: 0.2,
          ease: "power2.in",
          onComplete: () => gsap.set(el, { pointerEvents: "none" }),
        });
      }
    });
  }, [openGender, navGenders]);

  useEffect(() => () => clearTimeout(genderCloseTimer.current), []);

  useEffect(() => {
    const handleScroll = () => {
      // Only once the bar above the navbar has scrolled away.
      setIsNavbarFixed(window.scrollY > Math.max(10, document.getElementById("theme-bar")?.offsetHeight || 0));
    };

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);


  useEffect(() => {
    cachedGet("collabs:active", () => axios.get(`${import.meta.env.VITE_BACKEND_URL}/api/collabs/active`), 2 * 60 * 1000)
      .then(data => setCollabActive(data.isActive))
      .catch(() => setCollabActive(false));
  }, []);

  useEffect(() => {
    const token = localStorage.getItem("userToken");
    if (!user || !token) { setWishlistItems([]); return; }
    const refreshWishlist = () => axios.get(`${import.meta.env.VITE_BACKEND_URL}/api/wishlist`, {
      headers: { Authorization: `Bearer ${token}` },
    }).then((r) => setWishlistItems(Array.isArray(r.data) ? r.data : [])).catch(() => {});
    refreshWishlist();
    window.addEventListener("wishlist-updated", refreshWishlist);
    return () => window.removeEventListener("wishlist-updated", refreshWishlist);
  }, [user, wishlistDrawerOpen]);


  const { data: contactInfo } = useSmartLoader(() =>
    cachedGet("contact-settings", () => axios.get(`${import.meta.env.VITE_BACKEND_URL}/api/settings/contact`), 5 * 60_000)
  );

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    setProfileOpen(false);
    setNavDrawerOpen(false);
    setMobileSearchOpen(false);
  }, [location]);

  useEffect(() => {
    const onProfileSubmenu = (e) => {
      setHideOnMobileProfileSubmenu(Boolean(e?.detail?.hide));
    };
    window.addEventListener("profile-mobile-submenu", onProfileSubmenu);
    return () => window.removeEventListener("profile-mobile-submenu", onProfileSubmenu);
  }, []);

  useEffect(() => {
    if (!mobileSearchOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e) => e.key === "Escape" && setMobileSearchOpen(false);
    const onResize = () => window.innerWidth >= 1024 && setMobileSearchOpen(false);
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
    };
  }, [mobileSearchOpen]);

  const isCollection =location.pathname.startsWith("/collections/");
  const isActive = (path) => location.pathname === path;

  const cartItemCount =
    cart?.products?.reduce((total, product) => total + product.quantity, 0) || 0;
  const wishlistCount = wishlistItems.length;

  const toggleNavDrawer = () => {
    setNavDrawerOpen(!navDrawerOpen);
  };

  const toggleWishlistDrawer = () => {
    if (!user) { navigate("/login"); return; }
    setWishlistDrawerOpen((p) => !p);
  };

  const hideNavbarClass = hideOnMobileProfileSubmenu ? "hidden md:block" : "";

  return (
    <>
      {isNavbarFixed && !hideOnMobileProfileSubmenu && <div className={`storefront-nav-spacer ${isCollection ? "is-collection" : ""}`} />}
      <div
        className={`storefront-header ${isCollection ? "is-collection" : ""} ${hideNavbarClass} w-full ${
          isNavbarFixed
            ? "fixed top-0 left-0 right-0 z-40 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/80 shadow-[0_1px_8px_rgba(0,0,0,0.04)]"
            : "relative bg-transparent lg:bg-white lg:border-b lg:border-[#EEEEEE]"
        }`}
        style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
      >
      <nav className="storefront-nav" aria-label="Main navigation">
        {/* Logo */}
        <Link to="/" className="flex items-center space-x-2 group shrink-0" title="Raphaaa">
          <img
            src={Logo}
            alt="Raphaaa"
            className="h-9 sm:h-10 w-auto object-contain"
          />
        </Link>

        {/* Center Navigation — typography matches the reference's Men/Women/Kids
            nav row exactly: 14px/600, normal case, 32px gap, no letter-spacing. */}
        <div
          className="storefront-primary"
          style={{ gap: "32px", fontFamily: "'Plus Jakarta Sans', sans-serif" }}
        >
          <Link
            to="/"
            className="lg:hidden"
            aria-current={location.pathname === "/" || location.pathname === "/home" ? "page" : undefined}
          >
            Home
          </Link>
          {/* ✅ Show Exclusive Drop only when collab is active */}
          {collabActive && (
            <Link
              to="/exclusive-drop"
              style={{
                fontSize: "14px",
                fontWeight: 600,
                color: isActive("/exclusive-drop") ? "#111111" : "#444748",
              }}
              className="transition-colors duration-200 hover:text-[#111111]"
            >
              Exclusive Drop
            </Link>
          )}
          {navGenders.map(gender => (
            <div
              key={gender}
              className="relative flex items-center gap-1"
              onMouseEnter={() => openGenderDropdown(gender)}
              onMouseLeave={scheduleCloseGenderDropdown}
              onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) scheduleCloseGenderDropdown(); }}
              onKeyDown={(e) => { if (e.key === "Escape") setOpenGender(null); }}
            >
              <Link
                to={`/collections/all?gender=${gender}`}
                aria-current={new URLSearchParams(location.search).get("gender") === gender ? "page" : undefined}
              >
                {gender}
              </Link>
              <button
                type="button"
                aria-label={`${gender} categories`}
                aria-expanded={openGender === gender}
                onClick={() => openGenderDropdown(gender)}
                className="flex h-6 w-5 items-center justify-center text-[#111111]"
              >
                <HiChevronDown aria-hidden className={`h-4 w-4 transition-transform duration-200 ${openGender === gender ? "rotate-180" : ""}`} />
              </button>

              <div
                ref={(el) => { genderDropdownRefs.current[gender] = el; }}
                onMouseEnter={() => openGenderDropdown(gender)}
                onMouseLeave={scheduleCloseGenderDropdown}
                className="absolute left-1/2 -translate-x-1/2 top-full pt-3 z-50"
                style={{ opacity: 0, pointerEvents: "none" }}
              >
                <div className="min-w-[220px] bg-white rounded-xl shadow-xl border border-gray-100 py-2 px-1.5">
                  {genderCategories[gender]?.length ? (
                    genderCategories[gender].map(({ _id: category, count }) => (
                      <Link
                        key={category}
                        to={`/collections/all?gender=${gender}&category=${encodeURIComponent(category)}`}
                        className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-[13px] font-semibold text-gray-700 hover:bg-sky-50 hover:text-sky-700 transition-colors"
                      >
                        <span className="truncate">{category}</span>
                        <span className="text-[11px] font-normal text-gray-400">{count}</span>
                      </Link>
                    ))
                  ) : (
                    <div className="px-3 py-2 text-[13px] text-gray-400">Loading…</div>
                  )}
                  <div className="border-t border-gray-100 mt-1 pt-1">
                    <Link
                      to={`/collections/all?gender=${gender}`}
                      className="block px-3 py-2 rounded-lg text-[13px] font-bold text-sky-600 hover:bg-sky-50 transition-colors"
                    >
                      View All {gender}
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          ))}
          <Link
            to="/studio"
            aria-current={location.pathname === "/studio" ? "page" : undefined}
          >
            Studio
            <span className="ml-1.5 align-top rounded-full bg-[#E11B22] px-1.5 py-0.5 text-[8px] font-extrabold uppercase tracking-wider text-white">
              New
            </span>
          </Link>
        </div>

        {/* Search (desktop) */}
        <div className="storefront-search text-[#111111]">
          <SearchBar variant="navbar" />
        </div>

        {/* Right side: Wishlist → Cart → Account */}
        <div className="storefront-actions">
          {user &&
            (user.role === "admin" ||
              user.role === "merchantise" ||
              user.role === "marketing" ||
              user.role === "delivery_boy") && (
              <Link
                to={user.role === "delivery_boy" ? "/admin/orders" : "/admin"}
                className="hidden sm:inline-flex px-3 md:px-4 py-2 text-xs font-bold uppercase tracking-wide text-white bg-[#111111] rounded-full hover:bg-[#E11B22] transition-colors duration-300 whitespace-nowrap"
              >
                {user.role === "admin"
                  ? "Admin Panel"
                  : user.role === "merchantise"
                    ? "Merchandise Panel"
                    : user.role === "marketing"
                      ? "Marketing Panel"
                      : "Delivery Panel"}
              </Link>
            )}

          {/* Mobile/tablet search toggle (shown < 1024px, before Login/Account) */}
          <button
            onClick={() => setMobileSearchOpen(true)}
            aria-label="Open search"
            className="storefront-search-toggle w-9 h-9 items-center justify-center rounded"
            style={{ border: 0, background: "transparent" }}
            title="Search"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#111111" strokeWidth="1.8" strokeLinecap="round">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </svg>
          </button>

          {/* Menu (mobile / tablet) — beside the search icon */}
          <button onClick={toggleNavDrawer} aria-label="Open menu" className="lg:hidden shrink-0 w-9 h-9 flex items-center justify-center">
            <HiMiniBars3BottomRight className="h-6 w-6 text-[#111111]" />
          </button>

          <button type="button" onClick={toggleWishlistDrawer} aria-label={`Wishlist, ${wishlistCount} items`} className="storefront-action">
            <span className="relative inline-flex">
              <svg aria-hidden width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#111111" strokeWidth="1.8" strokeLinejoin="round">
                <path d="M12 20.5s-7.5-4.6-9.4-9.1C1.2 7.9 3.4 4.5 6.9 4.5c2 0 3.5 1.1 5.1 3 1.6-1.9 3.1-3 5.1-3 3.5 0 5.7 3.4 4.3 6.9-1.9 4.5-9.4 9.1-9.4 9.1z" />
              </svg>
              <CountBadge count={wishlistCount} />
            </span>
            <ActionLabel>Wishlist</ActionLabel>
          </button>

          <button type="button" onClick={openCart} aria-label={`Cart, ${cartItemCount} items`} className="storefront-action">
            <span className="relative inline-flex">
              <svg aria-hidden width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#111111" strokeWidth="1.8" strokeLinejoin="round">
                <path d="M5 8h14l-1 12H6L5 8z" />
                <path d="M9 8V6a3 3 0 0 1 6 0v2" />
              </svg>
              <CountBadge count={cartItemCount} />
            </span>
            <ActionLabel>Cart</ActionLabel>
          </button>

          {/* Account (profile dropdown / login) */}
          <div className="flex items-center lg:ml-2 lg:border-l lg:border-gray-200 lg:pl-3">
            {user ? (
              user.role === "customer" && (
                <div className="relative hidden lg:block" ref={dropdownRef}>
                  <button
                    aria-label="Account menu"
                    aria-expanded={profileOpen}
                    onClick={() => setProfileOpen((prev) => !prev)}
                    className="flex items-center gap-2 px-2 py-1 rounded-md hover:bg-[#F5F5F6] transition-all"
                  >
                    {user.photo ? (
                      <img
                        src={user.photo}
                        alt="Profile"
                        className="w-8 h-8 rounded-full object-cover border border-[#EEEEEE] shadow-sm"
                      />
                    ) : (
                      <UserIcon />
                    )}

                    <span className="max-w-[110px] truncate text-[13px] font-bold text-[#111111]">
                      Hi, {user.name?.trim().split(/\s+/)[0] || "there"}
                    </span>
                    <HiChevronDown className="h-4 w-4 text-[#94969F]" />
                  </button>


                  {profileOpen && (
                    <div className="absolute right-0 mt-2 w-44 bg-white border border-[#EEEEEE] rounded shadow-lg z-50">
                      <Link
                        to="/profile"
                        className="block px-4 py-2 text-sm text-[#444748] hover:bg-[#F5F5F6] hover:text-[#111111]"
                      >
                        View Profile
                      </Link>
                      <Link
                        to="/my-orders"
                        className="block px-4 py-2 text-sm text-[#444748] hover:bg-[#F5F5F6] hover:text-[#111111]"
                      >
                        My Orders
                      </Link>
                      <Link
                        to="/prebookings"
                        className="block px-4 py-2 text-sm text-[#444748] hover:bg-[#F5F5F6] hover:text-[#111111]"
                      >
                        My Prebookings
                      </Link>
                      <button
                        onClick={() => {
                          localStorage.removeItem("userInfo");
                          dispatch(logout());
                          toast.success("Logged out successfully!");
                          navigate("/login");
                        }}
                        className="w-full text-left px-4 py-2 text-sm text-[#E11B22] hover:bg-[#F5F5F6]"
                      >
                        Logout
                      </button>
                    </div>
                  )}
                </div>
              )
            ) : (
              <Link
                to="/login"
                title="Login"
                className="hidden lg:inline-flex items-center gap-2 px-2 py-1 rounded-md hover:bg-[#F5F5F6] text-[13px] font-bold text-[#111111] whitespace-nowrap transition-colors"
              >
                <UserIcon />
                Login
              </Link>
            )}
          </div>

        </div>
      </nav>
      </div>

      {/* Full-screen search page for mobile / tablet */}
      {mobileSearchOpen && (
        <div
          className="storefront-mobile-search fixed inset-0 z-[100] bg-white overflow-y-auto lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Search"
          style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
        >
          <div className="relative px-3 pt-3 pb-6">
            <button
              onClick={() => setMobileSearchOpen(false)}
              aria-label="Close search"
              className="absolute left-3 top-[16px] z-10 w-9 h-9 flex items-center justify-center rounded-full hover:bg-[#F5F5F6]"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#111111" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M15 18l-6-6 6-6" />
              </svg>
            </button>
            <SearchBar variant="pillDesktop" autoFocus fullscreen className="w-full" />
          </div>
        </div>
      )}

      <WishlistDrawer
        drawerOpen={wishlistDrawerOpen}
        toggleWishlistDrawer={toggleWishlistDrawer}
        wishlistItems={wishlistItems}
      />

      {navDrawerOpen && <div className="fixed inset-0 bg-black/40 z-40" onClick={toggleNavDrawer} />}
      {/* Mobile Drawer */}
      <div
        className={`fixed top-0 left-0 w-[86%] sm:w-[70%] md:w-[48%] h-full bg-white shadow-xl transform transition-transform duration-300 z-50 ${navDrawerOpen ? "translate-x-0" : "-translate-x-full"
          }`}
      >
        <div className="flex justify-end p-4">
          <button
            onClick={toggleNavDrawer}
            className="text-[#444748] hover:text-[#111111]"
          >
            <IoIosClose className="h-6 w-6" />
          </button>
        </div>
        <div className="px-4 pb-32 overflow-y-auto h-[calc(100%-56px)]" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
          {/* Shop by gender → categories */}
          <nav aria-label="Shop by gender">
            {navGenders.map((gender) => {
              const open = drawerGender === gender;
              return (
                <div key={gender} className="border-b border-[#EEEEEE]">
                  <button
                    type="button"
                    onClick={() => {
                      fetchGenderCategories(gender);
                      setDrawerGender(open ? null : gender);
                    }}
                    aria-expanded={open}
                    className="w-full flex items-center justify-between py-3.5 text-base font-extrabold uppercase tracking-wide text-[#111111]"
                  >
                    {gender}
                    <HiChevronDown className={`h-5 w-5 text-[#94969F] transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
                  </button>
                  {open && (
                    <div className="pb-3 pl-3">
                      {genderCategories[gender]?.length ? (
                        genderCategories[gender].map(({ _id: category }) => (
                          <Link
                            key={category}
                            to={`/collections/all?gender=${gender}&category=${encodeURIComponent(category)}`}
                            onClick={toggleNavDrawer}
                            className="block py-2 text-sm font-medium text-[#444748] hover:text-[#E11B22]"
                          >
                            {category}
                          </Link>
                        ))
                      ) : (
                        <div className="py-2 text-sm text-[#94969F]">Loading…</div>
                      )}
                      <Link
                        to={`/collections/all?gender=${gender}`}
                        onClick={toggleNavDrawer}
                        className="block py-2 text-sm font-bold text-sky-600"
                      >
                        View All {gender}
                      </Link>
                    </div>
                  )}
                </div>
              );
            })}
          </nav>

          <hr className="my-4 border-t-2 border-[#111111]/10" />

          <nav className="space-y-4">
            {[
              { path: "/studio", label: "Studio · Beta" },
              { path: "/contact-us", label: "Contact Us" },
              { path: "/faq", label: "FAQ" },
              { path: "/about", label: "About Us" },
              { path: "/wishlist", label: `Wishlist${wishlistCount ? ` (${wishlistCount})` : ""}` },
              { path: "/privacy-policy", label: "Privacy & Policy" },
              { path: "/terms", label: "Terms & Conditions" },
              { path: "/shipping-policy", label: "Shipping Policy" },
              { path: "/return-policy", label: "Return Policy" },
            ].map((link) => (
              <Link
                key={link.path}
                to={link.path}
                onClick={toggleNavDrawer}
                className="block text-[#444748] hover:text-[#E11B22] text-sm font-semibold uppercase tracking-wide transition"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="mt-8 pt-4 border-t border-[#EEEEEE]">
            <h3 className="text-[10px] font-bold uppercase tracking-widest text-[#94969F] mb-1">Contact</h3>
            {contactInfo?.showGmail && (
              <a href={`mailto:${contactInfo.gmail}`} className="text-xs text-[#444748]">{contactInfo.gmail}</a>
            )} |{" "}
            {contactInfo?.showPhone && (
              <a href={`tel:${contactInfo.phone}`} className="text-xs text-[#444748]">{contactInfo.phone}</a>
            )}
          </div>
        </div>
      </div>
    </>
  );
};

export default Navbar;
