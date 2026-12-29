import About from "../components/Common/About";
import { apiJson } from "./seo-data.server";
import { pageMeta } from "./route-meta";
export const loader = async () => ({ content: await apiJson("/api/settings/about", { optional: true }) });
export const meta = () => pageMeta({ title: "About Raphaaa | Our Fashion Story", description: "Learn about Raphaaa by Citimart Group, our approach to premium everyday fashion, streetwear and exclusive clothing drops in India.", path: "/about" });
export default function AboutRoute({ loaderData }) { return <About initialData={loaderData.content} />; }
