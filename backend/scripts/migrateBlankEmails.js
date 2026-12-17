/**
 * One-time migration: phone/OTP accounts used fake emails
 * (…@phone.raphaaa, …@otp.raphaaa.com). This removes them (email → blank)
 * and switches the unique email index to "unique only when an email exists".
 *
 *   node scripts/migrateBlankEmails.js           # dry run (shows counts)
 *   node scripts/migrateBlankEmails.js --apply   # make the changes
 */
require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
const mongoose = require("mongoose");

const FAKE = /@(phone\.raphaaa|otp\.raphaaa\.com)$/i;

(async () => {
  const apply = process.argv.includes("--apply");
  await mongoose.connect(process.env.MONGO_URI || process.env.MONGODB_URI);
  const users = mongoose.connection.db.collection("users");

  const fakeCount = await users.countDocuments({ email: FAKE });
  const indexes = await users.indexes();
  const emailIdx = indexes.find((i) => i.key && i.key.email === 1);
  console.log(`Users with placeholder email: ${fakeCount}`);
  console.log(`Current email index: ${emailIdx ? JSON.stringify(emailIdx) : "none"}`);

  if (!apply) {
    console.log("\nDry run only. Re-run with --apply to make changes.");
    return process.exit(0);
  }

  // Index first: the old plain-unique index allows only ONE user without email.
  if (emailIdx && !emailIdx.partialFilterExpression) {
    await users.dropIndex(emailIdx.name);
    console.log(`Dropped index ${emailIdx.name}`);
  }
  if (!emailIdx || !emailIdx.partialFilterExpression) {
    await users.createIndex(
      { email: 1 },
      { unique: true, partialFilterExpression: { email: { $type: "string" } }, name: "email_1" }
    );
    console.log("Created partial unique index email_1");
  }

  const res = await users.updateMany({ email: FAKE }, { $unset: { email: "" } });
  console.log(`Cleared placeholder email on ${res.modifiedCount} user(s)`);

  // Orders store a copy of the customer email in attribution — clear those too.
  const orders = mongoose.connection.db.collection("orders");
  const o = await orders.updateMany({ "attribution.customerEmail": FAKE }, { $set: { "attribution.customerEmail": "" } });
  console.log(`Cleared placeholder email on ${o.modifiedCount} order(s)`);

  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
