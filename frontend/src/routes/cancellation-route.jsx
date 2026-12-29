import { LegalRoute, legalLoader, legalMeta } from "./legal-route-factory";
export const loader = legalLoader("cancellation-policy"); export const meta = legalMeta("cancellation-policy");
export default function Route(props) { return <LegalRoute type="cancellation-policy" {...props} />; }
