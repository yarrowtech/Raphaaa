const axios = require("axios");
const Order = require("../models/Order");

const SHIPROCKET_BASE_URL = "https://apiv2.shiprocket.in/v1/external";
let tokenCache = { token: null, expiresAt: 0 };
const OPEN_SHIPMENT_STATUSES = [
  "Transfer",
  "Shipped",
  "Pickup Scheduled",
  "Picked Up",
  "In Transit",
  "Out For Delivery",
];
const ORDER_STATUS_ENUM = new Set([
  "Processing",
  "Packed",
  "Pickup Scheduled",
  "Picked Up",
  "Shipped",
  "In Transit",
  "Out For Delivery",
  "Delivered",
  "RTO Initiated",
  "RTO Delivered",
  "Cancelled",
]);

const getShiprocketToken = async () => {
  const now = Date.now();
  if (tokenCache.token && tokenCache.expiresAt > now + 60 * 1000) {
    return tokenCache.token;
  }

  const email = process.env.SHIPROCKET_EMAIL;
  const password = process.env.SHIPROCKET_PASSWORD;
  if (!email || !password) {
    throw new Error("Shiprocket credentials missing (SHIPROCKET_EMAIL/SHIPROCKET_PASSWORD)");
  }

  const { data } = await axios.post(`${SHIPROCKET_BASE_URL}/auth/login`, {
    email,
    password,
  });

  tokenCache = {
    token: data.token,
    expiresAt: now + 8 * 24 * 60 * 60 * 1000,
  };
  return data.token;
};

const shiprocketClient = async () => {
  const token = await getShiprocketToken();
  return axios.create({
    baseURL: SHIPROCKET_BASE_URL,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    timeout: 20000,
  });
};

const parseCustomerName = (fullName) => {
  const value = String(fullName || "").trim();
  if (!value) return { first: "Customer", last: "" };
  const parts = value.split(/\s+/);
  return { first: parts[0], last: parts.slice(1).join(" ") || "" };
};

const cleanAddressPart = (value) => {
  const v = String(value || "").trim();
  if (!v) return "";
  const low = v.toLowerCase();
  // Avoid sending placeholder/debug text to shipping providers.
  if (["junk", "na", "n/a", "none", "null", "undefined", "-"].includes(low)) return "";
  return v;
};

const buildShiprocketOrderPayload = (order) => {
  const shipAddress = order.shippingAddress || {};
  const pickupLocation = process.env.SHIPROCKET_PICKUP_LOCATION || "Home";
  const fallbackState = process.env.SHIPROCKET_DEFAULT_STATE || "West Bengal";
  const fallbackCountry = shipAddress.country || "India";
  const phone = String(shipAddress.phone || "").replace(/[^\d]/g, "").slice(-10);
  const email = order?.user?.email || "customer@example.com";

  // Prefer explicit firstName/lastName; fall back to parsing the customer name from order user
  const { first: fallbackFirst, last: fallbackLast } = parseCustomerName(order?.user?.name || "");
  const billingFirst = String(shipAddress.firstName || "").trim() || fallbackFirst;
  const billingLast  = String(shipAddress.lastName  || "").trim() || fallbackLast;

  // Full delivery address (include landmark if present)
  const fullAddress = [cleanAddressPart(shipAddress.address), cleanAddressPart(shipAddress.landmark)]
    .filter(Boolean).join(", ") || "Address not provided";

  // A replacement order is free, but the courier needs the worth of the parcel.
  const worth = Number(order.replacement?.value || 0);
  const units = (order.orderItems || []).reduce((n, it) => n + (Number(it.quantity) || 1), 0) || 1;

  return {
    order_id: order.orderId || String(order._id),
    order_date: new Date(order.createdAt || Date.now()).toISOString().slice(0, 19).replace("T", " "),
    pickup_location: pickupLocation,
    channel_id: "",
    comment: "Created from Raphaaa OMS",
    billing_customer_name: billingFirst,
    billing_last_name: billingLast,
    billing_address: fullAddress,
    billing_city: shipAddress.city || "Unknown",
    billing_pincode: String(shipAddress.postalCode || "000000"),
    billing_state: shipAddress.state || fallbackState,
    billing_country: fallbackCountry,
    billing_email: email,
    billing_phone: phone || "9999999999",
    shipping_is_billing: true,
    order_items: (order.orderItems || []).map((item) => ({
      name: item.name || "Item",
      sku: item.sku || `SKU-${String(item.productId || "NA")}`,
      units: Number(item.quantity) || 1,
      selling_price: Number(item.price) || Math.round(worth / units),
      discount: "",
      tax: "",
      hsn: "",
    })),
    payment_method:
      order.paymentMethod === "cash_on_delivery" ? "COD" : "Prepaid",
    shipping_charges: 0,
    giftwrap_charges: 0,
    transaction_charges: 0,
    total_discount: 0,
    // COD: what the courier collects. Prepaid: what the goods cost, wallet part included.
    sub_total: (order.paymentMethod === "cash_on_delivery" ? Number(order.totalPrice) : Number(order.totalPrice || 0) + Number(order.walletApplied || 0)) || worth,
    length: Number(process.env.SHIPROCKET_PACKAGE_LENGTH || 10),
    breadth: Number(process.env.SHIPROCKET_PACKAGE_BREADTH || 10),
    height: Number(process.env.SHIPROCKET_PACKAGE_HEIGHT || 10),
    weight: Number(process.env.SHIPROCKET_PACKAGE_WEIGHT || 0.5),
  };
};

const createShiprocketOrder = async (order) => {
  if (!order) throw new Error("Order not provided");
  if (order?.shiprocket?.awbCode || order?.shiprocket?.shipmentId) return order.shiprocket;

  const client = await shiprocketClient();
  const payload = buildShiprocketOrderPayload(order);
  const { data } = await client.post("/orders/create/adhoc", payload);

  if (data?.status_code >= 400 || data?.status === false) {
    throw new Error(data?.message || "Shiprocket order creation failed");
  }

  const shipment = data?.shipment_id ? data : data?.data || {};
  return {
    shipmentId: shipment?.shipment_id || null,
    shiprocketOrderId: shipment?.order_id || null,
    awbCode: shipment?.awb_code || null,
    courierName: shipment?.courier_name || null,
  };
};

/* The warehouse, as saved in Shiprocket: a return is delivered there. */
const getWarehouseAddress = async (client) => {
  const { data } = await client.get("/settings/company/pickup");
  const list = data?.data?.shipping_address || [];
  const wanted = String(process.env.SHIPROCKET_PICKUP_LOCATION || "Home").toLowerCase();
  const found = list.find((a) => String(a.pickup_location || "").toLowerCase() === wanted) || list[0];
  if (!found) throw new Error("No warehouse address is saved in Shiprocket");
  return found;
};

const buildShiprocketReturnPayload = ({ order, returnRequest, warehouse }) => {
  const from = order.shippingAddress || {};
  const { first, last } = parseCustomerName(order?.user?.name || "");
  const items = (returnRequest.items || []).map((item) => ({
    name: item.name || "Item",
    sku: item.sku || `SKU-${String(item.productId || "NA")}`,
    units: Number(item.quantity) || 1,
    selling_price: Number(item.price || 0),
  }));
  // The order doesn't keep the state, but the customer's saved address does.
  const saved = (order?.user?.addresses || []).find((a) => String(a.postalCode) === String(from.postalCode));

  return {
    order_id: `${order.orderId || String(order._id)}-RET-${String(returnRequest._id).slice(-6)}`,
    order_date: new Date().toISOString().slice(0, 10),
    pickup_customer_name: String(from.firstName || "").trim() || first,
    pickup_last_name: String(from.lastName || "").trim() || last,
    pickup_address: [cleanAddressPart(from.address), cleanAddressPart(from.landmark)].filter(Boolean).join(", "),
    pickup_city: from.city,
    pickup_state: from.state || saved?.state || process.env.SHIPROCKET_DEFAULT_STATE || "West Bengal",
    pickup_country: from.country || "India",
    pickup_pincode: String(from.postalCode || ""),
    pickup_email: order?.user?.email || "customer@example.com",
    pickup_phone: String(from.phone || "").replace(/[^\d]/g, "").slice(-10),
    shipping_customer_name: warehouse.name || "Raphaaa",
    shipping_address: warehouse.address,
    shipping_address_2: warehouse.address_2 || "",
    shipping_city: warehouse.city,
    shipping_state: warehouse.state,
    shipping_country: warehouse.country || "India",
    shipping_pincode: String(warehouse.pin_code || ""),
    shipping_email: warehouse.email || "",
    shipping_phone: String(warehouse.phone || "").replace(/[^\d]/g, "").slice(-10),
    order_items: items,
    payment_method: "Prepaid",
    total_discount: 0,
    sub_total: items.reduce((sum, it) => sum + it.selling_price * it.units, 0),
    length: Number(process.env.SHIPROCKET_PACKAGE_LENGTH || 10),
    breadth: Number(process.env.SHIPROCKET_PACKAGE_BREADTH || 10),
    height: Number(process.env.SHIPROCKET_PACKAGE_HEIGHT || 10),
    weight: Number(process.env.SHIPROCKET_PACKAGE_WEIGHT || 0.5),
  };
};

/* Shiprocket explains a refusal in the response body, not in the status text. */
const shiprocketReason = (err) => {
  const data = err?.response?.data;
  const fields = data?.errors ? Object.values(data.errors).flat().join(" ") : "";
  return new Error(fields || data?.message || err.message);
};

const createShiprocketReturnOrder = async ({ order, returnRequest }) => {
  if (!order || !returnRequest) throw new Error("Order and returnRequest are required");
  try {
    const client = await shiprocketClient();
    const warehouse = await getWarehouseAddress(client);
    const { data } = await client.post("/orders/create/return", buildShiprocketReturnPayload({ order, returnRequest, warehouse }));
    const parsed = data?.data || data;
    if (data?.status_code >= 400 || data?.status === false || !parsed?.shipment_id) {
      throw new Error(data?.message || "Shiprocket return order creation failed");
    }
    return { returnOrderId: parsed.order_id || null, shipmentId: parsed.shipment_id, rawResponse: data };
  } catch (err) {
    throw shiprocketReason(err);
  }
};

/* Books a courier for a return shipment and asks it to come. */
const assignReturnCourier = async (shipmentId) => {
  try {
    const client = await shiprocketClient();
    const { data } = await client.post("/courier/assign/awb", { shipment_id: shipmentId, is_return: 1 });
    const booked = data?.response?.data || {};
    if (!booked.awb_code) throw new Error(booked.awb_assign_error || data?.message || "No courier is available for this pickup");
    // Most couriers schedule a return pickup by themselves; asking again is then refused.
    await client.post("/courier/generate/pickup", { shipment_id: [shipmentId] }).catch(() => {});
    return { awbCode: String(booked.awb_code), courierName: booked.courier_name || "" };
  } catch (err) {
    throw shiprocketReason(err);
  }
};

const getTrackingByAwb = async (awbCode) => {
  if (!awbCode) throw new Error("AWB code required");
  const client = await shiprocketClient();
  const { data } = await client.get(`/courier/track/awb/${awbCode}`);
  return data;
};

// The courier and AWB are usually assigned in Shiprocket after our order is
// created there, so they have to be looked up by shipment first.
const getTrackingByShipment = async (shipmentId) => {
  const client = await shiprocketClient();
  const { data } = await client.get(`/courier/track/shipment/${shipmentId}`);
  return data?.[shipmentId] || data;
};

const toTitleCase = (value) =>
  String(value || "")
    .toLowerCase()
    .replace(/\b\w/g, (m) => m.toUpperCase())
    .trim();

const mapTrackingToLocalStatus = (trackingStatus) => {
  const raw = String(trackingStatus || "").trim();
  if (!raw) return null;
  const s = raw.toLowerCase();

  if (s.includes("rto delivered")) return "RTO Delivered";
  if (s.includes("rto")) return "RTO Initiated";
  if (s.includes("out for delivery")) return "Out For Delivery";
  if (s.includes("in transit")) return "In Transit";
  if (s.includes("pickup") && s.includes("schedule")) return "Pickup Scheduled";
  if (s.includes("pickup")) return "Picked Up";
  if (s.includes("deliver")) return "Delivered";
  if (s.includes("cancel")) return "Cancelled";
  if (s.includes("ship")) return "Shipped";
  if (s.includes("pack")) return "Packed";
  const normalized = toTitleCase(raw);
  return ORDER_STATUS_ENUM.has(normalized) ? normalized : null;
};

const syncOrderTrackingStatus = async (orderDoc) => {
  const { awbCode, shipmentId } = orderDoc?.shiprocket || {};
  if (!awbCode && !shipmentId) return orderDoc;
  if (["Delivered", "Cancelled", "RTO Delivered"].includes(orderDoc.status)) return orderDoc;

  const tracking = await (awbCode ? getTrackingByAwb(awbCode) : getTrackingByShipment(shipmentId));
  const trackData = tracking?.tracking_data || {};
  const shipmentTrack = Array.isArray(trackData?.shipment_track) ? trackData.shipment_track : [];
  const latest = shipmentTrack.length ? shipmentTrack[0] : {};
  if (!awbCode && !latest?.awb_code) return orderDoc; // no courier assigned yet
  const mapped = mapTrackingToLocalStatus(latest?.current_status || trackData?.current_status);

  orderDoc.shiprocket = {
    ...(orderDoc.shiprocket || {}),
    awbCode: awbCode || latest.awb_code,
    courierName: latest?.courier_name || orderDoc.shiprocket?.courierName,
    trackingStatus: latest?.current_status || trackData?.current_status || orderDoc.shiprocket?.trackingStatus,
    trackingStatusCode: latest?.current_status_code || null,
    trackingUpdatedAt: new Date(),
    lastSyncAt: new Date(),
    rawTracking: trackData,
  };

  if (mapped) {
    orderDoc.status = mapped;
    if (mapped === "Delivered") {
      orderDoc.isDelivered = true;
      orderDoc.deliveredAt = orderDoc.deliveredAt || new Date();
      if (orderDoc.paymentMethod === "cash_on_delivery") {
        orderDoc.isPaid = true;
        orderDoc.paidAt = orderDoc.paidAt || new Date();
        orderDoc.paymentStatus = "paid";
      }
    }
    if (["Cancelled", "RTO Delivered"].includes(mapped)) {
      orderDoc.isDelivered = false;
    }
  }

  await orderDoc.save();
  return orderDoc;
};

const syncShiprocketStatusesForOpenOrders = async (limit = 50) => {
  const candidates = await Order.find({
    status: { $in: OPEN_SHIPMENT_STATUSES },
    $or: [{ "shiprocket.awbCode": { $ne: null } }, { "shiprocket.shipmentId": { $ne: null } }],
  })
    .sort({ updatedAt: -1 })
    .limit(limit);

  for (const order of candidates) {
    try {
      await syncOrderTrackingStatus(order);
    } catch (error) {
      console.error(`Shiprocket sync failed for order ${order._id}:`, error.message);
    }
  }
};

const checkDeliveryServiceability = async ({
  deliveryPostcode,
  cod = 0,
  weight = null,
}) => {
  const pickupPostcode = String(
    process.env.SHIPROCKET_PICKUP_POSTCODE ||
      process.env.SHIPROCKET_PICKUP_PINCODE ||
      ""
  ).trim();

  if (!pickupPostcode) {
    throw new Error(
      "Missing SHIPROCKET_PICKUP_POSTCODE in environment for delivery check"
    );
  }

  const deliveryPin = String(deliveryPostcode || "").trim();
  if (!/^\d{6}$/.test(deliveryPin)) {
    throw new Error("Valid 6-digit delivery pincode is required");
  }

  const parcelWeight = Number(weight || process.env.SHIPROCKET_PACKAGE_WEIGHT || 0.5);
  const client = await shiprocketClient();
  const { data } = await client.get("/courier/serviceability/", {
    params: {
      pickup_postcode: pickupPostcode,
      delivery_postcode: deliveryPin,
      cod: Number(cod) ? 1 : 0,
      weight: Number.isFinite(parcelWeight) ? parcelWeight : 0.5,
    },
  });

  const companies = data?.data?.available_courier_companies || [];
  // Prefer Shiprocket's recommended courier (what auto-assign would pick);
  // fall back to the first one listed.
  const recId = data?.data?.recommended_courier_company_id ?? data?.data?.shiprocket_recommended_courier_id;
  const firstCourier = (recId != null && companies.find((c) => String(c.courier_company_id) === String(recId))) || companies[0] || null;
  return {
    serviceable: companies.length > 0,
    pickupPostcode,
    deliveryPostcode: deliveryPin,
    courierCount: companies.length,
    estimatedDays: firstCourier?.estimated_delivery_days ?? null,
    estimatedDate: firstCourier?.etd ?? null,
    courierName: firstCourier?.courier_name || null,
    codAvailable:
      firstCourier?.cod === 1 ||
      firstCourier?.cod === true ||
      firstCourier?.is_cod_available === 1 ||
      firstCourier?.is_cod_available === true,
    availableCouriers: companies.slice(0, 5).map((c) => ({
      courierName: c?.courier_name || null,
      estimatedDays: c?.estimated_delivery_days ?? null,
      estimatedDate: c?.etd ?? null,
      cod:
        c?.cod === 1 ||
        c?.cod === true ||
        c?.is_cod_available === 1 ||
        c?.is_cod_available === true,
      rate: c?.rate ?? null,
    })),
  };
};

module.exports = {
  createShiprocketOrder,
  createShiprocketReturnOrder,
  assignReturnCourier,
  getTrackingByAwb,
  mapTrackingToLocalStatus,
  syncOrderTrackingStatus,
  syncShiprocketStatusesForOpenOrders,
  checkDeliveryServiceability,
};
