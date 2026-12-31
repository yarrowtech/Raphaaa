const mongoose = require("mongoose");

/* Everything done on an order in the fulfillment panel. Entries are only ever added. */
const fulfillmentLogSchema = new mongoose.Schema(
  {
    order: { type: mongoose.Schema.Types.ObjectId, ref: "Order", required: true, index: true },
    orderNo: { type: String, default: "" },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true }, // null = the system
    actorName: { type: String, default: "System" },
    actorRole: { type: String, default: "system" },
    action: { type: String, required: true },
    from: { type: String, default: "" },
    to: { type: String, default: "" },
    remarks: { type: String, default: "" },
    photo: { type: String, default: "" },
    issue: { type: String, default: "" }, // kind of problem, when this entry reports one
    shipmentRef: { type: String, default: "" },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
fulfillmentLogSchema.index({ createdAt: -1 });

const refuse = function () {
  throw new Error("Activity history can't be changed");
};
fulfillmentLogSchema.pre(
  ["updateOne", "updateMany", "findOneAndUpdate", "findOneAndReplace", "replaceOne", "deleteOne", "deleteMany", "findOneAndDelete"],
  refuse
);
fulfillmentLogSchema.pre("save", function (next) {
  if (!this.isNew) return next(new Error("Activity history can't be changed"));
  next();
});

module.exports = mongoose.model("FulfillmentLog", fulfillmentLogSchema);
