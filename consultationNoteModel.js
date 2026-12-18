const mongoose = require("mongoose");

// The doctor's record of one visit (observations, diagnosis, prescriptions, follow-up, advice).
// One record per appointment. The content is stored ENCRYPTED in "data".
// "note" is only used by records created before encryption existed (still readable). NEW file (updated).
const noteModel = mongoose.Schema(
  {
    appointmentId: { type: mongoose.Schema.Types.ObjectId, ref: "appointment", required: true, unique: true },
    doctorId: { type: mongoose.Schema.Types.ObjectId, ref: "doctor", required: true },
    patientUserId: { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true, index: true },
    data: { type: String }, // encrypted JSON
    note: { type: String, maxlength: 2000, trim: true }, // legacy plain-text note
  },
  { timestamps: true }
);

module.exports = mongoose.model("consultationNote", noteModel);
