// Sends appointment reminders automatically. NEW file.
// Every minute the server looks for APPROVED appointments in the next 24 hours:
//   more than 2 hours away  -> the "24h" reminder
//   within 2 hours          -> the "2h" reminder
// Each reminder is sent once (the reminderLogs collection remembers it).
const appointmentSchema = require("../schemas/appointmentModel");
const userSchema = require("../schemas/userModel");
const docSchema = require("../schemas/docModel");
const reminderLogSchema = require("../schemas/reminderLogModel");
const notifier = require("./notifier");
const { pad } = require("./timeHelpers");

const stamp = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;

async function runOnce(now = new Date()) {
  const upper = new Date(now.getTime() + 25 * 60 * 60 * 1000);
  // appointment dates look like "2026-12-20 09:30", so plain string comparison works
  const appts = await appointmentSchema.find({ status: "approved", date: { $gte: stamp(now), $lte: stamp(upper) } });
  let sent = 0;
  for (const appt of appts) {
    const minutes = (new Date(String(appt.date).replace(" ", "T") + ":00") - now) / 60000;
    if (!(minutes > 0)) continue;
    const kind = minutes <= 120 ? "2h" : minutes <= 24 * 60 ? "24h" : null;
    if (!kind) continue;
    try {
      await reminderLogSchema.create({ appointmentId: appt._id, kind }); // claims the reminder; a duplicate means "already sent"
    } catch (e) {
      if (e.code === 11000) continue;
      throw e;
    }
    const [patient, doctor] = await Promise.all([userSchema.findById(appt.userId), docSchema.findById(appt.doctorId)]);
    if (!patient || !doctor) continue;
    await notifier.reminder({ patient, appt, doctor, kind });
    sent++;
  }
  return sent;
}

function startReminderScheduler() {
  const tick = () => runOnce().catch((e) => console.error("[reminders]", e.message));
  setTimeout(tick, 5000).unref();
  setInterval(tick, 60 * 1000).unref();
  console.log("Reminder scheduler started (checks every minute)");
}

module.exports = { runOnce, startReminderScheduler };
