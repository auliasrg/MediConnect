// Small date/time helpers used by the extra features.
const pad = (n) => String(n).padStart(2, "0");

// Today's date as YYYY-MM-DD (server local time)
const localDate = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const isValidDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s)) && !isNaN(new Date(`${s}T00:00:00`));
const isValidTime = (s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(s));

// "09:00:00" or "09:00" -> minutes since midnight
const toMin = (t) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(t || ""));
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

// Working hours ["09:00","17:00"] -> 30-minute slots ["09:00","09:30",...]
const buildSlots = (timings) => {
  const start = toMin(timings && timings[0]);
  const end = toMin(timings && timings[1]);
  if (start === null || end === null || end <= start) return [];
  const out = [];
  for (let m = start; m + 30 <= end; m += 30) out.push(`${pad(Math.floor(m / 60))}:${pad(m % 60)}`);
  return out;
};

module.exports = { pad, localDate, isValidDate, isValidTime, toMin, buildSlots };
