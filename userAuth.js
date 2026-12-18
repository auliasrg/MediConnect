// Authentication for the extra routes. NEW file; the original authMiddleware is not used or changed.
const jwt = require("jsonwebtoken");
const userSchema = require("../schemas/userModel");

const deny = (res, status, message) => res.status(status).send({ success: false, message });

const requireUser = async (req, res, next) => {
  try {
    const header = req.headers["authorization"];
    if (!header) return deny(res, 401, "Authorization header missing");
    let decoded;
    try {
      decoded = jwt.verify(header.split(" ")[1], process.env.JWT_KEY);
    } catch (e) {
      return deny(res, 401, "Token is not valid");
    }
    const user = await userSchema.findById(decoded.id);
    if (!user) return deny(res, 401, "User not found");
    req.user = user;
    next();
  } catch (e) {
    console.error(e);
    deny(res, 500, "Internal server error");
  }
};

module.exports = { requireUser };
