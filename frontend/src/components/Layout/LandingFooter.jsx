import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { FaWhatsapp } from "react-icons/fa";
import Logo from "../../assets/logo1.png";
import useAvailableGenders, { onlyAvailable } from "../../hooks/useAvailableGenders";
import { cachedGet } from "../../utils/httpCache";
import { getActiveSocialLinks, getSocialIcon } from "../../utils/socialLinks";

const HELP = [
  { to: "/return-policy", label: "Returns & Exchange" },
  { to: "/faq", label: "FAQs" },
  { to: "/contact-us", label: "Contact Us" },
  { to: "/about", label: "About Us" },
];
const POLICIES = [
  { to: "/privacy-policy", label: "Privacy Policy" },
  { to: "/terms", label: "Terms & Conditions" },
  { to: "/shipping-policy", label: "Shipping Policy" },
  { to: "/return-policy", label: "Refund Policy" },
  { to: "/cancellation-policy", label: "Cancellation Policy" },
];
const social = "flex h-9 w-9 items-center justify-center rounded-full text-[19px] text-[#0f172a] transition-colors hover:bg-white/60";

const Column = ({ title, links }) => (
  <nav aria-label={title} className="min-w-0">
    <h3 className="mb-2.5 text-[17px] font-extrabold text-[#0f172a]">{title}</h3>
    <ul className="space-y-1.5">
      {links.map(({ to, label }) => (
        <li key={label}><Link to={to} className="text-[14px] font-bold text-[#0f172a] underline-offset-2 hover:underline">{label}</Link></li>
      ))}
    </ul>
  </nav>
);

/* The site footer: sky blue gradient, deepest at the bottom. */
const LandingFooter = () => {
  const [contact, setContact] = useState(null);
  const availableGenders = useAvailableGenders();

  useEffect(() => {
    let alive = true;
    cachedGet("contact-settings", () => axios.get(`${import.meta.env.VITE_BACKEND_URL}/api/settings/contact`), 5 * 60_000)
      .then((data) => { if (alive) setContact(data); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  const shop = [
    ...onlyAvailable(["Men", "Women"], availableGenders).map((g) => ({ to: `/collections/all?gender=${g}`, label: g })),
    { to: "/collections/all?sortBy=newest", label: "New Arrivals" },
    { to: "/collections/all?sortBy=popularity", label: "Bestsellers" },
    { to: "/collections/all", label: "Collections" },
  ];

  return (
    <footer className="w-full" style={{ background: "linear-gradient(to top, #2aaeed 0%, #86d2f8 55%, #d3eefd 100%)", fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
      <div className="mx-auto max-w-7xl px-4 pb-5 pt-9 sm:px-6 lg:px-10">
        <div className="grid grid-cols-2 gap-x-5 gap-y-8 md:grid-cols-3 lg:grid-cols-[1.4fr_0.8fr_1fr_1fr_1.3fr] lg:gap-8">
          <div className="col-span-2 md:col-span-3 lg:col-span-1">
            <Link to="/" aria-label="Raphaaa home" className="inline-flex"><img src={Logo} alt="Raphaaa" className="h-14 w-auto lg:h-16" /></Link>
            <div className="-ml-2 mt-2.5 flex gap-1.5">
              {getActiveSocialLinks(contact).map((s) => {
                const Icon = getSocialIcon(s.platform);
                return <a key={s.id} href={s.url} target="_blank" rel="noopener noreferrer" aria-label={s.label} className={social}><Icon aria-hidden /></a>;
              })}
              {contact?.whatsappNumber && <a href={`https://wa.me/${contact.whatsappNumber}`} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp" className={social}><FaWhatsapp aria-hidden /></a>}
            </div>
          </div>

          <Column title="Shop" links={shop} />
          <Column title="Help & Support" links={HELP} />
          <Column title="Policies" links={POLICIES} />

          <div className="min-w-0">
            <h3 className="mb-2.5 text-[17px] font-extrabold text-[#0f172a]">Visit Our Stores</h3>
            <p className="flex items-start gap-2 text-[14px] font-bold leading-relaxed text-[#0f172a]">
              <svg aria-hidden width="17" height="17" viewBox="0 0 24 24" className="mt-0.5 shrink-0"><path fill="currentColor" fillRule="evenodd" d="M12 1.5c-4.4 0-8 3.5-8 7.9 0 5.7 8 13.1 8 13.1s8-7.4 8-13.1c0-4.4-3.6-7.9-8-7.9zm0 11a3 3 0 1 1 0-6 3 3 0 0 1 0 6z" /></svg>
              Citi Mart – Esplanade, Chowringhee, Hatibagan, Kolkata
            </p>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap justify-center gap-x-6 gap-y-1.5 border-t border-[#0f172a]/15 pt-4 text-center text-[12px] font-bold text-[#0f172a]">
          <span>© {new Date().getFullYear()} RAPHAAA. All rights reserved.</span>
          {contact?.grievanceOfficerEmail && <span>Grievance Officer: {contact.grievanceOfficerName} <a href={`mailto:${contact.grievanceOfficerEmail}`} className="underline">{contact.grievanceOfficerEmail}</a></span>}
        </div>
      </div>
    </footer>
  );
};

export default LandingFooter;
