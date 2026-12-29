const mongoose = require("mongoose");

// The site theme: the bar above the navbar and "Join the Raphaaa Community" share it.
const homeThemeSchema = new mongoose.Schema(
  {
    section: { type: String, required: true, unique: true },
    image: { type: String, default: "" }, // background picture; empty = plain white
    textColor: { type: String, default: "#111111" },
    buttonColor: { type: String, default: "#38b6f1" },
    buttonTextColor: { type: String, default: "#111111" },
    // Bar above the navbar. Defaults are in homeThemeRoutes.js.
    barEnabled: { type: Boolean, default: true },
    barTitle: String,
    barOffer: String,
    barCode: String,
    barShipping: String,
    barPayment: String,
  },
  { timestamps: true }
);

module.exports = mongoose.model("HomeTheme", homeThemeSchema);
