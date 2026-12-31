import { Route, Routes } from "react-router-dom";
import ExecutiveApp from "../pages/fulfillment/ExecutiveApp";

export const meta = () => [{ title: "Raphaaa Fulfillment" }, { name: "robots", content: "noindex,nofollow" }];

export default function Executive() {
  return <Routes><Route path="/executive/*" element={<ExecutiveApp />} /></Routes>;
}
