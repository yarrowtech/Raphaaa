import React from "react";
import { Heading } from "../../components/Fulfillment/ui";
import OrderList from "../../components/Fulfillment/OrderList";

/* The order pages of the executive panel: same list, another part of the work. */
export const LISTS = {
  all: { path: "orders", title: "All Orders", text: "Every paid and Cash on Delivery order.", sort: "newest" },
  new: { path: "new", title: "New Orders", text: "Claim an order to start working on it.", empty: "No new orders right now." },
  processing: { path: "processing", title: "Processing Orders", text: "Claimed orders up to the quality check.", empty: "No orders are being processed." },
  packaging: { path: "packaging", title: "Packaging", text: "Checked products that wait for packing.", empty: "Nothing to pack." },
  packed: { path: "packed", title: "Packed Orders", text: "Packed parcels that are not in Shiprocket yet.", empty: "No packed orders are waiting." },
  shipping: { path: "shipping", title: "Shipping Management", text: "Assign the courier, print the label and book the pickup.", empty: "No shipments to prepare.", shipping: true },
  dispatched: { path: "dispatched", title: "Dispatched Orders", text: "Parcels that the courier has collected.", empty: "Nothing is on the way.", shipping: true, sort: "newest" },
  delivered: { path: "delivered", title: "Delivered Orders", empty: "No delivered orders yet.", shipping: true, sort: "newest" },
  on_hold: { path: "on-hold", title: "On Hold Orders", text: "Orders with a problem to solve first.", empty: "Nothing is on hold." },
};

const FulfillmentOrders = ({ tab }) => {
  const { title, text, empty, sort, shipping } = LISTS[tab];
  return (
    <div className="space-y-4 text-gray-800">
      <Heading title={title} text={text} />
      <OrderList key={tab} tab={tab} base="/executive/orders" empty={empty} sort={sort} shipping={shipping} />
    </div>
  );
};

export default FulfillmentOrders;
