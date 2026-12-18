// Server entry point with extra security guards.
// Run this INSTEAD of index.js; the original index.js from the training is NOT modified.
// Start with:  npx nodemon server.js     (or: node server.js)
const express = require("express");
const dotenv = require("dotenv");
const cors = require("cors");
dotenv.config();

const connectToDB = require("./config/connectToDB");
const { sanitizeRegister, requireAdmin, doctorGuard } = require("./middlewares/roleGuard");
const { requireUser } = require("./middlewares/userAuth");
const extra = require("./controllers/extraC");
const { startReminderScheduler } = require("./lib/reminders");

const app = express();
app.use(express.json());
app.use(cors());

/////////// guards (installed BEFORE the original routes) ///////////
app.post("/api/user/register", sanitizeRegister);
app.use("/api/admin", requireAdmin);
app.use("/api/doctor", doctorGuard);

// The original booking URL now goes through the same server-side booking rules
// (double-booking, days off, past times). The original controller is simply not reached for this URL.
app.post("/api/user/getappointment", extra.upload.single("image"), requireUser, extra.book);

/////////// original routes from the training ///////////
app.use("/api/user/", require("./routes/userRoutes"));
app.use("/api/admin/", require("./routes/adminRoutes"));
app.use("/api/doctor", require("./routes/doctorRoutes"));

/////////// extra features: booking rules, cancellation, reviews, notes, days off ///////////
app.use("/api", require("./routes/extraRoutes"));

/////////// error handling (must come after all routes) ///////////
app.use((err, req, res, next) => {
  if (err.code === "LIMIT_FILE_SIZE") return res.status(400).json({ message: "The document must be 5 MB or smaller", success: false });
  if (err.status === 400) return res.status(400).json({ message: err.message, success: false });
  if (err.type === "entity.parse.failed") return res.status(400).json({ message: "Invalid JSON", success: false });
  console.error(err);
  res.status(500).json({ message: "Something went wrong", success: false });
});

if (require.main === module) {
  connectToDB();
  startReminderScheduler(); // automatic email / SMS reminders
  const PORT = process.env.PORT || 8001;
  app.listen(PORT, () => console.log(`Server is running on port ${PORT} (with security guards)`));
}

module.exports = app;
