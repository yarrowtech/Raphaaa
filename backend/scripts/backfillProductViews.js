// One-off: link old product-page views to their product so the Store Analytics
// report counts them. Safe to run more than once.
//   node scripts/backfillProductViews.js
require("dotenv").config();
const mongoose = require("mongoose");
const SiteEvent = require("../models/SiteEvent");

(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  const cursor = SiteEvent.find({
    type: "pageview",
    product: { $in: [null, undefined] },
    path: /\/product\/[^/]+\/p\/[a-f0-9]{24}/i,
  })
    .select("path")
    .lean()
    .cursor();

  let ops = [];
  let total = 0;
  for await (const e of cursor) {
    const id = /\/p\/([a-f0-9]{24})/i.exec(e.path)[1];
    ops.push({ updateOne: { filter: { _id: e._id }, update: { $set: { product: id } } } });
    if (ops.length === 1000) {
      await SiteEvent.bulkWrite(ops);
      total += ops.length;
      ops = [];
    }
  }
  if (ops.length) {
    await SiteEvent.bulkWrite(ops);
    total += ops.length;
  }
  console.log(`Linked ${total} product views.`);
  await mongoose.disconnect();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
