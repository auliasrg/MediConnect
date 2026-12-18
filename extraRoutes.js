// Routes for the extra features, mounted at /api by server.js. NEW file.
const express = require("express");
const { requireUser } = require("../middlewares/userAuth");
const c = require("../controllers/extraC");
const h = require("../controllers/healthC");

const router = express.Router();
router.use(requireUser);

// availability, booking, cancellation
router.get("/appointments/availability", c.availability);
router.post("/appointments/book", c.upload.single("image"), c.book);
router.post("/appointments/:id/cancel", c.cancel);

// reviews
router.post("/reviews", c.createReview);
router.get("/reviews/summary", c.ratingSummary);
router.get("/reviews/doctor/:doctorId", c.doctorReviews);

// visit records (doctor) and patient records
router.put("/notes/:appointmentId", h.saveVisit);
router.get("/patients/:userId/record", h.patientRecord);

// patient health profile + reminder preferences
router.get("/patient/profile", h.getMyProfile);
router.put("/patient/profile", h.saveMyProfile);

// message log (emails / SMS)
router.get("/messages/mine", h.messagesMine);
router.get("/admin/messages", h.adminMessages); // protected by the admin guard in server.js

// data for the screens
router.get("/extras/patient", c.patientExtras);
router.get("/extras/doctor", c.doctorExtras);

// doctor days off
router.get("/daysoff/mine", c.myDaysOff);
router.post("/daysoff", c.addDayOff);
router.delete("/daysoff/:id", c.removeDayOff);

module.exports = router;
