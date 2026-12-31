const mongoose = require("mongoose");

/* Parts of an order that only the fulfillment panel writes. They are absent on orders that
   were never claimed there, and "status" on the order itself keeps its old meaning. */

const ORDER_STATUSES = ["placed", "confirmed", "processing", "completed", "on_hold", "cancelled"];
const FULFILLMENT_STATUSES = [
  "pending", "claimed", "picking", "quality_check", "quality_check_failed",
  "packaging", "packed", "ready_for_handover", "handed_over",
];
const SHIPMENT_STATUSES = [
  "not_created", "shipment_created", "awb_assigned", "label_generated", "pickup_scheduled", "pickup_failed",
  "picked_up", "shipped", "in_transit", "reached_destination", "out_for_delivery", "delivered", "undelivered",
  "rto_initiated", "rto_in_transit", "rto_delivered", "lost_or_damaged",
];

const { Schema } = mongoose;
const by = { type: Schema.Types.ObjectId, ref: "User" };
const part = (fields) => ({ type: new Schema(fields, { _id: false }), default: undefined });

const fulfillment = part({
  orderStatus: { type: String, enum: ORDER_STATUSES },
  status: { type: String, enum: FULFILLMENT_STATUSES },
  rev: { type: Number }, // goes up with every change, so two people can't change the same order at once
  assignedTo: by,
  assignedName: String,
  claimedAt: Date,
  confirmedAt: Date,
  confirmedBy: by,
  pickingAt: Date,
  pickedAt: Date,
  qcPassedAt: Date,
  qcBy: by,
  packingStartedAt: Date,
  packing: part({
    weight: Number, length: Number, breadth: Number, height: Number, packages: Number,
    photo: String, remarks: String, packedBy: by, packedByName: String, packedAt: Date,
  }),
  hold: part({
    type: { type: String }, reason: String, photo: String, by, byName: String, at: Date,
    fromStatus: String, fromOrderStatus: String,
  }),
  handover: part({
    at: Date, by, byName: String, receivedBy: String, photo: String, remarks: String,
  }),
});

const shipment = part({
  status: { type: String, enum: SHIPMENT_STATUSES },
  createdAt: Date,
  createdBy: by,
  createdByName: String,
  manual: Boolean, // some step was done by hand in Shiprocket
  courierId: Number,
  charge: Number,
  expectedDelivery: String,
  trackingUrl: String,
  awbAt: Date,
  label: part({ url: String, at: Date, attachedAt: Date, attachedByName: String }),
  pickup: part({
    token: String, date: Date, location: String, bookedAt: Date, byName: String, reason: String,
    bookings: Number, failures: Number,
  }),
  manifest: part({ url: String, at: Date }),
  lockAt: Date, // while Shiprocket is being called for this order
  error: part({ step: String, message: String, at: Date }),
  pickedUpAt: Date,
  lastEventAt: Date,
  history: {
    type: [new Schema({ key: String, status: String, label: String, location: String, at: Date, source: String }, { _id: false })],
    default: undefined,
  },
});

module.exports = { fulfillment, shipment, ORDER_STATUSES, FULFILLMENT_STATUSES, SHIPMENT_STATUSES };
