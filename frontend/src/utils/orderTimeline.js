// Builds the order tracking timeline (stages + individual updates) from an
// order's status and Shiprocket tracking activity. Shared by OrderDetails & Track.
export function buildOrderTimeline(orderDetails) {
  if (!orderDetails) return [];
  const formatTimelineHeaderDate = (value) =>
    value
      ? new Date(value).toLocaleDateString("en-IN", {
          weekday: "short",
          day: "numeric",
          month: "short",
          year: "2-digit",
        })
      : "";
  const formatTimelineDetailDate = (value) =>
    value
      ? new Date(value).toLocaleDateString("en-IN", {
          weekday: "short",
          day: "numeric",
          month: "short",
          year: "2-digit",
          hour: "numeric",
          minute: "2-digit",
        })
      : "";
  const stageOrder = [
    "Order Confirmed",
    "Shipped",
    "In Transit",
    "Out For Delivery",
    "Delivered",
    "Cancelled",
    "RTO",
    "Live Update",
  ];
  const normalizeStage = (text = "") => {
    const t = String(text).toLowerCase();
    if (t.includes("cancel")) return "Cancelled";
    if (t.includes("rto")) return "RTO";
    if (t.includes("deliver")) return "Delivered";
    if (t.includes("out for delivery")) return "Out For Delivery";
    if (t.includes("transit")) return "In Transit";
    if (t.includes("ship")) return "Shipped";
    if (t.includes("pickup")) return "Order Confirmed";
    if (t.includes("process") || t.includes("confirm") || t.includes("pack")) return "Order Confirmed";
    return "";
  };

  const rawTrackingActivities = Array.isArray(orderDetails?.shiprocket?.rawTracking?.shipment_track_activities)
    ? orderDetails.shiprocket.rawTracking.shipment_track_activities
    : [];
  const liveTrackingEvents = rawTrackingActivities
    .map((item) => {
      const message = item?.activity || item?.sr_status || item?.status || item?.current_status || "";
      const eventAt = item?.date || item?.created_at || item?.datetime || item?.updated_at || null;
      const stage = normalizeStage(message || item?.status || item?.current_status) || "Live Update";
      return { stage, message, eventAt };
    })
    .filter((x) => x.message)
    .sort((a, b) => new Date(a.eventAt || 0).getTime() - new Date(b.eventAt || 0).getTime());

  const fallbackEvents = [
    {
      stage: "Order Confirmed",
      message: "Your order has been placed.",
      eventAt: orderDetails?.createdAt || null,
    },
    {
      stage: "Shipped",
      message: "Your item has been shipped.",
      eventAt: orderDetails?.shiprocket?.trackingUpdatedAt || null,
    },
    {
      stage: "Out For Delivery",
      message: "Your item is out for delivery.",
      eventAt: null,
    },
    {
      stage: "Delivered",
      message: "Your item has been delivered.",
      eventAt: orderDetails?.deliveredAt || null,
    },
    {
      stage: "Cancelled",
      message: orderDetails?.cancellation?.reason
        ? `Order cancelled: ${orderDetails.cancellation.reason}`
        : "Your order has been cancelled.",
      eventAt: orderDetails?.cancellation?.cancelledAt || null,
    },
  ].filter((row) => {
    if (row.stage === "Delivered") return orderDetails.status === "Delivered";
    if (row.stage === "Cancelled") return orderDetails.status === "Cancelled";
    if (row.stage === "Out For Delivery") return ["Out For Delivery", "Delivered"].includes(orderDetails.status);
    if (row.stage === "Shipped") return ["Shipped", "In Transit", "Out For Delivery", "Delivered", "Cancelled"].includes(orderDetails.status);
    return true;
  });
  const combinedEvents = [...fallbackEvents, ...liveTrackingEvents]
    .filter((event) => event.message)
    .sort((a, b) => new Date(a.eventAt || 0).getTime() - new Date(b.eventAt || 0).getTime());
  const timelineMap = new Map();
  combinedEvents.forEach((event) => {
    const key = event.stage || "Live Update";
    if (!timelineMap.has(key)) timelineMap.set(key, { stage: key, eventAt: event.eventAt, updates: [] });
    const bucket = timelineMap.get(key);
    bucket.updates.push(event);
    if (!bucket.eventAt || (event.eventAt && new Date(event.eventAt).getTime() < new Date(bucket.eventAt).getTime())) {
      bucket.eventAt = event.eventAt;
    }
  });
  const currentStage = normalizeStage(orderDetails?.status || "") || orderDetails?.status || "Live Update";
  if (!timelineMap.has(currentStage)) {
    timelineMap.set(currentStage, {
      stage: currentStage,
      eventAt: orderDetails?.updatedAt || orderDetails?.createdAt || null,
      updates: [
        {
          stage: currentStage,
          message: `Current status: ${orderDetails?.status || "Processing"}`,
          eventAt: orderDetails?.updatedAt || orderDetails?.createdAt || null,
        },
      ],
    });
  }
  const timelineUpdates = Array.from(timelineMap.values())
    .map((group) => ({
      ...group,
      updates: [...(group.updates || [])].sort(
        (a, b) => new Date(a.eventAt || 0).getTime() - new Date(b.eventAt || 0).getTime()
      ),
    }))
    .sort((a, b) => {
      const ai = stageOrder.indexOf(a.stage);
      const bi = stageOrder.indexOf(b.stage);
      const aRank = ai === -1 ? 999 : ai;
      const bRank = bi === -1 ? 999 : bi;
      if (aRank !== bRank) return aRank - bRank;
      return new Date(a.eventAt || 0).getTime() - new Date(b.eventAt || 0).getTime();
    });
  return timelineUpdates;
}

export const formatTimelineHeaderDate = (value) =>
  value
    ? new Date(value).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "2-digit" })
    : "";

export const formatTimelineDetailDate = (value) =>
  value
    ? new Date(value).toLocaleString("en-IN", {
        weekday: "short", day: "numeric", month: "short", year: "2-digit", hour: "numeric", minute: "2-digit",
      })
    : "";

// Fake addresses used for phone-only accounts — never show them.
export const displayEmail = (email) =>
  !email || /@(phone\.raphaaa|otp\.raphaaa\.com)$/i.test(String(email)) ? "" : String(email);
