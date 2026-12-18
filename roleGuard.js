// EXTRA security guards. This file is new; the original training code is not modified.
// Installed by server.js before the original routes run.
const jwt = require("jsonwebtoken");
const userSchema = require("../schemas/userModel");
const appointmentSchema = require("../schemas/appointmentModel");
const docSchema = require("../schemas/docModel");
const notifier = require("../lib/notifier");

const deny = (res, status, message) => res.status(status).send({ success: false, message });

// Read the token, then load the latest user from the database (the role is checked in the database, never trusted from the client)
async function currentUser(req) {
  const header = req.headers["authorization"];
  if (!header) return { status: 401, error: "Authorization header missing" };
  const token = header.split(" ")[1];
  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_KEY);
  } catch (e) {
    return { status: 401, error: "Token is not valid" };
  }
  const user = await userSchema.findById(decoded.id);
  if (!user) return { status: 401, error: "User not found" };
  return { user };
}

const fail = (res, e) => {
  if (e && e.name === "CastError") return deny(res, 400, "Invalid ID");
  console.error(e);
  return deny(res, 500, "Internal server error");
};

// 1) Register: a new account is ALWAYS a patient. Only 4 fields are accepted.
//    (prevents type:"admin", isdoctor:true, fake notifications, etc.)
const sanitizeRegister = (req, res, next) => {
  const { fullName, email, password, phone } = req.body || {};
  if (!fullName || !email || !password || !phone) return deny(res, 400, "All fields are required");
  if (String(password).length < 6) return deny(res, 400, "Password must be at least 6 characters");
  req.body = {
    fullName: String(fullName).trim(),
    email: String(email).trim(),
    password: String(password),
    phone: String(phone).trim(),
    type: "user",
  };
  next();
};

// 2) Everything under /api/admin/* is admin-only
const requireAdmin = async (req, res, next) => {
  try {
    const r = await currentUser(req);
    if (r.error) return deny(res, r.status, r.error);
    if (r.user.type !== "admin") return deny(res, 403, "Only admins can access this");
    next();
  } catch (e) {
    fail(res, e);
  }
};

// 3) /api/doctor/*: doctors only, and only for their own appointments.
//    Exception: downloading a document is allowed for the patient who owns the appointment, the doctor involved, or an admin.
const doctorGuard = async (req, res, next) => {
  try {
    const r = await currentUser(req);
    if (r.error) return deny(res, r.status, r.error);
    const user = r.user;

    if (req.path === "/getdocumentdownload") {
      const appt = await appointmentSchema.findById(req.query.appointId);
      if (!appt) return deny(res, 404, "Appointment not found");
      if (user.type === "admin" || String(appt.userId) === String(user._id)) return next();
      const doc = await docSchema.findById(appt.doctorId);
      if (doc && String(doc.userId) === String(user._id)) return next();
      return deny(res, 403, "You are not allowed to access this document");
    }

    if (!user.isdoctor) return deny(res, 403, "Only doctors can access this");

    if (req.path === "/handlestatus") {
      const body = req.body || {};
      if (!["approved", "rejected", "completed"].includes(body.status)) return deny(res, 400, "Invalid status");
      const appt = await appointmentSchema.findById(body.appointmentId);
      const doc = appt ? await docSchema.findById(appt.doctorId) : null;
      if (!appt || !doc || String(doc.userId) !== String(user._id)) {
        return deny(res, 403, "This appointment does not belong to you");
      }
      if (appt.status === "cancelled") return deny(res, 400, "This appointment was cancelled by the patient");
      // after the original controller answers successfully, send the confirmation / decline message (email / SMS)
      res.on("finish", () => {
        if (res.statusCode === 200) notifier.statusChanged({ appt, doctor: doc, status: body.status }).catch((e) => console.error(e));
      });
    }

    if (req.path === "/updateprofile") {
      // only profile fields are accepted (a doctor must not approve themselves or change ids)
      const allowed = ["fullName", "email", "phone", "address", "specialization", "experience", "fees", "timings"];
      const b = req.body || {};
      req.body = Object.fromEntries(allowed.filter((k) => b[k] !== undefined).map((k) => [k, b[k]]));
      if (req.body.fees !== undefined && !(Number(req.body.fees) >= 0)) return deny(res, 400, "Fee must be a number of 0 or more");
      if (req.body.experience !== undefined && !(Number(req.body.experience) >= 0)) return deny(res, 400, "Experience must be a number of 0 or more");
      if (req.body.timings !== undefined) {
        const t = req.body.timings;
        const mins = (x) => { const m = /^(\d{1,2}):(\d{2})/.exec(String(x || "")); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
        if (!Array.isArray(t) || t.length !== 2 || mins(t[0]) === null || mins(t[1]) === null || mins(t[1]) <= mins(t[0])) {
          return deny(res, 400, "Working hours are invalid (the end time must be after the start time)");
        }
      }
    }
    next();
  } catch (e) {
    fail(res, e);
  }
};

module.exports = { sanitizeRegister, requireAdmin, doctorGuard };
