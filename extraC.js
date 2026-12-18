// Controllers for the extra features: availability & booking, cancellation, reviews,
// consultation notes, doctor days off. NEW file; original controllers are not modified.
const fs = require("fs");
const multer = require("multer");
const mongoose = require("mongoose");
const docSchema = require("../schemas/docModel");
const userSchema = require("../schemas/userModel");
const appointmentSchema = require("../schemas/appointmentModel");
const reviewSchema = require("../schemas/reviewModel");
const noteSchema = require("../schemas/consultationNoteModel");
const dayOffSchema = require("../schemas/dayOffModel");
const { buildSlots, localDate, isValidDate, isValidTime } = require("../lib/timeHelpers");
const { visitView } = require("../lib/medical");
const notifier = require("../lib/notifier");

const { isValidObjectId } = mongoose;
const sid = (x) => String(x);
const ok = (res, data, extra = {}, status = 200) => res.status(status).send({ success: true, data, ...extra });
const bad = (res, status, message) => res.status(status).send({ success: false, message });

// Wraps a handler so unexpected errors become a clean JSON response
const wrap = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (e) {
    if (req.file) fs.unlink(req.file.path, () => {});
    if (e.name === "ValidationError") return bad(res, 400, Object.values(e.errors).map((x) => x.message).join(", "));
    if (e.name === "CastError") return bad(res, 400, "Invalid ID");
    if (e.code === 11000) return bad(res, 409, "This entry already exists");
    console.error(e);
    bad(res, 500, "Something went wrong");
  }
};

const notify = (userId, type, message) =>
  userSchema.updateOne({ _id: userId }, { $push: { notification: { type, message } } }).catch((e) => console.error(e));

const myDoctor = (user) => docSchema.findOne({ userId: user._id, status: "approved" });

/* ================= file upload (same folder as the original code) ================= */
const upload = multer({
  dest: "uploads/",
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
  fileFilter: (req, file, cb) => {
    if (/^(image\/|application\/pdf)/.test(file.mimetype)) return cb(null, true);
    const err = new Error("The document must be an image or a PDF");
    err.status = 400;
    cb(err);
  },
});

/* ================= availability & booking ================= */
const taken = async (doctorId, date) => {
  const set = new Set();
  const appts = await appointmentSchema
    .find({ doctorId, date: new RegExp(`^${date} `), status: { $nin: ["rejected", "cancelled"] } })
    .select("date");
  appts.forEach((a) => set.add(String(a.date).split(" ")[1]?.slice(0, 5)));
  return set;
};

exports.availability = wrap(async (req, res) => {
  const { doctorId, date } = req.query;
  if (!isValidObjectId(doctorId) || !isValidDate(date)) return bad(res, 400, "Invalid doctor or date");
  const doctor = await docSchema.findById(doctorId);
  if (!doctor || doctor.status !== "approved") return bad(res, 404, "Doctor not found");

  const dayOff = await dayOffSchema.findOne({ doctorId, date });
  const upcoming = await dayOffSchema.find({ doctorId, date: { $gte: localDate() } }).sort({ date: 1 }).limit(30).select("date reason");
  let slots = [];
  if (!dayOff) {
    const takenSet = await taken(doctor._id, date);
    const now = new Date();
    slots = buildSlots(doctor.timings).map((time) => ({
      time,
      taken: takenSet.has(time),
      past: new Date(`${date}T${time}:00`) <= now,
    }));
  }
  ok(res, { dayOff: dayOff ? { reason: dayOff.reason } : null, upcomingDaysOff: upcoming, slots });
});

// Booking with server-side rules. Also used for the original URL /api/user/getappointment (see server.js).
exports.book = wrap(async (req, res) => {
  const user = req.user;
  const fail = (status, msg) => {
    if (req.file) fs.unlink(req.file.path, () => {});
    return bad(res, status, msg);
  };
  let { doctorId, date, time } = req.body;
  // the original frontend sends date as "YYYY-MM-DD HH:mm" (or with a "T")
  if (!time && date && /[ T]/.test(date)) [date, time] = String(date).split(/[ T]/);
  time = time && String(time).slice(0, 5);

  if (!isValidObjectId(doctorId)) return fail(400, "Invalid doctor");
  if (!isValidDate(date) || !isValidTime(time)) return fail(400, "Invalid date or time");
  const doctor = await docSchema.findById(doctorId);
  if (!doctor || doctor.status !== "approved") return fail(404, "Doctor not found");
  if (sid(doctor.userId) === sid(user._id)) return fail(400, "You cannot book an appointment with yourself");
  if (!buildSlots(doctor.timings).includes(time)) return fail(400, "That time is outside the doctor's working hours");
  if (new Date(`${date}T${time}:00`) <= new Date()) return fail(400, "That time has already passed");
  if (await dayOffSchema.findOne({ doctorId: doctor._id, date })) return fail(400, "The doctor is not available on this date");
  if ((await taken(doctor._id, date)).has(time)) return fail(409, "That time slot has already been booked. Please choose another one.");

  const appointment = await appointmentSchema.create({
    userId: user._id,
    doctorId: doctor._id,
    // built on the server so the client cannot fake them
    userInfo: { _id: sid(user._id), fullName: user.fullName, email: user.email, phone: user.phone, type: user.type, isdoctor: user.isdoctor },
    doctorInfo: {
      _id: sid(doctor._id), userId: sid(doctor.userId), fullName: doctor.fullName, email: doctor.email, phone: doctor.phone,
      address: doctor.address, specialization: doctor.specialization, experience: doctor.experience, fees: doctor.fees, timings: doctor.timings,
    },
    date: `${date} ${time}`,
    document: req.file ? { filename: req.file.filename, path: `/uploads/${req.file.filename}` } : null,
    status: "pending",
  });
  notify(doctor.userId, "New Appointment", `New appointment request from ${user.fullName} on ${date} ${time}`);
  notifier.appointmentRequested({ patient: user, doctor, appt: appointment }).catch((e) => console.error(e)); // email / SMS confirmation
  ok(res, appointment, { message: "Appointment booked successfully" }, 201);
});

exports.cancel = wrap(async (req, res) => {
  if (!isValidObjectId(req.params.id)) return bad(res, 400, "Invalid ID");
  const appt = await appointmentSchema.findById(req.params.id);
  if (!appt || sid(appt.userId) !== sid(req.user._id)) return bad(res, 404, "Appointment not found");
  if (!["pending", "approved"].includes(appt.status)) return bad(res, 400, "Only pending or approved appointments can be cancelled");
  if (new Date(String(appt.date).replace(" ", "T") + ":00") <= new Date()) return bad(res, 400, "This appointment time has already passed");
  await appointmentSchema.updateOne({ _id: appt._id }, { $set: { status: "cancelled" } });
  const doctor = await docSchema.findById(appt.doctorId);
  if (doctor) notify(doctor.userId, "appointment-cancelled", `${req.user.fullName} cancelled the appointment on ${appt.date}`);
  ok(res, null, { message: "Appointment cancelled" });
});

/* ================= reviews ================= */
exports.createReview = wrap(async (req, res) => {
  const { appointmentId, comment } = req.body || {};
  const rating = Number(req.body && req.body.rating);
  if (!isValidObjectId(appointmentId)) return bad(res, 400, "Invalid appointment");
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return bad(res, 400, "Rating must be a whole number from 1 to 5");
  const text = comment === undefined ? "" : String(comment).trim();
  if (text.length > 500) return bad(res, 400, "Comment must be 500 characters or fewer");

  const appt = await appointmentSchema.findById(appointmentId);
  if (!appt || sid(appt.userId) !== sid(req.user._id)) return bad(res, 404, "Appointment not found");
  if (appt.status !== "completed") return bad(res, 400, "You can review a doctor after the appointment is completed");
  if (await reviewSchema.findOne({ appointmentId })) return bad(res, 409, "You already reviewed this appointment");

  const review = await reviewSchema.create({ appointmentId, doctorId: appt.doctorId, patientUserId: req.user._id, rating, comment: text });
  ok(res, review, { message: "Thank you for your review" }, 201);
});

// Average rating and number of reviews for every doctor (aggregation pipeline)
exports.ratingSummary = wrap(async (req, res) => {
  const rows = await reviewSchema.aggregate([
    { $group: { _id: "$doctorId", average: { $avg: "$rating" }, count: { $sum: 1 } } },
  ]);
  const map = {};
  rows.forEach((r) => { map[sid(r._id)] = { average: Math.round(r.average * 10) / 10, count: r.count }; });
  ok(res, map);
});

// Reviews of one doctor + summary (average, count, how many of each star)
exports.doctorReviews = wrap(async (req, res) => {
  if (!isValidObjectId(req.params.doctorId)) return bad(res, 400, "Invalid doctor");
  const doctorId = new mongoose.Types.ObjectId(req.params.doctorId);
  const dist = await reviewSchema.aggregate([{ $match: { doctorId } }, { $group: { _id: "$rating", n: { $sum: 1 } } }]);
  const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let count = 0;
  let total = 0;
  dist.forEach((d) => { distribution[d._id] = d.n; count += d.n; total += d._id * d.n; });

  const list = await reviewSchema.find({ doctorId }).sort({ createdAt: -1 }).limit(30);
  const users = await userSchema.find({ _id: { $in: list.map((r) => r.patientUserId) } }).select("fullName");
  const nameOf = new Map(users.map((u) => [sid(u._id), u.fullName]));
  // show only "First L." for privacy
  const shortName = (n = "") => { const p = n.trim().split(/\s+/); return p.length > 1 ? `${p[0]} ${p[p.length - 1][0]}.` : p[0] || "Patient"; };
  ok(res, {
    summary: { average: count ? Math.round((total / count) * 10) / 10 : 0, count, distribution },
    reviews: list.map((r) => ({ _id: r._id, rating: r.rating, comment: r.comment, createdAt: r.createdAt, patient: shortName(nameOf.get(sid(r.patientUserId))) })),
  });
});

/* ================= extras for the screens ================= */
exports.patientExtras = wrap(async (req, res) => {
  const [reviews, notes] = await Promise.all([
    reviewSchema.find({ patientUserId: req.user._id }),
    noteSchema.find({ patientUserId: req.user._id }),
  ]);
  const r = {};
  reviews.forEach((x) => { r[sid(x.appointmentId)] = { rating: x.rating, comment: x.comment }; });
  const n = {};
  notes.forEach((x) => { n[sid(x.appointmentId)] = visitView(x); });
  ok(res, { reviews: r, notes: n });
});

exports.doctorExtras = wrap(async (req, res) => {
  const doc = await myDoctor(req.user);
  if (!doc) return bad(res, 403, "Only doctors can access this");
  const notes = await noteSchema.find({ doctorId: doc._id });
  const n = {};
  notes.forEach((x) => { n[sid(x.appointmentId)] = visitView(x); });
  ok(res, { profile: doc, notes: n });
});

/* ================= doctor days off ================= */
exports.myDaysOff = wrap(async (req, res) => {
  const doc = await myDoctor(req.user);
  if (!doc) return bad(res, 403, "Only doctors can access this");
  ok(res, await dayOffSchema.find({ doctorId: doc._id, date: { $gte: localDate() } }).sort({ date: 1 }));
});

exports.addDayOff = wrap(async (req, res) => {
  const doc = await myDoctor(req.user);
  if (!doc) return bad(res, 403, "Only doctors can access this");
  const { date } = req.body || {};
  const reason = String((req.body && req.body.reason) || "").trim();
  if (!isValidDate(date)) return bad(res, 400, "Invalid date");
  if (date < localDate()) return bad(res, 400, "You cannot add a day off in the past");
  if (reason.length > 200) return bad(res, 400, "Reason must be 200 characters or fewer");
  if (await dayOffSchema.findOne({ doctorId: doc._id, date })) return bad(res, 409, "You already marked this date as a day off");

  const created = await dayOffSchema.create({ doctorId: doc._id, date, reason });
  // appointments already booked on that date still need the doctor's attention
  const affected = await appointmentSchema.countDocuments({ doctorId: doc._id, date: new RegExp(`^${date} `), status: { $in: ["pending", "approved"] } });
  ok(res, { dayOff: created, affected }, { message: affected ? `Day off added. ${affected} appointment(s) are already booked on this date.` : "Day off added" }, 201);
});

exports.removeDayOff = wrap(async (req, res) => {
  const doc = await myDoctor(req.user);
  if (!doc) return bad(res, 403, "Only doctors can access this");
  if (!isValidObjectId(req.params.id)) return bad(res, 400, "Invalid ID");
  const removed = await dayOffSchema.findOneAndDelete({ _id: req.params.id, doctorId: doc._id });
  if (!removed) return bad(res, 404, "Day off not found");
  ok(res, null, { message: "Day off removed" });
});

exports.upload = upload;
