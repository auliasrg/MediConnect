const mongoose = require("mongoose");

// Remembers which reminders were already sent, so nobody gets the same reminder twice. NEW file.
const reminderLogModel = mongoose.Schema(
  {
    appointmentId: { type: mongoose.Schema.Types.ObjectId, ref: "appointment", required: true },
    kind: { type: String, enum: ["24h", "2h"], required: true },
  },
  { timestamps: true }
);
reminderLogModel.index({ appointmentId: 1, kind: 1 }, { unique: true });

module.exports = mongoose.model("reminderLog", reminderLogModel);
