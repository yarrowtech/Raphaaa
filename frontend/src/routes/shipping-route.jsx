import { LegalRoute, legalLoader, legalMeta } from "./legal-route-factory";
export const loader = legalLoader("shipping-policy"); export const meta = legalMeta("shipping-policy");
export default function Route(props) { return <LegalRoute type="shipping-policy" {...props} />; }
