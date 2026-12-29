const mongoose = require("mongoose");

// Instagram keys stop working after 60 days, so the renewed one is kept here.
// `seed` tells which INSTAGRAM_ACCESS_TOKEN it came from.
module.exports = mongoose.model(
  "InstagramToken",
  new mongoose.Schema({
    seed: { type: String, required: true, unique: true },
    token: { type: String, required: true },
    refreshedAt: { type: Date, required: true },
  })
);
