import { useEffect, useLayoutEffect, useRef, Fragment } from "react";
import { Link } from "react-router-dom";
import { useCurveTransition } from "../components/Common/CurveTransition";
import { HiOutlinePhotograph } from "react-icons/hi";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import lilyImage from "../../../Reference/Lily/3a616212-155b-479f-bf61-99ead5df9542.png";
import festiveImage from "../../../Reference/Work of art/Festival.jpg";
import eveningWearImage from "../../../Reference/Work of art/Evening Ware.jpg";
import christmasHeroImage from "../../../Reference/Work of art/hope faith .jpg";
import bridalImage from "../../../Reference/Work of art/bridal.jpg";
import brandCollabImage from "../../../Reference/Work of art/brand colab1.png";
import shareVisionImage from "../../../Reference/Work of art/share your vision.png";
import designTogetherImage from "../../../Reference/Work of art/design together.png";
import madeForYouImage from "../../../Reference/Work of art/made for you.png";
import howItWorksFlower from "../../../Reference/Work of art/image-from-rawpixel-id-28874586-jpeg.png";
import "./StudioPage.css";

gsap.registerPlugin(ScrollTrigger);

// Loaded here instead of sitewide in index.html — this is the only page that uses it.
const loadHomemadeAppleFont = () => {
  if (document.getElementById("font-homemade-apple")) return;
  const link = document.createElement("link");
  link.id = "font-homemade-apple";
  link.rel = "stylesheet";
  link.href = "https://fonts.googleapis.com/css2?family=Homemade+Apple&display=swap";
  document.head.appendChild(link);
};

const Letters = ({ text }) =>
  text.split("").map((char, index) => (
    <span className="studio-letter" key={index}>
      {char === " " ? " " : char}
    </span>
  ));

const work = [
  { title: "Bridal Couture", tag: "Occasion", image: bridalImage },
  { title: "Festive Edit", tag: "Festive", image: festiveImage },
  { title: "Evening Wear", tag: "Occasion", image: eveningWearImage },
  { title: "Brand Collab 01", tag: "", image: brandCollabImage },
];

const steps = [
  {
    number: "01",
    title: "Share Your Vision",
    body: "Tell us about your style, inspiration and requirements.",
    image: shareVisionImage,
  },
  {
    number: "02",
    title: "Design Together",
    body: "Collaborate with our designer to refine your perfect look.",
    image: designTogetherImage,
  },
  {
    number: "03",
    title: "Made for You",
    body: "Your outfit is crafted with care, tailored to your individuality.",
    image: madeForYouImage,
  },
];

const StudioPage = () => {
  const heroRef = useRef(null);
  const headingRef = useRef(null);
  const navigateWithCurve = useCurveTransition();
  const galleryRef = useRef(null);
  const introRef = useRef(null);
  const processRef = useRef(null);

  useEffect(() => {
    loadHomemadeAppleFont();
  }, []);

  useLayoutEffect(() => {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion) return undefined;

    const context = gsap.context(() => {
      gsap.fromTo(
        ".studio-hero-flower",
        { autoAlpha: 0, scale: 1.08, xPercent: -50, y: 35 },
        { autoAlpha: 0.38, scale: 1, xPercent: -50, y: 0, duration: 1.8, ease: "power3.out" }
      );
      const wordTimeline = gsap.timeline({
        delay: 0.15,
        scrollTrigger: {
          trigger: heroRef.current,
          start: "top 80%",
          end: "bottom 20%",
          toggleActions: "restart reverse restart reverse",
        },
      });
      wordTimeline.from(".studio-heading-word", {
        autoAlpha: 0,
        yPercent: 115,
        skewY: 7,
        filter: "blur(14px)",
        duration: 1.15,
        stagger: 0.22,
        ease: "power4.out",
      });
      wordTimeline.from(".studio-heading-static", {
        autoAlpha: 0,
        y: 18,
        duration: 0.7,
        stagger: 0.12,
        ease: "power3.out",
      }, 0.18);
      gsap.from(".studio-hero-content > *:not(h1)", {
        autoAlpha: 0,
        y: 28,
        duration: 1,
        stagger: 0.12,
        ease: "power3.out",
      });
      gsap.to(".studio-hero-flower", {
        y: -18,
        duration: 6,
        repeat: -1,
        yoyo: true,
        ease: "sine.inOut",
        delay: 1.8,
      });
    }, heroRef);

    const hero = heroRef.current;
    const flower = hero?.querySelector(".studio-hero-flower");
    const moveX = gsap.quickTo(flower, "x", { duration: 1.1, ease: "power3.out" });
    const rotate = gsap.quickTo(flower, "rotation", { duration: 1.1, ease: "power3.out" });
    const handlePointerMove = (event) => {
      const bounds = hero.getBoundingClientRect();
      const horizontal = (event.clientX - bounds.left) / bounds.width - 0.5;
      moveX(horizontal * 55);
      rotate(horizontal * 1.8);
    };
    const handlePointerLeave = () => {
      moveX(0);
      rotate(0);
    };
    hero?.addEventListener("pointermove", handlePointerMove);
    hero?.addEventListener("pointerleave", handlePointerLeave);

    return () => {
      hero?.removeEventListener("pointermove", handlePointerMove);
      hero?.removeEventListener("pointerleave", handlePointerLeave);
      context.revert();
    };
  }, []);

  useLayoutEffect(() => {
    const heading = headingRef.current;
    if (!heading || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;

    const letters = [...heading.querySelectorAll(".studio-letter")];
    const setters = letters.map((letter) => ({
      y: gsap.quickTo(letter, "y", { duration: 0.5, ease: "power3.out" }),
      rotate: gsap.quickTo(letter, "rotation", { duration: 0.5, ease: "power3.out" }),
    }));

    const AMPLITUDE = 26;
    const SPREAD = 90;

    const handlePointerMove = (event) => {
      letters.forEach((letter, index) => {
        const bounds = letter.getBoundingClientRect();
        const center = bounds.left + bounds.width / 2;
        const distance = event.clientX - center;
        const falloff = Math.exp(-((distance / SPREAD) ** 2));
        setters[index].y(-AMPLITUDE * falloff);
        setters[index].rotate((distance / SPREAD) * 6 * falloff);
      });
    };

    const handlePointerLeave = () => {
      setters.forEach(({ y, rotate }) => {
        y(0);
        rotate(0);
      });
    };

    heading.addEventListener("pointermove", handlePointerMove);
    heading.addEventListener("pointerleave", handlePointerLeave);

    return () => {
      heading.removeEventListener("pointermove", handlePointerMove);
      heading.removeEventListener("pointerleave", handlePointerLeave);
    };
  }, []);

  useLayoutEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;

    const context = gsap.context(() => {
      const timeline = gsap.timeline({
        scrollTrigger: {
          trigger: processRef.current,
          start: "top 75%",
          end: "bottom 18%",
          toggleActions: "restart reverse restart reverse",
        },
      });
      timeline.from(".studio-process-title-text", {
        autoAlpha: 0,
        y: 70,
        letterSpacing: ".08em",
        filter: "blur(12px)",
        duration: 1.05,
        ease: "power4.out",
      });
      timeline.from(".studio-step", {
        autoAlpha: 0,
        y: 110,
        rotationY: -14,
        rotationX: 8,
        scale: 0.9,
        filter: "blur(10px)",
        transformOrigin: "center bottom",
        duration: 1.15,
        stagger: 0.18,
        ease: "power4.out",
      }, 0.42);
      timeline.from(".studio-step-number", {
        autoAlpha: 0,
        scale: 1.8,
        rotation: -8,
        duration: 0.7,
        stagger: 0.12,
        ease: "back.out(1.8)",
      }, 0.72);
    }, processRef);

    const cards = [...processRef.current.querySelectorAll(".studio-step")];
    const interactions = cards.map((card) => {
      const image = card.querySelector(".studio-step-image");
      if (!image) return null;
      const moveX = gsap.quickTo(image, "x", { duration: 0.8, ease: "power3.out" });
      const moveY = gsap.quickTo(image, "y", { duration: 0.8, ease: "power3.out" });
      const rotate = gsap.quickTo(image, "rotation", { duration: 0.9, ease: "power3.out" });
      const handleMove = (event) => {
        const bounds = card.getBoundingClientRect();
        const x = (event.clientX - bounds.left) / bounds.width - 0.5;
        const y = (event.clientY - bounds.top) / bounds.height - 0.5;
        moveX(x * 24);
        moveY(y * 18);
        rotate(x * 1.2);
      };
      const handleLeave = () => {
        moveX(0);
        moveY(0);
        rotate(0);
      };
      card.addEventListener("pointermove", handleMove);
      card.addEventListener("pointerleave", handleLeave);
      return () => {
        card.removeEventListener("pointermove", handleMove);
        card.removeEventListener("pointerleave", handleLeave);
      };
    });

    return () => {
      interactions.forEach((cleanup) => cleanup?.());
      context.revert();
    };
  }, []);

  useLayoutEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;

    const wardrobe = introRef.current?.querySelector(".studio-wardrobe");
    const animation = gsap.fromTo(
      wardrobe,
      {
        autoAlpha: 0,
        y: 85,
        rotationX: -90,
        scale: 0.72,
        filter: "blur(16px)",
        color: "#ff0a0a",
      },
      {
        autoAlpha: 1,
        y: 0,
        rotationX: 0,
        scale: 1,
        filter: "blur(0px)",
        color: "#ff0a0a",
        duration: 1.35,
        ease: "back.out(1.7)",
        scrollTrigger: {
          trigger: introRef.current,
          start: "top 72%",
          toggleActions: "restart reverse restart reverse",
        },
      }
    );

    return () => animation.kill();
  }, []);

  useLayoutEffect(() => {
    const gallery = galleryRef.current;
    if (!gallery || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;

    const track = gallery.querySelector(".studio-gallery-track");
    const rotation = gsap.fromTo(
      track,
      { xPercent: 0 },
      { xPercent: -50, duration: 38, repeat: -1, ease: "none" }
    );
    const pause = () => rotation.pause();
    const resume = () => rotation.resume();
    gallery.addEventListener("pointerenter", pause);
    gallery.addEventListener("pointerleave", resume);

    return () => {
      gallery.removeEventListener("pointerenter", pause);
      gallery.removeEventListener("pointerleave", resume);
      rotation.kill();
    };
  }, []);

  return (
    <main className="studio-page">
      <section className="studio-hero" ref={heroRef}>
        <img className="studio-hero-flower" src={lilyImage} alt="" aria-hidden="true" />
        <div className="studio-hero-content">
          <h1 aria-label="Your Style Your Vision" ref={headingRef}>
            <span className="studio-heading-static"><Letters text="Your" /></span>{" "}
            <span className="studio-heading-mask"><span className="studio-heading-word"><Letters text="Style" /></span></span>{" "}
            <span className="studio-heading-static"><Letters text="Your" /></span>{" "}
            <span className="studio-heading-mask"><span className="studio-heading-word"><Letters text="Vision" /></span></span>
          </h1>
          <div className="studio-script">perfect fit</div>
          <p>Collaborate with our fashion designers to create a<br className="studio-desktop-break" /> bespoke outfit that is uniquely yours.</p>
          <div className="studio-actions">
            <Link
              to="/contact-us"
              className="studio-button studio-button-primary"
              onClick={(event) => {
                event.preventDefault();
                navigateWithCurve("/contact-us");
              }}
            >
              Book a Call
            </Link>
            <a href="#studio-work" className="studio-button studio-button-outline">Explore Work</a>
          </div>
        </div>
      </section>

    <section className="studio-media" aria-label="Studio showcase">
      <img src={christmasHeroImage} alt="Hope, Faith and Charity vintage artwork" loading="lazy" decoding="async" />
    </section>

    <section className="studio-work" id="studio-work">
      <div className="studio-intro" ref={introRef}>
        <h2>From Your Imagination<br />to Your <em className="studio-wardrobe">Wardrobe</em></h2>
        <p>Whether it's a special occasion,<br /> everyday elegance or something<br /> entirely unique, we bring your ideas<br /> to life through personalised design.</p>
      </div>

      <div className="studio-gallery" ref={galleryRef}>
        <div className="studio-gallery-track">
          {[...work, ...work].map((item, index) => (
            <article
              className="studio-project"
              key={`${item.title}-${index}`}
              aria-hidden={index >= work.length ? "true" : undefined}
            >
              <div className="studio-project-image">
                {item.image ? <img src={item.image} alt={item.title} loading="lazy" decoding="async" /> : <HiOutlinePhotograph />}
              </div>
              <div className="studio-project-meta">
                <h3>{item.title}</h3>
                {item.tag && <span>{item.tag}</span>}
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>

    <section className="studio-process" ref={processRef}>
      <h2>
        <span className="studio-process-title-text">How <em>It</em> Works</span>
        <img className="studio-process-flower" src={howItWorksFlower} alt="" aria-hidden="true" />
      </h2>
      <div className="studio-step-grid">
        {steps.map((step) => (
          <article className="studio-step" key={step.number}>
            {step.image && <img className="studio-step-image" src={step.image} alt={step.title} loading="lazy" decoding="async" />}
            <span className="studio-step-number">{step.number}</span>
            <div>
              <h3>{step.title}</h3>
              <p>{step.body}</p>
            </div>
          </article>
        ))}
      </div>
    </section>

    <section className="studio-cta">
      <h2>Let's Create Something</h2>
      <div className="studio-script studio-cta-script">Beautiful.</div>
      <p>Every great design begins with a conversation.</p>
      <Link
        to="/contact-us"
        className="studio-button studio-button-light"
        onClick={(event) => {
          event.preventDefault();
          navigateWithCurve("/contact-us");
        }}
      >
        Book Your Design Consultation
      </Link>
      <div className="studio-signature">Its a Raphaa Creation</div>
    </section>
    </main>
  );
};

export default StudioPage;
