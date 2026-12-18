const mongoose = require("mongoose");

// A patient's health profile. Personal and medical details are stored ENCRYPTED in "data".
// Reminder preferences are not sensitive, so they stay readable. NEW file.
const profileModel = mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true, unique: true },
    data: { type: String, required: true }, // encrypted JSON (see lib/crypto.js)
    reminders: {
      email: { type: Boolean, default: true },
      sms: { type: Boolean, default: false },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("patientProfile", profileModel);
