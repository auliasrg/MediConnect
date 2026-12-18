const mongoose = require("mongoose");

// A date on which a doctor is not available. NEW file.
const dayOffModel = mongoose.Schema(
  {
    doctorId: { type: mongoose.Schema.Types.ObjectId, ref: "doctor", required: true },
    date: { type: String, required: true }, // YYYY-MM-DD
    reason: { type: String, default: "", maxlength: 200, trim: true },
  },
  { timestamps: true }
);

// A doctor can mark the same date only once
dayOffModel.index({ doctorId: 1, date: 1 }, { unique: true });

module.exports = mongoose.model("dayOff", dayOffModel);
