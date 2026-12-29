import Contact from "../components/Common/Contact";
import { apiJson } from "./seo-data.server";
import { pageMeta } from "./route-meta";
export const loader = async () => ({ contact: await apiJson("/api/settings/contact", { optional: true }) });
export const meta = () => pageMeta({ title: "Contact Raphaaa | Customer Support", description: "Contact Raphaaa for product, delivery, order and fashion enquiries. Our support team typically responds within 24–48 hours.", path: "/contact-us" });
export default function ContactRoute({ loaderData }) { return <Contact initialContactInfo={loaderData.contact} />; }
