const mongoose = require("mongoose");

// How a home page section looks. One document per section.
const homeThemeSchema = new mongoose.Schema(
  {
    section: { type: String, required: true, unique: true },
    image: { type: String, default: "" }, // background picture; empty = plain white
    textColor: { type: String, default: "#111111" },
    buttonColor: { type: String, default: "#38b6f1" },
    buttonTextColor: { type: String, default: "#111111" },
  },
  { timestamps: true }
);

module.exports = mongoose.model("HomeTheme", homeThemeSchema);
