// Creates (or promotes) one admin account. Run it ONCE:  node seedAdmin.js
// Values come from the .env file:  ADMIN_EMAIL, ADMIN_PASSWORD (min. 8 characters), ADMIN_NAME, ADMIN_PHONE
require("dotenv").config();
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const userSchema = require("./schemas/userModel");

(async () => {
  const { MONGO_DB, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  const name = process.env.ADMIN_NAME || "Administrator";
  const phone = process.env.ADMIN_PHONE || "0000000000";

  if (!MONGO_DB) throw new Error("MONGO_DB is not set in .env");
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) throw new Error("Set ADMIN_EMAIL and ADMIN_PASSWORD in the .env file first");
  if (ADMIN_PASSWORD.length < 8) throw new Error("ADMIN_PASSWORD must be at least 8 characters");

  await mongoose.connect(MONGO_DB);
  const existing = await userSchema.findOne({ email: ADMIN_EMAIL });

  if (existing) {
    if (existing.type === "admin") {
      console.log(`${ADMIN_EMAIL} is already an admin. Nothing was changed.`);
    } else {
      existing.type = "admin";
      await existing.save();
      console.log(`${ADMIN_EMAIL} was promoted to admin (the existing password still applies).`);
    }
  } else {
    const hashed = await bcrypt.hash(ADMIN_PASSWORD, await bcrypt.genSalt(10));
    await userSchema.create({ fullName: name, email: ADMIN_EMAIL, password: hashed, phone, type: "admin" });
    console.log(`Admin created: ${ADMIN_EMAIL}. Log in, then remove ADMIN_PASSWORD from .env.`);
  }
  await mongoose.disconnect();
})().catch((e) => {
  console.error("Failed:", e.message);
  process.exit(1);
});
