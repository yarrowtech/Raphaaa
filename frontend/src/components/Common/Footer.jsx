import { FaTruck, FaUndo, FaLock, FaHeadset } from "react-icons/fa";
import LandingFooter from "../Layout/LandingFooter";
import useShippingConfig from "../../hooks/useShippingConfig";

/* Footer of the inner pages: the trust strip, then the same footer as the home page. */
const Footer = () => {
  const shipConfig = useShippingConfig();
  const shippingNote = !shipConfig
    ? "Delivered to your door"
    : shipConfig.base <= 0 || shipConfig.freeAbove <= 0
    ? "On all orders"
    : `On orders above ₹${shipConfig.freeAbove.toLocaleString("en-IN")}`;

  return (
    <>
      {/* ── Trust Strip ── */}
      <div className="border-y border-sky-100 bg-white">
        <div className="max-w-7xl mx-auto px-4 py-5">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { icon: <FaTruck   className="text-sky-600 text-xl" />,   title: "Free Shipping",       sub: shippingNote },
              { icon: <FaUndo    className="text-blue-600 text-xl" />,  title: "Easy 7-Day Returns", sub: "Hassle-free returns" },
              { icon: <FaLock    className="text-sky-700 text-xl" />,   title: "Secure Payments",     sub: "100% safe & encrypted" },
              { icon: <FaHeadset className="text-blue-700 text-xl" />,  title: "24/7 Support",        sub: "We're always here" },
            ].map(({ icon, title, sub }) => (
              <div key={title} className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-sky-100 flex items-center justify-center shrink-0">
                  {icon}
                </div>
                <div>
                  <p className="text-sm font-bold text-gray-800 leading-tight">{title}</p>
                  <p className="text-[11px] text-gray-600 mt-0.5">{sub}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <LandingFooter />
    </>
  );
};

export default Footer;
