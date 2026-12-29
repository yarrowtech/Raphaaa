import React, { useState, useEffect, useRef } from "react";
import axios from "axios";
import { toast } from "sonner";
import { gsap } from "gsap";
import { cachedGet } from "../../utils/httpCache";

const Contact = () => {
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    subject: "",
    message: "",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [contactInfo, setContactInfo] = useState(null);
  const buttonRef = useRef(null);
  const checkRef = useRef(null);
  const wavesRef = useRef(null);

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    gsap.to(buttonRef.current, {
      scale: 0.92,
      duration: 0.12,
      ease: "power2.out",
      yoyo: true,
      repeat: 1,
    });

    setIsSubmitting(true);
    try {
      await axios.post(
        `${import.meta.env.VITE_BACKEND_URL}/api/contact`,
        formData
      );
      toast.success("Message sent successfuly!!");
      setFormData({ name: "", email: "", subject: "", message: "" });
      setShowSuccess(true);
    } catch (error) {
      toast.error(
        error.response?.data?.error ||
        "Failed to send message. Please try again later."
      );
      gsap.to(buttonRef.current, {
        x: -10,
        duration: 0.08,
        ease: "power1.inOut",
        repeat: 5,
        yoyo: true,
        onComplete: () => gsap.set(buttonRef.current, { x: 0 }),
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  useEffect(() => {
    const fetchContactInfo = async () => {
      try {
        const data = await cachedGet("contact-settings", () => axios.get(`${import.meta.env.VITE_BACKEND_URL}/api/settings/contact`), 5 * 60_000);
        setContactInfo(data);
      } catch (err) {
        console.error("Failed to load contact settings", err);
      }
    };
    fetchContactInfo();
  }, []);

  useEffect(() => {
    if (!showSuccess) return;
    const check = checkRef.current;
    if (!check) return;

    const length = check.getTotalLength();
    gsap.set(check, { strokeDasharray: length, strokeDashoffset: length });
    gsap.timeline()
      .to(buttonRef.current, {
        scale: 1.06,
        backgroundColor: "#1b8a3c",
        duration: 0.25,
        ease: "back.out(2)",
      })
      .to(check, {
        strokeDashoffset: 0,
        duration: 0.45,
        ease: "power2.out",
      })
      .to(buttonRef.current, {
        scale: 1,
        duration: 0.2,
        ease: "power2.out",
      });

    const timeout = setTimeout(() => {
      setShowSuccess(false);
      gsap.set(buttonRef.current, { backgroundColor: "" });
    }, 2000);

    return () => clearTimeout(timeout);
  }, [showSuccess]);

  useEffect(() => {
    const waves = wavesRef.current;
    if (!waves || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return undefined;
    }

    const paths = Array.from(waves.querySelectorAll("path"));
    const context = gsap.context(() => {
      paths.forEach((path, index) => {
        const length = path.getTotalLength();

        gsap.fromTo(
          path,
          { strokeDasharray: length, strokeDashoffset: length },
          {
            strokeDashoffset: 0,
            duration: 1.8 + index * 0.2,
            delay: index * 0.12,
            ease: "power2.out",
            onComplete: () => {
              gsap.set(path, { strokeDasharray: "none", strokeDashoffset: 0 });
            },
          }
        );

        gsap.to(path, {
          attr: { d: path.dataset.animateTo },
          duration: 4.8 + index * 0.65,
          delay: 2.6 + index * 0.18,
          ease: "sine.inOut",
          repeat: -1,
          yoyo: true,
        });
      });
    }, waves);

    return () => context.revert();
  }, []);

  const fieldClass =
    "peer w-full border-0 border-b border-black/20 bg-transparent px-0 pb-3 pt-2 text-lg sm:text-xl text-black placeholder-transparent outline-none transition-colors focus:border-[#ff0a0a]";
  const labelClass =
    "pointer-events-none absolute left-0 top-2 text-lg text-black/45 transition-all duration-150 peer-focus:-top-3 peer-focus:text-xs peer-focus:uppercase peer-focus:tracking-[0.12em] peer-focus:text-[#ff0a0a] peer-not-placeholder-shown:-top-3 peer-not-placeholder-shown:text-xs peer-not-placeholder-shown:uppercase peer-not-placeholder-shown:tracking-[0.12em] peer-not-placeholder-shown:text-black/45";

  return (
    <div
      className="relative w-full overflow-hidden bg-[#ffffff] text-[#0b0b0b]"
      style={{ fontFamily: "Arial, Helvetica, sans-serif" }}
    >
      <svg
        ref={wavesRef}
        className="pointer-events-none absolute inset-0 z-0 h-full w-full"
        viewBox="0 0 1200 900"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M -80 1010 C 210 950, 175 650, 500 675 C 790 700, 1030 170, 1320 20"
          data-animate-to="M -80 1010 C 260 875, 145 710, 520 635 C 835 572, 1060 230, 1320 20"
          fill="none"
          stroke="#7DD3FC"
          strokeWidth="3"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
          opacity="0.12"
        />
        <path
          d="M -80 1045 C 225 980, 190 685, 515 710 C 805 735, 900 280, 1280 -70"
          data-animate-to="M -80 1045 C 275 910, 160 745, 535 670 C 850 607, 935 350, 1280 -70"
          fill="none"
          stroke="#FF0000"
          strokeWidth="4"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
          opacity="0.22"
        />
        <path
          d="M -80 1080 C 240 1015, 205 720, 530 745 C 820 770, 915 315, 1280 -35"
          data-animate-to="M -80 1080 C 290 945, 175 780, 550 705 C 865 642, 950 385, 1280 -35"
          fill="none"
          stroke="#7DD3FC"
          strokeWidth="3"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
          opacity="0.12"
        />
      </svg>

      <section className="relative z-10 mx-auto flex min-h-[calc(100dvh-96px)] w-full max-w-[1600px] items-center px-5 py-10 sm:px-8 sm:py-14 lg:px-12 xl:px-20">
        <div className="grid w-full gap-12 lg:grid-cols-2 lg:gap-0">
          {/* Left: hero + info */}
          <div className="flex flex-col justify-center lg:pr-12 xl:pr-20">
            <div>
              <p className="mb-4 text-sm font-semibold uppercase tracking-[0.28em] text-[#ff0a0a] sm:text-base">
                Contact
              </p>
              <h1
                className="max-w-[720px] text-[clamp(3rem,6vw,6.5rem)] font-medium leading-[0.92] tracking-[-0.055em]"
              >
                Let's start a
                <em className="block font-normal text-[#7DD3FC]" style={{ fontFamily: "Instrument Serif, 'Times New Roman', serif" }}>
                  conversation
                </em>
              </h1>
              <p className="mt-7 max-w-xl text-base leading-relaxed text-black/60 sm:text-lg">
                Questions about an order, a custom design, or just want to say hello?
                Send us a message and our team will get back to you shortly.
              </p>
            </div>

            <div className="mt-9 border-t border-black/10 pt-7 sm:mt-12">
              <h2 className="mb-5 text-xs font-semibold uppercase tracking-[0.22em] text-black/40">Reach Us</h2>
              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                <div>
                  <p className="mb-1 text-xs uppercase tracking-[0.14em] text-black/40">Email</p>
                  <p className="break-words text-base font-medium sm:text-lg">
                    {contactInfo?.showGmail ? contactInfo.gmail : "Hidden"}
                  </p>
                </div>

                <div>
                  <p className="mb-1 text-xs uppercase tracking-[0.14em] text-black/40">Response Time</p>
                  <p className="text-base font-medium sm:text-lg">Within 24–48 hours</p>
                </div>
              </div>
            </div>
          </div>

          {/* Right: form */}
          <form
            onSubmit={handleSubmit}
            className="flex flex-col justify-center gap-9 border-t border-black/10 pt-10 lg:border-l lg:border-t-0 lg:pl-12 lg:pt-0 xl:pl-20"
          >
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.22em] text-[#ff0a0a]">Message us</p>
              <h2 className="text-3xl font-medium tracking-[-0.03em] sm:text-4xl">Send us a message</h2>
            </div>

            <div className="grid gap-x-8 gap-y-9 sm:grid-cols-2">
              <div className="relative">
                <input
                  type="text"
                  name="name"
                  value={formData.name}
                  onChange={handleChange}
                  placeholder=" "
                  className={fieldClass}
                  required
                />
                <label className={labelClass}>Your Name</label>
              </div>
              <div className="relative">
                <input
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  placeholder=" "
                  className={fieldClass}
                  required
                />
                <label className={labelClass}>Your Email</label>
              </div>
            </div>

            <div className="relative">
              <input
                type="text"
                name="subject"
                value={formData.subject}
                onChange={handleChange}
                placeholder=" "
                className={fieldClass}
                required
              />
              <label className={labelClass}>Subject</label>
            </div>

            <div className="relative">
              <textarea
                placeholder=" "
                name="message"
                value={formData.message}
                onChange={handleChange}
                rows="2"
                className={`${fieldClass} resize-none`}
                required
              ></textarea>
              <label className={labelClass}>Your Message</label>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-6">
              <button
                ref={buttonRef}
                type="submit"
                disabled={isSubmitting}
                className={`flex min-h-[58px] w-full items-center justify-center gap-2 rounded-full px-8 text-lg font-medium transition-all duration-200 sm:w-auto sm:min-w-[220px]
                  ${isSubmitting
                    ? "bg-black/50 text-white cursor-not-allowed"
                    : showSuccess
                      ? "text-white"
                      : "bg-[#7DD3FC] text-white hover:-translate-y-0.5"}`}
              >
                {showSuccess ? (
                  <>
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                      <path
                        ref={checkRef}
                        d="M4 12.5L9.5 18L20 6"
                        stroke="white"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                    Sent!
                  </>
                ) : isSubmitting ? (
                  "Sending..."
                ) : (
                  "Send Message"
                )}
              </button>
              <p className="text-sm text-black/45">
                We typically respond within 24–48 hours
              </p>
            </div>
          </form>
        </div>
      </section>
    </div>
  );
};

export default Contact;
