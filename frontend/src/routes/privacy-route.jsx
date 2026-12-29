import PrivacyPolicy from "../components/Common/PrivacyPolicy";
import { apiJson } from "./seo-data.server";
import { pageMeta } from "./route-meta";
export const loader = async () => ({ page: await apiJson("/api/settings/policy", { optional: true }) });
export const meta = () => pageMeta({ title: "Privacy Policy | Raphaaa", description: "Read the Raphaaa privacy policy and learn how we collect, use and protect customer information.", path: "/privacy-policy" });
export default function PrivacyRoute({ loaderData }) { return <PrivacyPolicy initialData={loaderData.page} />; }
