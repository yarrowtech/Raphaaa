import bluedart from "../assets/couriers/bluedart.png";
import delhivery from "../assets/couriers/delhivery.png";
import dtdc from "../assets/couriers/dtdc.png";
import ekart from "../assets/couriers/ekart.png";
import indiapost from "../assets/couriers/indiapost.ico";
import shadowfax from "../assets/couriers/shadowfax.png";
import xpressbees from "../assets/couriers/xpressbees.ico";

// Shiprocket sends only the courier's name ("Delhivery Surface"), so the logos are ours.
const LOGOS = [
  [/delhivery/i, delhivery],
  [/ekart/i, ekart],
  [/blue\s*dart/i, bluedart],
  [/dtdc/i, dtdc],
  [/xpress\s*bees/i, xpressbees],
  [/shadowfax/i, shadowfax],
  [/india\s*post/i, indiapost],
];

/* Courier details of an order, from the last Shiprocket update. Anything not sent yet is "". */
export const courierOf = (order) => {
  const ship = order.shiprocket || {};
  const raw = ship.rawTracking || {};
  const track = raw.shipment_track?.[0] || {};
  const name = ship.courierName || track.courier_name || "";
  const awb = ship.awbCode || track.awb_code || "";
  const agent = track.courier_agent_details;
  const phone = (typeof agent === "string" ? agent : JSON.stringify(agent || "")).match(/(?<!\d)(?:\+?91[\s-]?|0)?([6-9]\d{9})(?!\d)/)?.[1] || "";
  const expected = new Date(track.edd || raw.etd || NaN);
  return {
    name,
    awb,
    phone,
    logo: LOGOS.find(([re]) => re.test(name))?.[1] || "",
    expected: Number.isNaN(expected.getTime()) ? null : expected,
    url: /^https:\/\//.test(raw.track_url || "") ? raw.track_url : awb ? `https://shiprocket.co/tracking/${encodeURIComponent(awb)}` : "",
  };
};
