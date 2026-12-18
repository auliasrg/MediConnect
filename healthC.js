// Controllers for the patient health profile, visit records (doctor) and the message log. NEW file.
const mongoose = require("mongoose");
const docSchema = require("../schemas/docModel");
const userSchema = require("../schemas/userModel");
const appointmentSchema = require("../schemas/appointmentModel");
const noteSchema = require("../schemas/consultationNoteModel");
const profileSchema = require("../schemas/patientProfileModel");
const messageLogSchema = require("../schemas/messageLogModel");
const { encrypt, decrypt } = require("../lib/crypto");
const { emptyProfile, parseProfile, parseVisit, isEmptyVisit, visitView } = require("../lib/medical");
const notifier = require("../lib/notifier");

const { isValidObjectId } = mongoose;
const sid = (x) => String(x);
const ok = (res, data, extra = {}, status = 200) => res.status(status).send({ success: true, data, ...extra });
const bad = (res, status, message) => res.status(status).send({ success: false, message });

const wrap = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (e) {
    if (e.name === "CastError") return bad(res, 400, "Invalid ID");
    console.error(e);
    bad(res, 500, "Something went wrong");
  }
};

const notify = (userId, type, message) =>
  userSchema.updateOne({ _id: userId }, { $push: { notification: { type, message } } }).catch((e) => console.error(e));
const myDoctor = (user) => docSchema.findOne({ userId: user._id, status: "approved" });

const readProfile = (doc) => ({ ...emptyProfile(), ...decrypt(doc.data) });

/* ================= patient health profile ================= */
exports.getMyProfile = wrap(async (req, res) => {
  const doc = await profileSchema.findOne({ userId: req.user._id });
  if (!doc) return ok(res, { exists: false, profile: emptyProfile(), reminders: { email: true, sms: false } });
  let profile;
  try {
    profile = readProfile(doc);
  } catch (e) {
    return bad(res, 500, "Your stored health profile could not be decrypted (was DATA_KEY changed?)");
  }
  ok(res, { exists: true, profile, reminders: { email: doc.reminders.email, sms: doc.reminders.sms }, updatedAt: doc.updatedAt });
});

exports.saveMyProfile = wrap(async (req, res) => {
  let profile;
  try {
    profile = parseProfile(req.body && req.body.profile);
  } catch (e) {
    return bad(res, 400, e.message);
  }
  const r = (req.body && req.body.reminders) || {};
  const doc = await profileSchema.findOneAndUpdate(
    { userId: req.user._id },
    { $set: { data: encrypt(profile), "reminders.email": !!r.email, "reminders.sms": !!r.sms } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  ok(res, { exists: true, profile, reminders: { email: doc.reminders.email, sms: doc.reminders.sms } }, { message: "Health profile saved" });
});

/* ================= doctor: patient record ================= */
// A doctor can open a patient's record only if that patient has an approved or completed appointment with THIS doctor.
// The record contains the patient's health profile and the visits this doctor wrote.
exports.patientRecord = wrap(async (req, res) => {
  const doc = await myDoctor(req.user);
  if (!doc) return bad(res, 403, "Only doctors can access patient records");
  const { userId } = req.params;
  if (!isValidObjectId(userId)) return bad(res, 400, "Invalid patient");
  const relation = await appointmentSchema.findOne({ userId, doctorId: doc._id, status: { $in: ["approved", "completed"] } });
  if (!relation) return bad(res, 403, "You can only open records of patients who have an approved or completed appointment with you");

  const patient = await userSchema.findById(userId).select("fullName email phone");
  const profileDoc = await profileSchema.findOne({ userId });
  let profile = null;
  let profileUnreadable = false;
  if (profileDoc) {
    try { profile = readProfile(profileDoc); } catch (e) { profileUnreadable = true; }
  }
  const visits = await noteSchema.find({ doctorId: doc._id, patientUserId: userId }).sort({ createdAt: -1 });
  const appts = await appointmentSchema.find({ _id: { $in: visits.map((v) => v.appointmentId) } }).select("date");
  const dateOf = new Map(appts.map((a) => [sid(a._id), a.date]));
  ok(res, {
    patient: patient ? { _id: patient._id, fullName: patient.fullName, email: patient.email, phone: patient.phone } : null,
    profile,
    profileUnreadable,
    visits: visits.map((v) => ({ appointmentId: v.appointmentId, date: dateOf.get(sid(v.appointmentId)) || "", ...visitView(v) })),
  });
});

/* ================= doctor: visit record of one appointment ================= */
exports.saveVisit = wrap(async (req, res) => {
  const doc = await myDoctor(req.user);
  if (!doc) return bad(res, 403, "Only doctors can write visit records");
  if (!isValidObjectId(req.params.appointmentId)) return bad(res, 400, "Invalid appointment");
  const appt = await appointmentSchema.findById(req.params.appointmentId);
  if (!appt || sid(appt.doctorId) !== sid(doc._id)) return bad(res, 404, "Appointment not found");
  if (!["approved", "completed"].includes(appt.status)) return bad(res, 400, "Visit records can only be added to approved or completed appointments");

  let visit;
  try {
    visit = parseVisit(req.body);
  } catch (e) {
    return bad(res, 400, e.message);
  }
  if (isEmptyVisit(visit)) {
    await noteSchema.deleteOne({ appointmentId: appt._id });
    return ok(res, null, { message: "Visit record removed" });
  }
  const existed = await noteSchema.findOne({ appointmentId: appt._id });
  const saved = await noteSchema.findOneAndUpdate(
    { appointmentId: appt._id },
    { $set: { doctorId: doc._id, patientUserId: appt.userId, data: encrypt(visit) }, $unset: { note: 1 } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  if (!existed) notify(appt.userId, "visit-summary", `Dr. ${doc.fullName} added a visit summary to your appointment on ${appt.date}`);
  ok(res, visitView(saved), { message: "Visit record saved" });
});

/* ================= message log ================= */
exports.messagesMine = wrap(async (req, res) => {
  const list = await messageLogSchema.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(10);
  ok(res, list.map((m) => ({ _id: m._id, channel: m.channel, subject: m.subject, body: m.body, mode: m.mode, createdAt: m.createdAt })));
});

// admin only (the /api/admin prefix is protected in server.js)
exports.adminMessages = wrap(async (req, res) => {
  const list = await messageLogSchema.find().sort({ createdAt: -1 }).limit(100);
  ok(res, { config: notifier.config(), messages: list });
});
