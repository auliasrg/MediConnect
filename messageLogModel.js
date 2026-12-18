const mongoose = require("mongoose");

// Every email / SMS the app tried to send. NEW file.
// mode: "sent" (real delivery), "simulated" (provider not configured, only logged), "failed"
const messageLogModel = mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true, index: true },
    channel: { type: String, enum: ["email", "sms"], required: true },
    to: { type: String, required: true },
    subject: { type: String, default: "" },
    body: { type: String, default: "" },
    mode: { type: String, enum: ["sent", "simulated", "failed"], required: true },
    error: { type: String, default: "" },
  },
  { timestamps: true }
);

module.exports = mongoose.model("messageLog", messageLogModel);
