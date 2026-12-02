import { useLayoutEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { HiOutlinePhotograph } from "react-icons/hi";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import lilyImage from "../../../Reference/Lily/3a616212-155b-479f-bf61-99ead5df9542.png";
import festiveImage from "../../../Reference/Work of art/Festival.jpg";
import eveningWearImage from "../../../Reference/Work of art/Evening Ware.jpg";
import christmasHeroImage from "../../../Reference/Work of art/main hero christmas.png";
import bridalImage from "../../../Reference/Work of art/bridal.jpg";
import brandCollabImage from "../../../Reference/Work of art/brand colab1.png";
import shareVisionImage from "../../../Reference/Work of art/share your vision.png";
import "./StudioPage.css";

gsap.registerPlugin(ScrollTrigger);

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
  },
  {
    number: "03",
    title: "Made for You",
    body: "Your outfit is crafted with care, tailored to your individuality.",
  },
];

const StudioPage = () => {
  const heroRef = useRef(null);
  const galleryRef = useRef(null);
  const introRef = useRef(null);
  const processRef = useRef(null);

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
      });
      timeline.from(".studio-step-number", {
        autoAlpha: 0,
        scale: 1.8,
        rotation: -8,
        duration: 0.7,
        stagger: 0.12,
        ease: "back.out(1.8)",
      }, 0.28);
    }, processRef);

    return () => context.revert();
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
        color: "#0b0b0b",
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
          <h1 aria-label="Your Style Your Vision">
            <span className="studio-heading-static">Your</span>{" "}
            <span className="studio-heading-mask"><span className="studio-heading-word">Style</span></span>{" "}
            <span className="studio-heading-static">Your</span>{" "}
            <span className="studio-heading-mask"><span className="studio-heading-word">Vision</span></span>
          </h1>
          <div className="studio-script">perfect fit</div>
          <p>Collaborate with our fashion designers to create a<br className="studio-desktop-break" /> bespoke outfit that is uniquely yours.</p>
          <div className="studio-actions">
            <Link to="/contact-us" className="studio-button studio-button-primary">Book a Call</Link>
            <a href="#studio-work" className="studio-button studio-button-outline">Explore Work</a>
          </div>
        </div>
      </section>

    <section className="studio-media" aria-label="Studio showcase">
      <img src={christmasHeroImage} alt="Vintage Christmas fashion artwork" />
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
                {item.image ? <img src={item.image} alt={item.title} /> : <HiOutlinePhotograph />}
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
      <h2>How <em>It</em> Works</h2>
      <div className="studio-step-grid">
        {steps.map((step) => (
          <article className="studio-step" key={step.number}>
            {step.image && <img className="studio-step-image" src={step.image} alt="Share Your Vision" />}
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
      <Link to="/contact-us" className="studio-button studio-button-light">Book Your Design Consultation</Link>
      <div className="studio-signature">Its a Raphaa Creation</div>
    </section>
    </main>
  );
};

export default StudioPage;
