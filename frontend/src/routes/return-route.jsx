import { LegalRoute, legalLoader, legalMeta } from "./legal-route-factory";
export const loader = legalLoader("return-policy"); export const meta = legalMeta("return-policy");
export default function Route(props) { return <LegalRoute type="return-policy" {...props} />; }
