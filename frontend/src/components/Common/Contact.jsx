import React, { useState, useEffect, useRef } from "react";
import axios from "axios";
import { toast } from "sonner";
import { gsap } from "gsap";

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
  const [availableHeight, setAvailableHeight] = useState(null);
  const buttonRef = useRef(null);
  const checkRef = useRef(null);

  useEffect(() => {
    const updateHeight = () => {
      const header = document.querySelector("header");
      const headerHeight = header ? header.getBoundingClientRect().height : 0;
      setAvailableHeight(window.innerHeight - headerHeight);
    };
    updateHeight();
    window.addEventListener("resize", updateHeight);

    const { overflow: htmlOverflow } = document.documentElement.style;
    const { overflow: bodyOverflow } = document.body.style;
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";

    return () => {
      window.removeEventListener("resize", updateHeight);
      document.documentElement.style.overflow = htmlOverflow;
      document.body.style.overflow = bodyOverflow;
    };
  }, []);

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
        const res = await axios.get(
          `${import.meta.env.VITE_BACKEND_URL}/api/settings/contact`
        );
        setContactInfo(res.data);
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

  const fieldClass =
    "peer w-full border-0 border-b border-black/20 bg-transparent px-0 py-1.5 text-[26px] text-black placeholder-transparent focus:outline-none focus:border-[#ff0a0a] transition-colors";
  const labelClass =
    "pointer-events-none absolute left-0 top-1.5 text-black/45 text-[26px] transition-all duration-150 peer-focus:-top-3 peer-focus:text-sm peer-focus:text-[#ff0a0a] peer-not-placeholder-shown:-top-3 peer-not-placeholder-shown:text-sm peer-not-placeholder-shown:text-black/45";

  return (
    <div
      className="w-full overflow-hidden bg-white text-[#0b0b0b] flex flex-col"
      style={{
        fontFamily: "Arial, Helvetica, sans-serif",
        height: availableHeight != null ? `${availableHeight}px` : "100vh",
      }}
    >
      {/* Hero */}
      <section className="w-full px-6 md:px-16 pt-3 md:pt-5 pb-2 md:pb-3">
        <p className="uppercase tracking-[0.25em] text-base text-[#ff0a0a] font-semibold mb-1">
          Contact
        </p>
        <h1
          className="font-medium leading-[0.92] -tracking-[0.03em]"
          style={{ fontSize: "clamp(48px, 8vw, 150px)" }}
        >
          Let's start a{" "}
          <em
            style={{ fontFamily: "Georgia, 'Times New Roman', serif", fontStyle: "italic", fontWeight: 400 }}
          >
            conversation
          </em>
        </h1>
        <p className="mt-2 max-w-2xl text-xl md:text-2xl italic text-black/70 leading-snug font-family-Times New-Roman">
          Questions about an order, a custom design, or just want to say hello?
          Send us a message and our team will get back to you shortly.
        </p>
      </section>

      {/* Body */}
      <section className="w-full px-6 md:px-16 pb-3 md:pb-4 flex-1 min-h-0 flex items-center">
        <div className="w-full grid md:grid-cols-5 gap-x-14 gap-y-3 border-t border-black/10 pt-3 md:pt-4">
          {/* Left: info */}
          <div className="md:col-span-2 flex flex-col gap-3 overflow-hidden">
            <div>
              <h2 className="text-base uppercase tracking-[0.2em] text-black/45 mb-2">Reach Us</h2>
              <div className="flex flex-col gap-2">
                <div>
                  <p className="text-sm uppercase tracking-wide text-black/40 mb-0.5">Email</p>
                  <p className="text-2xl font-medium">
                    {contactInfo?.showGmail ? contactInfo.gmail : "Hidden"}
                  </p>
                </div>
                <div>
                  <p className="text-sm uppercase tracking-wide text-black/40 mb-0.5">Phone</p>
                  <p className="text-2xl font-medium">
                    {contactInfo?.showPhone ? contactInfo.phone : "Hidden"}
                  </p>
                </div>
                <div>
                  <p className="text-sm uppercase tracking-wide text-black/40 mb-0.5">Response Time</p>
                  <p className="text-2xl font-medium">Within 24–48 hours</p>
                </div>
              </div>
            </div>


          </div>

          {/* Right: form */}
          <form onSubmit={handleSubmit} className="md:col-span-3 flex flex-col gap-3">
            <div className="grid sm:grid-cols-2 gap-x-8 gap-y-3">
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

            <div className="flex items-center gap-6 mt-1">
              <button
                ref={buttonRef}
                type="submit"
                disabled={isSubmitting}
                className={`min-w-[220px] min-h-[58px] px-8 rounded-full font-medium text-xl transition-colors duration-200 flex items-center justify-center gap-2
                  ${isSubmitting
                    ? "bg-black/30 text-white cursor-not-allowed"
                    : showSuccess
                      ? "text-white"
                      : "bg-[#ff0a0a] text-white hover:-translate-y-0.5"}`}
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
