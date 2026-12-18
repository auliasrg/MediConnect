// Validation / shaping of the patient health profile and of a visit record. NEW file.
const { isValidDate, localDate } = require("./timeHelpers");
const { decrypt } = require("./crypto");

const clean = (v) => String(v === undefined || v === null ? "" : v).trim();

// text field with a maximum length; returns the string or throws an Error with a readable message
const text = (v, max, label) => {
  const s = clean(v);
  if (s.length > max) throw new Error(`${label} must be ${max} characters or fewer`);
  return s;
};

// list of short strings (allergies, conditions, ...)
const list = (v, maxItems, maxLen, label) => {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) throw new Error(`${label} must be a list`);
  const out = [...new Set(v.map(clean).filter(Boolean))];
  if (out.length > maxItems) throw new Error(`${label}: at most ${maxItems} items`);
  out.forEach((s) => { if (s.length > maxLen) throw new Error(`${label}: each item must be ${maxLen} characters or fewer`); });
  return out;
};

const GENDERS = ["", "female", "male", "other"];
const BLOOD = ["", "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

const emptyProfile = () => ({
  dateOfBirth: "", gender: "", bloodType: "", address: "",
  emergencyContact: { name: "", phone: "" }, allergies: [], conditions: [], medications: [], notes: "",
});

// Only these fields are kept; anything else sent by the client is dropped
const parseProfile = (b = {}) => {
  const p = emptyProfile();
  const dob = clean(b.dateOfBirth);
  if (dob) {
    if (!isValidDate(dob) || dob > localDate() || dob < "1900-01-01") throw new Error("Date of birth is not valid");
    p.dateOfBirth = dob;
  }
  const gender = clean(b.gender);
  if (!GENDERS.includes(gender)) throw new Error("Gender is not valid");
  p.gender = gender;
  const blood = clean(b.bloodType);
  if (!BLOOD.includes(blood)) throw new Error("Blood type is not valid");
  p.bloodType = blood;
  p.address = text(b.address, 300, "Address");
  const ec = b.emergencyContact || {};
  p.emergencyContact = { name: text(ec.name, 100, "Emergency contact name"), phone: text(ec.phone, 30, "Emergency contact phone") };
  p.allergies = list(b.allergies, 30, 100, "Allergies");
  p.conditions = list(b.conditions, 30, 100, "Medical conditions");
  p.medications = list(b.medications, 30, 150, "Current medications");
  p.notes = text(b.notes, 1000, "Notes");
  return p;
};

// A visit record written by the doctor after a consultation
const parseVisit = (b = {}) => {
  const v = {
    observations: text(b.observations, 2000, "Observations"),
    diagnosis: text(b.diagnosis, 300, "Diagnosis"),
    prescriptions: [],
    followUp: { recommendation: "", date: "" },
    note: text(b.note, 2000, "Advice / summary"),
  };
  if (b.prescriptions !== undefined && b.prescriptions !== null) {
    if (!Array.isArray(b.prescriptions)) throw new Error("Prescriptions must be a list");
    if (b.prescriptions.length > 15) throw new Error("At most 15 prescribed medications per visit");
    b.prescriptions.forEach((r, i) => {
      const row = {
        medicine: text(r && r.medicine, 100, "Medicine name"),
        dosage: text(r && r.dosage, 100, "Dosage"),
        frequency: text(r && r.frequency, 100, "Frequency"),
        duration: text(r && r.duration, 100, "Duration"),
        instructions: text(r && r.instructions, 300, "Instructions"),
      };
      if (!row.medicine && (row.dosage || row.frequency || row.duration || row.instructions)) throw new Error(`Prescription ${i + 1}: medicine name is required`);
      if (row.medicine) v.prescriptions.push(row);
    });
  }
  const fu = b.followUp || {};
  v.followUp.recommendation = text(fu.recommendation, 1000, "Follow-up recommendation");
  const fd = clean(fu.date);
  if (fd) {
    if (!isValidDate(fd) || fd < localDate()) throw new Error("Follow-up date must be today or later");
    v.followUp.date = fd;
  }
  return v;
};

const isEmptyVisit = (v) => !v.observations && !v.diagnosis && !v.note && v.prescriptions.length === 0 && !v.followUp.recommendation && !v.followUp.date;

// Turn a stored visit record into what the screens need (decrypts it; old plain-text notes still work)
const visitView = (doc) => {
  const base = { observations: "", diagnosis: "", prescriptions: [], followUp: { recommendation: "", date: "" }, note: "" };
  let body = {};
  try {
    body = doc.data ? decrypt(doc.data) : { note: doc.note || "" };
  } catch (e) {
    return { ...base, unreadable: true, updatedAt: doc.updatedAt };
  }
  return { ...base, ...body, updatedAt: doc.updatedAt };
};

module.exports = { emptyProfile, parseProfile, parseVisit, isEmptyVisit, visitView };
