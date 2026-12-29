import ExclusiveDrop from "../pages/ExclusiveDrop";
import { getCollabs } from "./seo-data.server";
import { pageMeta } from "./route-meta";
export const loader = async () => ({ collabs: await getCollabs() });
export const meta = () => pageMeta({ title: "Exclusive Fashion Drops | Raphaaa", description: "Discover limited-edition Raphaaa collaborations and exclusive fashion drops before they sell out.", path: "/exclusive-drop" });
export default function DropsRoute({ loaderData }) { return <ExclusiveDrop initialCollabs={loaderData.collabs} />; }
