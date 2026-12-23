const jwt = require("jsonwebtoken");
const User = require("../models/User");

const protect = async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith("Bearer")
  ) {
    token = req.headers.authorization.split(" ")[1];

    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
      if (!decoded || typeof decoded.id !== "string" || decoded.purpose) {
        return res.status(401).json({ message: "Not authorized" });
      }

      // Tokens issued before sessionVersion existed represent version 0. They
      // must still be checked against the account so password resets revoke
      // those sessions too.
      const tokenVersion = decoded.sv === undefined ? 0 : decoded.sv;
      if (!Number.isInteger(tokenVersion) || tokenVersion < 0) {
        return res.status(401).json({ message: "Not authorized" });
      }

      const user = await User.findById(decoded.id).select("sessionVersion");
      if (!user || (user.sessionVersion || 0) !== tokenVersion) {
        return res.status(401).json({ message: "Session expired" });
      }
      req.user = decoded;
      return next();

    } catch (error) {
      return res.status(401).json({ message: "Not authorized" });
    }
  }

  if (!token) {
    return res.status(401).json({ message: "No token" });
  }
};

module.exports = protect;
