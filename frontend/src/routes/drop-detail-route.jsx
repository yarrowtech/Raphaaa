import DropDetail from "../pages/DropDetail";
import { pageMeta } from "./route-meta";
export async function clientLoader({ params, serverLoader }) {
  try { return await serverLoader(); } catch {
    const response = await fetch(`${import.meta.env.VITE_BACKEND_URL}/api/collabs/footballer/${encodeURIComponent(params.slug)}`);
    if (!response.ok) throw new Response("Drop not found", { status: 404 });
    return { drop: await response.json() };
  }
}
export function meta({ data, params }) {
  const title = `${data?.drop?.collabTitle || data?.drop?.footballer || "Exclusive Drop"} | Raphaaa`;
  return pageMeta({ title, description: `Shop the ${data?.drop?.footballer || "latest"} exclusive collection drop from Raphaaa.`, path: `/exclusive-drop/${params.slug}`, image: data?.drop?.footballerImage || "/favicon-512x512.png" });
}
export default function DropDetailRoute({ loaderData }) { return <DropDetail initialData={loaderData.drop} />; }
