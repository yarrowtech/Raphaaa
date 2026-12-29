import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { toast } from "sonner";
import axios from "axios";
import { ChevronLeft, ChevronRight, Minus, Plus, Shirt, Camera, Upload, X, Check } from "lucide-react";
import { addToCart } from "../redux/slices/cartSlice";
import useCartDrawer from "../hooks/useCartDrawer";
import HybridTryOnStage from "../components/VirtualTryOn/HybridTryOnStage";
import "./VirtualTryOnPage.css";

gsap.registerPlugin(ScrollTrigger);

const EMPTY_PRODUCT = { name: "", price: 0, priceLabel: "", color: "#e9e5dc", colors: [], sizes: [], images: [], countInStock: 0 };
const EMPTY_PRODUCTS = [EMPTY_PRODUCT];

const itemVariants = { hidden: { opacity: 0, y: 35 }, visible: (i) => ({ opacity: 1, y: 0, transition: { duration: .75, delay: i * .09, ease: [.22, 1, .36, 1] } }) };

export default function VirtualTryOnPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const requestedProductId = searchParams.get("product");
  const dispatch = useDispatch();
  const { openCart } = useCartDrawer();
  const { user, guestId } = useSelector((state) => state.auth);
  const pageRef = useRef(null);
  const stageRef = useRef(null);
  const carouselRef = useRef(null);
  const carouselDragRef = useRef({ active: false, startX: 0, scrollLeft: 0, moved: false });
  const shouldCenterCarouselRef = useRef(true);
  const carouselScrollFrameRef = useRef(null);
  const photoStepRef = useRef(null);
  const uploadRef = useRef(null);
  const cameraRef = useRef(null);
  const streamRef = useRef(null);
  const [selectedProduct, setSelectedProduct] = useState(0);
  const [selectedColour, setSelectedColour] = useState(0);
  const [selectedSize, setSelectedSize] = useState("M");
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [carouselIndex, setCarouselIndex] = useState(0);
  const [showPhotoStep, setShowPhotoStep] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [photo, setPhoto] = useState("");
  const [cameraError, setCameraError] = useState("");
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);
  const [addingToCart, setAddingToCart] = useState(false);
  const [catalogProducts, setCatalogProducts] = useState([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState(false);
  const productOptions = catalogProducts.length ? catalogProducts : EMPTY_PRODUCTS;
  const activeProduct = productOptions[Math.min(selectedProduct, productOptions.length - 1)];
  const availableColours = activeProduct?.id && activeProduct?.colors?.length ? activeProduct.colors : [];
  const activeColour = availableColours[Math.min(selectedColour, availableColours.length - 1)] || activeProduct.color;
  const selectedColorVariant = activeProduct?.colorVariants?.find((variant) => variant.color === activeColour);
  const availableSizes = selectedColorVariant?.sizes?.length ? selectedColorVariant.sizes.map((entry) => entry.size) : activeProduct?.sizes?.length ? activeProduct.sizes : [];
  const variantImages = selectedColorVariant?.images?.map((image) => image.url).filter(Boolean) || [];
  const activeImages = variantImages.length ? variantImages : activeProduct?.images?.length ? activeProduct.images : [];
  const activePriceLabel = activeProduct?.priceLabel || activeProduct?.price || "";
  const activeOverlayUrl = activeProduct?.arOverlayUrl || selectedColorVariant?.images?.[0]?.url || activeImages[0] || "";

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.fromTo(".vto-hero-line", { yPercent: 120 }, { yPercent: 0, duration: 1.15, stagger: .12, ease: "power4.out" });
      gsap.fromTo(".vto-configurator", { y: 90, opacity: 0 }, { y: 0, opacity: 1, duration: 1.1, ease: "power3.out", scrollTrigger: { trigger: ".vto-configurator", start: "top 88%" } });
      gsap.fromTo(".vto-ticker-track", { xPercent: 4 }, { xPercent: -15, ease: "none", scrollTrigger: { trigger: ".vto-ticker", start: "top bottom", end: "bottom top", scrub: 1.2 } });
    }, pageRef);
    return () => ctx.revert();
  }, []);

  useEffect(() => {
    if (!stageRef.current) return;
    gsap.fromTo(stageRef.current, { opacity: .72, scale: .97 }, { opacity: 1, scale: 1, duration: .55, ease: "power3.out" });
  }, [selectedImageIndex, selectedProduct, selectedColour]);

  useEffect(() => {
    const carousel = carouselRef.current;
    const activeCard = carousel?.querySelector(`[data-card-index="${carouselIndex}"]`);
    if (!carousel || !activeCard) return;
    if (!shouldCenterCarouselRef.current) {
      shouldCenterCarouselRef.current = true;
      return;
    }

    const targetLeft = activeCard.offsetLeft - (carousel.clientWidth - activeCard.clientWidth) / 2;
    carousel.scrollTo({ left: targetLeft, behavior: "smooth" });
  }, [carouselIndex, catalogProducts.length]);

  useEffect(() => () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setCatalogLoading(true);
    const backend = import.meta.env.VITE_BACKEND_URL;
    Promise.all([
      axios.get(`${backend}/api/products?limit=12`, { signal: controller.signal }),
      requestedProductId
        ? axios.get(`${backend}/api/products/${requestedProductId}`, { signal: controller.signal }).catch(() => null)
        : Promise.resolve(null),
    ])
      .then(([{ data }, requestedRes]) => {
        const rows = Array.isArray(data) ? data : data?.products || [];
        const requestedProduct = requestedRes?.data;
        const merged = requestedProduct && !rows.some((row) => row._id === requestedProduct._id)
          ? [requestedProduct, ...rows]
          : rows;
        const normalized = merged.filter((product) => product?._id && product?.images?.[0]?.url).map((product) => ({
          id: product._id,
          name: product.name || "Raphaaa piece",
          price: Number(product.displayPrice ?? product.discountPrice ?? product.price ?? 0),
          priceLabel: `₹${Number(product.displayPrice ?? product.discountPrice ?? product.price ?? 0).toLocaleString("en-IN")}`,
          image: product.images[0].url,
          hoverImage: product.images[1]?.url || product.images[0].url,
          images: product.images.map((image) => image.url).filter(Boolean),
          color: product.colors?.[0] || product.colorVariants?.[0]?.color || "#e9e5dc",
          colors: [...new Set([...(product.colors || []), ...(product.colorVariants || []).map((variant) => variant.color)].filter(Boolean))],
          sizes: [...new Set([...(product.sizes || []), ...(product.colorVariants || []).flatMap((variant) => (variant.sizes || []).map((size) => size.size))].filter(Boolean))],
          colorVariants: product.colorVariants || [],
          variants: product.variants || [],
          sku: product.sku || "",
          countInStock: Number(product.countInStock || 0),
          returnDays: Number(product.returnPolicy?.days || 0),
          sizeChart: product.sizeChart || null,
          arOverlayUrl: product.arOverlayImage?.url || "",
          slug: String(product.name || "product").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, ""),
        }));
        setCatalogProducts(normalized);
        setCatalogError(normalized.length === 0);
        shouldCenterCarouselRef.current = true;
        if (requestedProductId) {
          const index = normalized.findIndex((product) => product.id === requestedProductId);
          if (index >= 0) {
            setSelectedProduct(index);
            setCarouselIndex(index);
            setShowPhotoStep(true);
            return;
          }
        }
        setCarouselIndex(0);
      })
      .catch((error) => {
        if (error?.name !== "CanceledError") setCatalogError(true);
      })
      .finally(() => setCatalogLoading(false));
    return () => controller.abort();
  }, [requestedProductId]);

  useEffect(() => {
    if (cameraOpen && cameraRef.current && streamRef.current) {
      cameraRef.current.srcObject = streamRef.current;
      cameraRef.current.play().catch(() => {});
    }
  }, [cameraOpen]);

  useEffect(() => {
    const closeOnEscape = (event) => {
      if (event.key !== "Escape") return;
      setSizeGuideOpen(false);
      if (cameraOpen) stopCamera();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [cameraOpen]);

  useEffect(() => {
    setSelectedColour(0);
    setSelectedImageIndex(0);
    setZoom(1);
    const nextProduct = productOptions[Math.min(selectedProduct, productOptions.length - 1)];
    const nextSizes = nextProduct?.sizes?.length ? nextProduct.sizes : [];
    if (!nextSizes.includes(selectedSize)) setSelectedSize(nextSizes[0] || "");
  }, [selectedProduct, catalogProducts.length, productOptions, selectedSize]);

  const carouselProducts = catalogProducts;
  const carouselCount = carouselProducts.length;
  const moveCarousel = (direction) => {
    shouldCenterCarouselRef.current = true;
    setCarouselIndex((current) => Math.min(carouselCount - 1, Math.max(0, current + direction)));
  };
  const scrollToConfigurator = () => {
    const configurator = document.querySelector(".vto-configurator");
    if (!configurator) return;

    const sectionTop = configurator.getBoundingClientRect().top + window.scrollY;
    const centeredOffset = Math.max(32, (window.innerHeight - configurator.offsetHeight) / 2);
    window.scrollTo({ top: Math.max(0, sectionTop - centeredOffset), behavior: "smooth" });
  };

  const revealPhotoStep = () => {
    setShowPhotoStep(true);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => photoStepRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
    });
  };

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setCameraOpen(false);
  };

  const openCamera = async () => {
    setCameraError("");
    setPhoto("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
      streamRef.current = stream;
      setCameraOpen(true);
    } catch {
      setCameraError("Camera access was unavailable. Please allow camera permission or upload a photo instead.");
    }
  };

  const handleUpload = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setCameraError("Please choose a JPG, PNG or WEBP image.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setCameraError("That image is larger than 10 MB. Please choose a smaller photo.");
      return;
    }
    stopCamera();
    setPhoto(URL.createObjectURL(file));
    setCameraError("");
  };

  const capturePhoto = () => {
    const video = cameraRef.current;
    if (!video?.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d").drawImage(video, 0, 0);
    setPhoto(canvas.toDataURL("image/jpeg", .92));
    stopCamera();
  };

  const selectCarouselProduct = (product, index) => {
    shouldCenterCarouselRef.current = true;
    setCarouselIndex(index);
    const productIndex = catalogProducts.findIndex((item) => item.id === product.id);
    if (productIndex >= 0) {
      setSelectedProduct(productIndex);
      setSelectedColour(0);
    }
  };

  const openCatalogProduct = (product) => {
    if (!product.id) return;
    navigate(`/product/${product.slug}/p/${product.id}`);
  };

  const handleCarouselWheel = (event) => {
    if (!carouselRef.current || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
    event.preventDefault();
    shouldCenterCarouselRef.current = false;
    carouselRef.current.scrollLeft += event.deltaY;
  };

  const updateCarouselSelectionFromScroll = () => {
    if (carouselScrollFrameRef.current) return;
    carouselScrollFrameRef.current = window.requestAnimationFrame(() => {
      carouselScrollFrameRef.current = null;
      const carousel = carouselRef.current;
      if (!carousel) return;
      const center = carousel.scrollLeft + carousel.clientWidth / 2;
      const cards = [...carousel.querySelectorAll("[data-card-index]")];
      if (!cards.length) return;
      const closest = cards.reduce((best, card) => Math.abs(card.offsetLeft + card.clientWidth / 2 - center) < Math.abs(best.offsetLeft + best.clientWidth / 2 - center) ? card : best, cards[0]);
      const nextIndex = Number(closest.dataset.cardIndex);
      if (Number.isFinite(nextIndex) && nextIndex !== carouselIndex) {
        shouldCenterCarouselRef.current = false;
        setCarouselIndex(nextIndex);
      }
    });
  };

  const startCarouselDrag = (event) => {
    const carousel = carouselRef.current;
    if (!carousel) return;
    carouselDragRef.current = { active: true, startX: event.clientX, scrollLeft: carousel.scrollLeft, moved: false };
    carousel.setPointerCapture?.(event.pointerId);
  };

  const moveCarouselDrag = (event) => {
    const carousel = carouselRef.current;
    const drag = carouselDragRef.current;
    if (!carousel || !drag.active) return;
    const distance = event.clientX - drag.startX;
    if (Math.abs(distance) > 6) drag.moved = true;
    carousel.scrollLeft = drag.scrollLeft - distance;
  };

  const endCarouselDrag = () => {
    carouselDragRef.current.active = false;
  };

  const addCurrentLook = async (buyNow = false) => {
    if (!activeProduct?.id) {
      toast.error("This preview product is not connected to the catalogue.");
      return;
    }
    if (!selectedSize) {
      toast.error("Please select a size.");
      return;
    }
    const colorVariant = activeProduct.colorVariants?.find((variant) => variant.color === activeColour);
    const sizeVariant = colorVariant?.sizes?.find((entry) => entry.size === selectedSize);
    const legacyVariant = activeProduct.variants?.find((variant) => variant.color === activeColour && variant.size === selectedSize);
    setAddingToCart(true);
    try {
      const result = await dispatch(addToCart({
        productId: activeProduct.id,
        quantity: 1,
        size: selectedSize,
        color: colorVariant?.colorName || activeColour,
        sku: sizeVariant?.sku || legacyVariant?.sku || activeProduct.sku,
        userId: user?._id,
        guestId,
      }));
      if (result.meta.requestStatus !== "fulfilled") throw new Error("Cart request failed");
      if (buyNow) navigate(user ? "/checkout" : "/login?redirect=%2Fcheckout");
      else openCart();
    } catch {
      toast.error("We couldn't add this product. Please try again.");
    } finally {
      setAddingToCart(false);
    }
  };

  return (
    <main ref={pageRef} className="vto-page">
      <section className="vto-hero" aria-labelledby="vto-title">
        <h1 id="vto-title" className="vto-title"><span className="vto-line-mask"><span className="vto-hero-line">Try it on</span></span><span className="vto-line-mask"><span className="vto-hero-line">Before <em>you buy</em></span></span></h1>
        <motion.p custom={0} variants={itemVariants} initial="hidden" animate="visible" className="vto-intro">Take or upload a clear photo, choose a piece from the collection,<br className="hidden sm:block" /> and create a visual preview before adding the exact colour<br className="hidden sm:block" /> and size to your bag.</motion.p>
        <motion.button custom={1} variants={itemVariants} initial="hidden" animate="visible" className="vto-primary" onClick={revealPhotoStep}>Start Virtual Try-On</motion.button>
      </section>

      <AnimatePresence>
        {showPhotoStep && (
          <motion.section ref={photoStepRef} className="vto-photo-step" initial={{ opacity: 0, y: 70 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: .75, ease: [.22, 1, .36, 1] }} aria-labelledby="photo-step-title">
            <button className="vto-photo-close" aria-label="Close photo step" onClick={() => { stopCamera(); setShowPhotoStep(false); }}><X /></button>
            <div className="vto-photo-copy">
              <span>Step 01</span>
              <h2 id="photo-step-title">See it on<br /><em>the real you.</em></h2>
              <p>Upload a clear photo or use your camera. For the best result, face forward with both shoulders visible and in good lighting.</p>
              <p className="vto-photo-warning">Make sure <strong>both shoulders are clearly visible</strong> in the photo — the garment is fitted to your shoulder line, so a photo that's too close, too far, or at an angle won't fit correctly.</p>
              {activeProduct?.id && (
                <div className="vto-selected-garment">
                  <span className="vto-selected-garment-image" style={{ background: activeColour }}>
                    {activeProduct.image && <img src={activeProduct.image} alt="" />}
                  </span>
                  <span>
                    <small>Trying on</small>
                    <strong>{activeProduct.name}</strong>
                  </span>
                </div>
              )}
              <div className="vto-photo-actions">
                <button onClick={() => uploadRef.current?.click()}><Upload />Upload photo</button>
                <button onClick={openCamera}><Camera />Open camera</button>
                <input ref={uploadRef} type="file" accept="image/png,image/jpeg,image/webp" onChange={handleUpload} hidden />
              </div>
              {cameraError && <p className="vto-camera-error">{cameraError}</p>}
            </div>
            <div className="vto-photo-preview">
              {!photo && !cameraOpen && <div className="vto-photo-placeholder"><span><Camera /></span><strong>Your photo appears here</strong><small>JPG, PNG or WEBP · Maximum 10 MB</small></div>}
              {cameraOpen && <><video ref={cameraRef} muted playsInline /><button className="vto-shutter" onClick={capturePhoto} aria-label="Take photo"><span /></button></>}
              {photo && <><img src={photo} alt="Your virtual try-on reference" /><button className="vto-retake" onClick={() => { setPhoto(""); uploadRef.current?.click(); }}><Upload />Choose another</button></>}
            </div>
            {photo && <motion.button className="vto-photo-continue" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} onClick={scrollToConfigurator}><Check />Use this photo</motion.button>}
          </motion.section>
        )}
      </AnimatePresence>

      <section className="vto-configurator" aria-label="Virtual try-on configurator">
        <aside className="vto-products">
          <p className="vto-kicker">Shop the collection</p>
          <div className="vto-product-list">
            {catalogLoading && <div className="vto-config-status">Loading products…</div>}
            {!catalogLoading && catalogError && <div className="vto-config-status">The catalogue is temporarily unavailable.</div>}
            {!catalogLoading && catalogProducts.slice(0, 6).map((product, index) => (
              <button key={product.id || product.name} className={`vto-product ${selectedProduct === index ? "is-active" : ""}`} onClick={() => setSelectedProduct(index)}>
                <span className="vto-swatch-card" style={{ background: product.color }}>{product.image && <img src={product.image} alt="" />}</span>
                <span><strong>{product.name}</strong><small>{product.priceLabel || product.price}</small></span>
              </button>
            ))}
          </div>
        </aside>
        <div className="vto-stage">
          {!photo && activeImages.length > 1 && <div className="vto-view-switcher" role="group" aria-label="Product photos">{activeImages.map((_, index) => <button key={index} className={selectedImageIndex === index ? "is-active" : ""} onClick={() => setSelectedImageIndex(index)}>Photo {index + 1}</button>)}</div>}
          <div ref={stageRef} className={`vto-model-wrap vto-real-product-preview ${photo ? "has-user-photo" : ""}`}>
            {photo ? (
              <HybridTryOnStage
                photoUrl={photo}
                overlayUrl={activeOverlayUrl}
                productId={activeProduct.id}
                color={activeColour}
                zoom={zoom}
              />
            ) : activeImages.length ? (
              <img className="vto-product-preview-image" src={activeImages[Math.min(selectedImageIndex, activeImages.length - 1)]} alt={activeProduct.name} style={{ transform: `scale(${zoom})` }} />
            ) : (
              <div className="vto-stage-empty">{catalogLoading ? "Loading catalogue…" : "Catalogue photography is unavailable."}</div>
            )}
          </div>
          <div className="vto-stage-tools"><button aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(1.35, +(z + .1).toFixed(2)))}><Plus /></button><button aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(.7, +(z - .1).toFixed(2)))}><Minus /></button></div>
          <p className="vto-hint">
            {photo
              ? "AI-generated garment fit · Use zoom to inspect"
              : "Actual catalogue photography · Use zoom to adjust"}
          </p>
        </div>
        <aside className="vto-details">
          {!activeProduct.id ? <div className="vto-config-status">{catalogLoading ? "Loading product details…" : "Product details are unavailable."}</div> : <>
            {availableColours.length > 0 && <div><p className="vto-kicker">Available colour</p><div className="vto-colours">{availableColours.map((colour, index) => <button key={`${colour}-${index}`} aria-label={`Select colour ${colour}`} className={selectedColour === index ? "is-active" : ""} style={{ background: colour }} onClick={() => { setSelectedColour(index); setSelectedImageIndex(0); }} />)}</div></div>}
            <div><p className="vto-kicker">Select size</p><div className="vto-sizes">{availableSizes.map((size) => <button key={size} className={selectedSize === size ? "is-active" : ""} onClick={() => setSelectedSize(size)}>{size}</button>)}</div>{availableSizes.length > 0 && <button className="vto-size-guide" onClick={() => setSizeGuideOpen(true)}>Size guide →</button>}</div>
            <div className="vto-price-block"><p className="vto-kicker">Price</p><div className="vto-price"><strong>{activePriceLabel}</strong><em>{activeProduct.countInStock > 0 ? `${activeProduct.countInStock} in stock` : "Unavailable"}</em></div><p>Inclusive of applicable taxes{activeProduct.returnDays > 0 && <><br />{activeProduct.returnDays}-day return policy</>}</p></div>
            <button className="vto-product-details-link" onClick={() => openCatalogProduct(activeProduct)}>View full product details</button>
            <div className="vto-actions"><button disabled={addingToCart || activeProduct.countInStock === 0 || !selectedSize} onClick={() => addCurrentLook(true)}>{addingToCart ? "Adding…" : "Buy Now"}</button><button disabled={addingToCart || activeProduct.countInStock === 0 || !selectedSize} onClick={() => addCurrentLook(false)}>{addingToCart ? "Adding…" : "Add to Bag"}</button></div>
          </>}
        </aside>
      </section>

      <section className="vto-carousel-section" aria-label="Try-on collection">
        <button className="vto-carousel-edge vto-carousel-edge--left" disabled={carouselIndex === 0} aria-label="Scroll products left" onClick={() => moveCarousel(-1)}><ChevronLeft /></button>
        <div ref={carouselRef} className={`vto-carousel ${carouselDragRef.current.active ? "is-dragging" : ""}`} onScroll={updateCarouselSelectionFromScroll} onWheel={handleCarouselWheel} onPointerDown={startCarouselDrag} onPointerMove={moveCarouselDrag} onPointerUp={endCarouselDrag} onPointerCancel={endCarouselDrag}>{catalogLoading && Array.from({ length: 5 }).map((_, index) => <div className="vto-card vto-card-skeleton" key={index} />)}{!catalogLoading && carouselProducts.map((product, index) => { const active = index === carouselIndex; return <motion.button data-card-index={index} key={product.id} layout className={`vto-card ${active ? "is-active" : ""}`} onClick={() => { if (!carouselDragRef.current.moved) selectCarouselProduct(product, index); }} animate={{ y: active ? -18 : Math.min(Math.abs(index - carouselIndex) * 7, 22), rotate: active ? 0 : Math.max(-3, Math.min(3, (index - carouselIndex) * 1.5)), scale: active ? 1.04 : .94 }} transition={{ type: "spring", stiffness: 210, damping: 24 }}><span className="vto-card-image"><img src={product.image} alt={product.name} draggable="false" /><img className="vto-card-hover-image" src={product.hoverImage} alt="" draggable="false" /><AnimatePresence>{active && <motion.span initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="vto-trying"><i />Selected</motion.span>}</AnimatePresence></span><span className="vto-card-copy"><span><strong>{product.name}</strong><small>{product.priceLabel}</small></span><i role="link" tabIndex={0} aria-label={`View ${product.name}`} onClick={(event) => { event.stopPropagation(); openCatalogProduct(product); }} onKeyDown={(event) => { if (event.key === "Enter") openCatalogProduct(product); }}><Shirt /></i></span></motion.button>; })}{!catalogLoading && catalogError && !carouselProducts.length && <p className="vto-catalog-error">Products could not be loaded. Refresh the page to try again.</p>}</div>
        <button className="vto-carousel-edge vto-carousel-edge--right" disabled={carouselIndex >= carouselCount - 1} aria-label="Scroll products right" onClick={() => moveCarousel(1)}><ChevronRight /></button>
      </section>
      <section className="vto-ticker" aria-label="Virtual try-on features"><div className="vto-ticker-track"><strong>Photo Try-On</strong><i>✦</i><em>Real Catalogue</em><i>✦</i><strong>Choose Your Size</strong><i>✦</i><em>Shop Your Look</em><i>✦</i><strong>Photo Try-On</strong></div></section>

      <AnimatePresence>{sizeGuideOpen && <motion.div className="vto-modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSizeGuideOpen(false)}><motion.div className="vto-size-modal" initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} onClick={(event) => event.stopPropagation()}><button className="vto-modal-close" onClick={() => setSizeGuideOpen(false)}><X /></button><p className="vto-kicker">{activeProduct.sizeChart?.audience || "Product sizing"}</p><h2>{activeProduct.sizeChart?.title || "Available sizes"}</h2>{activeProduct.sizeChart?.imageUrl ? <img className="vto-size-chart-image" src={activeProduct.sizeChart.imageUrl} alt={`${activeProduct.name} size chart`} /> : <div className="vto-size-modal-options">{availableSizes.map((size) => <button key={size} className={selectedSize === size ? "is-active" : ""} onClick={() => { setSelectedSize(size); setSizeGuideOpen(false); }}>{size}</button>)}</div>}<small>Choose a listed size or check the product details for garment-specific measurements.</small></motion.div></motion.div>}</AnimatePresence>

    </main>
  );
}
