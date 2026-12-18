// Encryption of medical data at rest (AES-256-GCM). NEW file.
// The key comes from DATA_KEY in .env. If it is missing, a key derived from JWT_KEY is used (with a warning).
const crypto = require("crypto");

let cachedKey = null;
const getKey = () => {
  if (cachedKey) return cachedKey;
  const secret = process.env.DATA_KEY || process.env.JWT_KEY;
  if (!secret) throw new Error("DATA_KEY (or JWT_KEY) is not set");
  if (!process.env.DATA_KEY) {
    console.warn("[security] DATA_KEY is not set in .env, so a key derived from JWT_KEY is used. Set DATA_KEY so stored medical data stays readable if JWT_KEY changes.");
  }
  cachedKey = crypto.scryptSync(String(secret), "mediconnect-medical-data", 32);
  return cachedKey;
};

// object -> "v1:iv:authTag:ciphertext" (all base64). A fresh random IV is used every time.
const encrypt = (obj) => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getKey(), iv);
  const enc = Buffer.concat([cipher.update(JSON.stringify(obj), "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64"), cipher.getAuthTag().toString("base64"), enc.toString("base64")].join(":");
};

const decrypt = (text) => {
  const [version, iv, tag, enc] = String(text).split(":");
  if (version !== "v1") throw new Error("Unknown encryption format");
  const decipher = crypto.createDecipheriv("aes-256-gcm", getKey(), Buffer.from(iv, "base64"));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  return JSON.parse(Buffer.concat([decipher.update(Buffer.from(enc, "base64")), decipher.final()]).toString("utf8"));
};

module.exports = { encrypt, decrypt };
