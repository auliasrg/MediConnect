// Sends confirmation / reminder messages by email and SMS. NEW file.
//
// Email: real delivery through SMTP when SMTP_HOST is set in .env (needs the "nodemailer" package).
// SMS:   real delivery through Twilio when TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM are set.
// If a provider is NOT configured the message is only printed in the console and saved in the message log
// with mode "simulated", so the whole flow can be demonstrated without any paid account.
//
// Messages only contain appointment details (never medical information).
const userSchema = require("../schemas/userModel");
const profileSchema = require("../schemas/patientProfileModel");
const messageLogSchema = require("../schemas/messageLogModel");

const emailMode = () => (process.env.SMTP_HOST ? "smtp" : "console");
const smsMode = () => (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM ? "twilio" : "console");
const config = () => ({ email: emailMode(), sms: smsMode() });

// "0812 3456 789" -> "+628123456789" (Twilio needs the international format)
const toE164 = (phone) => {
  const digits = String(phone || "").replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) return digits;
  const cc = process.env.SMS_DEFAULT_COUNTRY_CODE || "+62";
  return digits.startsWith("0") ? cc + digits.slice(1) : cc + digits;
};

let transporter = null;
async function sendEmail(to, subject, body) {
  if (emailMode() === "console") return "simulated";
  const nodemailer = require("nodemailer");
  transporter =
    transporter ||
    nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 587,
      secure: process.env.SMTP_SECURE === "true",
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
      // only for local test mail servers (MailHog etc.) that use a self-signed certificate
      tls: { rejectUnauthorized: process.env.SMTP_ALLOW_SELF_SIGNED !== "true" },
    });
  await transporter.sendMail({ from: process.env.MAIL_FROM || process.env.SMTP_USER || "MediConnect <no-reply@mediconnect.local>", to, subject, text: body });
  return "sent";
}

async function sendSms(to, body) {
  if (smsMode() === "console") return "simulated";
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const base = process.env.TWILIO_API_BASE || "https://api.twilio.com";
  const res = await fetch(`${base}/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: "POST",
    headers: {
      Authorization: "Basic " + Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString("base64"),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ To: to, From: process.env.TWILIO_FROM, Body: body }),
  });
  if (!res.ok) throw new Error(`SMS provider answered ${res.status}`);
  return "sent";
}

// The patient decides which channels to use (profile page). Default: email on, SMS off.
async function channelsFor(userId) {
  const p = await profileSchema.findOne({ userId }).select("reminders");
  return { email: p?.reminders?.email ?? true, sms: p?.reminders?.sms ?? false };
}

// user: the recipient (mongoose doc). inApp: optional text also shown in the app's notification list.
async function send({ user, subject, body, inApp }) {
  const want = await channelsFor(user._id);
  const jobs = [];
  if (want.email && user.email) jobs.push(["email", user.email]);
  if (want.sms && user.phone) jobs.push(["sms", toE164(user.phone)]);

  for (const [channel, to] of jobs) {
    let mode;
    let error = "";
    try {
      mode = channel === "email" ? await sendEmail(to, subject, body) : await sendSms(to, `${subject}: ${body}`.slice(0, 300));
      if (mode === "simulated") console.log(`[message simulated][${channel}] to=${to} | ${subject}`);
    } catch (e) {
      mode = "failed";
      error = String(e.message || e).slice(0, 300);
      console.error(`[message failed][${channel}]`, error);
    }
    await messageLogSchema.create({ userId: user._id, channel, to, subject, body, mode, error }).catch((e) => console.error(e));
  }
  if (inApp) await userSchema.updateOne({ _id: user._id }, { $push: { notification: { type: "reminder", message: inApp } } }).catch(() => {});
}

/* ---------- message templates ---------- */
const when = (appt) => String(appt.date); // "YYYY-MM-DD HH:mm"
const place = (d) => [d.address, d.phone && `phone ${d.phone}`].filter(Boolean).join(", ");

exports.appointmentRequested = async ({ patient, doctor, appt }) =>
  send({
    user: patient,
    subject: "Appointment request received",
    body: `Hi ${patient.fullName}, we received your request for an appointment with Dr. ${doctor.fullName} on ${when(appt)}. You will be notified as soon as the doctor responds.`,
  });

exports.statusChanged = async ({ appt, doctor, status }) => {
  if (!["approved", "rejected"].includes(status)) return;
  const patient = await userSchema.findById(appt.userId);
  if (!patient) return;
  if (status === "approved") {
    return send({
      user: patient,
      subject: "Appointment confirmed",
      body: `Hi ${patient.fullName}, your appointment with Dr. ${doctor.fullName} is confirmed for ${when(appt)}. Location: ${place(doctor)}. Please arrive 10 minutes early.`,
    });
  }
  return send({
    user: patient,
    subject: "Appointment declined",
    body: `Hi ${patient.fullName}, unfortunately Dr. ${doctor.fullName} cannot take your appointment on ${when(appt)}. Please choose another time in MediConnect.`,
  });
};

exports.reminder = async ({ patient, appt, doctor, kind }) => {
  const soon = kind === "2h" ? "in about 2 hours" : "within the next 24 hours";
  const text = `Reminder: your appointment with Dr. ${doctor.fullName} is ${soon}, at ${when(appt)}. Location: ${place(doctor)}.`;
  return send({ user: patient, subject: "Appointment reminder", body: `Hi ${patient.fullName}. ${text}`, inApp: text });
};

exports.config = config;
exports.toE164 = toE164;
