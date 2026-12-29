import { LegalRoute, legalLoader, legalMeta } from "./legal-route-factory";
export const loader = legalLoader("terms"); export const meta = legalMeta("terms");
export default function Route(props) { return <LegalRoute type="terms" {...props} />; }
