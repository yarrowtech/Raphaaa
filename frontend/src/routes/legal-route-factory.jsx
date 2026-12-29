import LegalPage from "../components/Common/LegalPage";
import { apiJson } from "./seo-data.server";
import { pageMeta } from "./route-meta";

const details = {
  terms: ["Terms & Conditions | Raphaaa", "Read the terms and conditions for shopping with Raphaaa.", "/terms"],
  "shipping-policy": ["Shipping Policy | Raphaaa", "Read Raphaaa shipping timelines, delivery coverage and order dispatch information.", "/shipping-policy"],
  "return-policy": ["Return & Refund Policy | Raphaaa", "Read the Raphaaa return, replacement and refund policy for online purchases.", "/return-policy"],
  "cancellation-policy": ["Cancellation Policy | Raphaaa", "Read how and when Raphaaa orders can be cancelled.", "/cancellation-policy"],
};

export const legalLoader = (type) => async () => ({ page: await apiJson(`/api/legal/${type}`, { optional: true }) });
export const legalMeta = (type) => () => {
  const [title, description, path] = details[type];
  return pageMeta({ title, description, path });
};
export const LegalRoute = ({ type, loaderData }) => <LegalPage type={type} initialData={loaderData.page} />;
