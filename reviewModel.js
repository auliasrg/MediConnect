const mongoose = require("mongoose");

// A patient's rating of a doctor. One review per appointment. NEW file.
const reviewModel = mongoose.Schema(
  {
    appointmentId: { type: mongoose.Schema.Types.ObjectId, ref: "appointment", required: true, unique: true },
    doctorId: { type: mongoose.Schema.Types.ObjectId, ref: "doctor", required: true, index: true },
    patientUserId: { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, default: "", maxlength: 500, trim: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model("review", reviewModel);
