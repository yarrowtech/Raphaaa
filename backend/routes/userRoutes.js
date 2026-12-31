const express = require("express");
const User = require("../models/User");
const jwt = require("jsonwebtoken");
const { protect, roleCheck } = require("../middleware/authMiddleware");
const router = express.Router();
const bcrypt = require("bcryptjs");
const generateOTP = () =>
  Math.floor(100000 + Math.random() * 900000).toString();
const sendSMS = require("../utils/sendSMS");
const { sendMail } = require("../utils/sendMail");
const emailOtps = new Map(); // key: email, val: { otp, expires: Date }
const generateEmailOTP = () => Math.floor(100000 + Math.random() * 900000).toString();
const crypto = require("crypto");
const frontendURL = process.env.FRONTEND_URL || "http://localhost:5173";
// No expiry: token stays valid until the user explicitly logs out.
// (jsonwebtoken rejects an "expiresIn" key whose value is undefined, so the
// key must be omitted entirely rather than set to undefined.)
const getJwtSignOptions = () => ({});
const { getJson, setJson } = require("../utils/redisCache");
const { verifyGoogleToken } = require("../utils/googleToken");

// const ALLOWED_EMAILS = new Set([
//   "test@example.com",
//   "demo@raphaaa.com",
//   // add more...
// ]);

const refuseSwitchedOff = (res, user) =>
  user?.isActive === false && res.status(403).json({ message: "This account is switched off. Please contact the admin." });

// @route POST /api/users/register
// @desc Register a new User
// @access Public
router.post("/register", async (req, res) => {
  const couponCode = `WELCOME${Math.floor(1000 + Math.random() * 9000)}`;
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 10); // Valid for 10 days
  const { name, email, password } = req.body;

  try {
    // Registration logic
    let user = await User.findOne({ email });

    if (user) return res.status(400).json({ message: "User already exists." });

    user = new User({
      name,
      email,
      password,
      coupon: {
        code: couponCode,
        discount: 10,
        expiresAt,
      },
    });
    await user.save();

    // ✅ Send welcome email
    try {
      await sendMail({
        to: user.email,
        subject: "🎉 Welcome to Raphaaa!",
        message: `
      <p>Hi ${user.name},</p>
      <p>Welcome to <strong>Raphaaa</strong>! We're thrilled to have you join our community.</p>
      <p>Start shopping and enjoy your experience!</p>
      <p>Love,<br/>Team Raphaaa</p>
    `,
      });
    } catch (err) {
      console.error("Failed to send welcome email:", err.message);
    }

    // Create JWT Payload
    const payload = { user: { id: user._id, role: user.role } };

    // Sign and return the token along with user data
    jwt.sign(
      payload,
      process.env.JWT_SECRET,
      getJwtSignOptions(),
      (err, token) => {
        if (err) throw err;

        // Send the user and token in response
        res.status(201).json({
          user: {
            _id: user._id,
            name: user.name,
            email: user.email,
            role: user.role,
          },
          token,
        });
      }
    );
  } catch (error) {
    console.log(error);
    res.status(500).send("Internal Server Error");
  }
});

// @route POST /api/user
// @desc Authenticate user
// @access Public
router.post("/prelogin-role", async (req, res) => {
  try {
    const email = String(req.body?.email || "").toLowerCase().trim();
    if (!email) return res.json({ requiresCaptcha: false });

    const user = await User.findOne({ email }).select("role");
    const staffRoles = new Set(["admin", "merchantise", "marketing", "delivery_boy", "fulfillment_executive"]);
    const role = user?.role || "customer";

    // Only say whether a captcha is needed — never reveal the account's role.
    return res.json({ requiresCaptcha: staffRoles.has(role) });
  } catch (error) {
    console.error("prelogin-role error:", error);
    return res.json({ requiresCaptcha: false });
  }
});

// @route POST /api/users/check-email
// @desc Check whether an email is already registered and return the user's name
// @access Public
router.post("/check-email", async (req, res) => {
  try {
    const email = String(req.body?.email || "").toLowerCase().trim();
    if (!email) return res.status(400).json({ message: "Email is required" });

    const user = await User.findOne({ email }).select("name");
    if (!user) return res.json({ exists: false });

    return res.json({ exists: true, name: user.name });
  } catch (error) {
    console.error("check-email error:", error);
    res.status(500).json({ message: "Server error. Please try again." });
  }
});

router.post("/login", async (req, res) => {
  const { email, password } = req.body;
  // The login field accepts either a mobile number (primary) or an email.
  const identifier = String(req.body.identifier ?? email ?? "").trim();

  // ── Validate input ──────────────────────────────────────────────
  if (!identifier || !password) {
    return res.status(400).json({ message: "Email/phone and password are required." });
  }

  try {
    const digits = identifier.replace(/\D/g, "");
    const looksLikePhone = !identifier.includes("@") && digits.length >= 10;

    let user = null;
    if (looksLikePhone) {
      const d10 = digits.slice(-10);
      // Tolerate legacy stored formats (with/without +91 / 0 prefix).
      user = await User.findOne({
        mobile: { $in: [d10, `+91${d10}`, `91${d10}`, `0${d10}`] },
      });
      if (!user) {
        return res.status(400).json({ message: "No account found with this phone number." });
      }
    } else {
      user = await User.findOne({ email: identifier.toLowerCase() });
      if (!user) {
        return res.status(400).json({ message: "No account found with this email." });
      }
    }

    // Check password
    const isMatch = await user.matchPassword(password);
    if (!isMatch) {
      return res.status(400).json({ message: "Incorrect password. Please try again." });
    }

    if (refuseSwitchedOff(res, user)) return;

    // Staff sign-in page only lets staff roles in.
    if (req.body.portal === "staff" && !["admin", "merchantise", "marketing", "fulfillment_executive"].includes(user.role)) {
      return res.status(403).json({ message: "This sign-in is for staff accounts only." });
    }

    // ── Create JWT ────────────────────────────────────────────────
    const payload = { user: { id: user._id, role: user.role } };

    jwt.sign(
      payload,
      process.env.JWT_SECRET,
      getJwtSignOptions(),
      (err, token) => {
        if (err) {
          console.error("JWT sign error:", err);
          return res.status(500).json({ message: "Token generation failed." });
        }

        res.json({
          user: {
            _id:    user._id,
            name:   user.name,
            email:  user.email,
            role:   user.role,
            photo:  user.photo || "",
            mobile: user.mobile || "",
          },
          token,
        });
      }
    );
  } catch (error) {
    console.error("Login route error:", error);
    res.status(500).json({ message: "Server error. Please try again." });
  }
});

// @route POST /api/users/google-login
// @desc Login/Register via Google OAuth
// @access Public
router.post("/google-login", async (req, res) => {
  try {
    // Only Google's signed token proves who this is: never trust a name or
    // email sent by the browser.
    const google = await verifyGoogleToken(req.body?.credential);
    if (!google) {
      return res.status(401).json({
        message: "Google sign-in could not be verified. Please refresh the page and try again.",
      });
    }
    const { name, email, photo } = google;

    let user = await User.findOne({ email });
    if (refuseSwitchedOff(res, user)) return;

    if (!user) {
      // Auto-register if not found
      user = new User({
        name,
        email,
        password: crypto.randomBytes(16).toString("hex"), // Random password
        photo,
        coupon: {
          code: `WELCOME${Math.floor(1000 + Math.random() * 9000)}`,
          discount: 10,
          expiresAt: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
        },
      });
      await user.save();
    } else if (photo && user.photo !== photo) {
      user.photo = photo;
      await user.save();
    }

    const payload = { user: { id: user._id, role: user.role } };

    jwt.sign(
      payload,
      process.env.JWT_SECRET,
      getJwtSignOptions(),
      (err, token) => {
        if (err) throw err;
        res.json({
          user: {
            _id: user._id,
            name: user.name,
            email: user.email,
            role: user.role,
            photo: user.photo || photo || "",
          },
          token,
        });
      }
    );
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Google login failed" });
  }
});

// await sendSMS(mobile, otp); // right before saving user

router.post("/send-otp", async (req, res) => {
  const { userId, mobile } = req.body;

  const otp = generateOTP();
  const expires = new Date(Date.now() + 10 * 60 * 1000); // 10 mins

  const user = await User.findById(userId);
  if (!user) return res.status(404).json({ message: "User not found" });

  try {
    await sendSMS(mobile, otp); // ✅ Moved INSIDE async route
  } catch (error) {
    console.error("SMS sending failed:", error);
    return res.status(500).json({ message: "Failed to send OTP" });
  }

  user.mobile = mobile;
  user.otpCode = otp;
  user.otpExpires = expires;
  await user.save();

  res.json({ message: "OTP sent to mobile" });
});

router.post("/verify-otp", async (req, res) => {
  const { userId, otp } = req.body;

  const user = await User.findById(userId);
  if (!user || !user.otpCode || !user.otpExpires) {
    return res.status(400).json({ message: "Invalid or expired OTP" });
  }

  const now = new Date();
  if (user.otpCode !== otp || now > user.otpExpires) {
    return res.status(400).json({ message: "Incorrect or expired OTP" });
  }

  user.mobileVerified = true;
  user.otpCode = undefined;
  user.otpExpires = undefined;
  await user.save();

  res.json({ message: "Mobile number verified successfully" });
});

// In-memory store for phone-based OTP login/signup (works for numbers with
// no account yet, unlike the mobile-verification flow above which needs an
// existing user). key: 10-digit mobile.
const mobileOtps = new Map(); // { otp, expires }
const verifiedMobiles = new Map(); // mobile -> expiresAt (5 min window to complete signup)

const respondWithAuth = (res, user, status = 200) => {
  if (refuseSwitchedOff(res, user)) return;
  const payload = { user: { id: user._id, role: user.role } };
  jwt.sign(
    payload,
    process.env.JWT_SECRET,
    getJwtSignOptions(),
    (err, token) => {
      if (err) {
        console.error("JWT sign error:", err);
        return res.status(500).json({ message: "Token generation failed." });
      }
      res.status(status).json({
        user: {
          _id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
          photo: user.photo || "",
          mobile: user.mobile || "",
        },
        token,
      });
    }
  );
};

// @route POST /api/users/otp/send
// @desc Send a WhatsApp OTP to a phone number for login or signup
// @access Public
router.post("/otp/send", async (req, res) => {
  const digits = String(req.body.mobile || "").replace(/\D/g, "");
  const d10 = digits.slice(-10);

  if (d10.length !== 10) {
    return res.status(400).json({ message: "Enter a valid 10-digit phone number." });
  }

  try {
    const otp = generateOTP();
    const expires = Date.now() + 10 * 60 * 1000; // 10 mins

    await sendSMS(d10, otp);

    mobileOtps.set(d10, { otp, expires });
    res.json({ message: "OTP sent to WhatsApp" });
  } catch (error) {
    console.error("otp/send error:", error.response?.data || error.message);
    res.status(500).json({ message: "Failed to send OTP" });
  }
});

// @route POST /api/users/otp/verify
// @desc Verify the OTP. Logs the user in if the number already has an
// account, otherwise asks the frontend to collect a name for signup.
// @access Public
router.post("/otp/verify", async (req, res) => {
  const digits = String(req.body.mobile || "").replace(/\D/g, "");
  const d10 = digits.slice(-10);
  const { otp } = req.body;

  const record = mobileOtps.get(d10);
  if (!record || record.otp !== otp || Date.now() > record.expires) {
    return res.status(400).json({ message: "Incorrect or expired OTP" });
  }
  mobileOtps.delete(d10);

  try {
    const user = await User.findOne({
      mobile: { $in: [d10, `+91${d10}`, `91${d10}`, `0${d10}`] },
    });

    if (user) {
      user.mobileVerified = true;
      await user.save();
      return respondWithAuth(res, user);
    }

    // New number — mark it verified for a short window so the frontend can
    // collect a name and finish signup without re-sending the OTP.
    verifiedMobiles.set(d10, Date.now() + 5 * 60 * 1000);
    res.json({ isNewUser: true, message: "New number. Please enter your name to continue." });
  } catch (error) {
    console.error("otp/verify error:", error);
    res.status(500).json({ message: "Server error. Please try again." });
  }
});

// @route POST /api/users/otp/complete-signup
// @desc Create the account for a new, OTP-verified phone number
// @access Public
router.post("/otp/complete-signup", async (req, res) => {
  const digits = String(req.body.mobile || "").replace(/\D/g, "");
  const d10 = digits.slice(-10);
  const name = String(req.body.name || "").trim();

  const verifiedUntil = verifiedMobiles.get(d10);
  if (!verifiedUntil || Date.now() > verifiedUntil) {
    return res.status(400).json({ message: "OTP verification expired. Please verify again." });
  }
  if (!name) {
    return res.status(400).json({ message: "Name is required." });
  }

  try {
    const existing = await User.findOne({
      mobile: { $in: [d10, `+91${d10}`, `91${d10}`, `0${d10}`] },
    });
    if (existing) {
      verifiedMobiles.delete(d10);
      return respondWithAuth(res, existing);
    }

    const user = new User({
      name,
      password: crypto.randomBytes(16).toString("hex"),
      mobile: d10,
      mobileVerified: true,
      coupon: {
        code: `WELCOME${Math.floor(1000 + Math.random() * 9000)}`,
        discount: 10,
        expiresAt: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
      },
    });
    await user.save();
    verifiedMobiles.delete(d10);

    respondWithAuth(res, user, 201);
  } catch (error) {
    console.error("otp/complete-signup error:", error);
    res.status(500).json({ message: "Failed to create account" });
  }
});

// @route GET /api/users/profile
// @desc Get the logged-in user's profile (Protected Route)
// @access Private
router.get("/profile", protect, async (req, res) => {
  // res.json(req.user);
  const user = await User.findById(req.user._id).select("-password");
  if (!user) return res.status(404).json({ message: "User not found" });
  res.json(user);
});

// @route PUT /api/users/profile
// @desc Update user profile (Protected)
// @access Private
router.put("/update-profile", protect, async (req, res) => {
  try {
    // ✅ Enhanced validation
    const { name, password, photo } = req.body;
    const email = String(req.body.email || "").trim().toLowerCase();

    // Name is required; email is optional (phone/OTP accounts may not have one)
    if (!name || !String(name).trim()) {
      return res.status(400).json({ message: "Name is required" });
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ message: "Please enter a valid email address" });
    }

    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    // ✅ Check if email is already taken by another user
    if (email && email !== user.email) {
      const emailExists = await User.findOne({ email, _id: { $ne: user._id } });
      if (emailExists) {
        return res
          .status(400)
          .json({ message: "Email already in use by another user" });
      }
    }

    // Update user fields
    user.name = String(name).trim();
    if (email) user.email = email;
    if (req.body.gender !== undefined) {
      const g = String(req.body.gender || "");
      if (!["Male", "Female", "Other", ""].includes(g)) {
        return res.status(400).json({ message: "Invalid gender" });
      }
      user.gender = g;
    }
    if (req.body.dob !== undefined) {
      if (!req.body.dob) {
        user.dob = null;
      } else {
        const d = new Date(req.body.dob);
        if (isNaN(d) || d > new Date() || d.getFullYear() < 1900) {
          return res.status(400).json({ message: "Please enter a valid date of birth" });
        }
        user.dob = d;
      }
    }
    if (photo) {
      user.photo = photo;
    }

    // ✅ Only update password if provided and not empty
    if (password && password.trim() !== "") {
      user.password = password; // Will be hashed by model pre-save
      user.passwordResetAt = new Date();
      user.passwordResetCount = (user.passwordResetCount || 0) + 1;
    }

    const updatedUser = await user.save();

    // ✅ Enhanced JWT payload and error handling
    const payload = { user: { id: updatedUser._id, role: updatedUser.role } };

    jwt.sign(
      payload,
      process.env.JWT_SECRET,
      getJwtSignOptions(),
      (err, token) => {
        if (err) {
          console.error("JWT Sign Error:", err);
          return res.status(500).json({ message: "Error generating token" });
        }

        res.json({
          user: {
            _id: updatedUser._id,
            name: updatedUser.name,
            email: updatedUser.email,
            role: updatedUser.role,
            photo: updatedUser.photo,
            mobile: updatedUser.mobile,
            mobileVerified: updatedUser.mobileVerified,
            gender: updatedUser.gender,
            dob: updatedUser.dob,
          },
          token,
        });
      }
    );
  } catch (error) {
    console.error("Update profile error:", error);

    // ✅ Enhanced error handling
    if (error.code === 11000) {
      // MongoDB duplicate key error
      return res.status(400).json({ message: "Email already exists" });
    }

    if (error.name === "ValidationError") {
      const messages = Object.values(error.errors).map((err) => err.message);
      return res.status(400).json({ message: messages.join(", ") });
    }

    res.status(500).json({ message: "Internal server error" });
  }
});

// @route   PUT /api/auth/reset-password
// @desc    Reset password using email
// @access  Public
// @route   PUT /api/auth/reset-password
// @desc    Reset password using email (only for customer role)
// @access  Public
// router.put("/reset-password", async (req, res) => {
//   const { email, password, confirmPassword } = req.body;

//   try {
//     // ✅ Validation
//     if (!email || !password || !confirmPassword) {
//       return res.status(400).json({ message: "All fields are required" });
//     }

//     if (password !== confirmPassword) {
//       return res.status(400).json({ message: "Passwords do not match" });
//     }

//     // ✅ Check if user exists
//     const user = await User.findOne({ email });

//     if (!user) {
//       return res.status(404).json({ message: "User not found" });
//     }

//     // ✅ Role restriction
//     if (user.role !== "customer") {
//       return res.status(403).json({ message: "Access denied!!" });
//     }

//     // ✅ Hash and save new password
//     user.password = password; // Automatically hashed in pre-save middleware
//     const updatedUser = await user.save();

//     // ✅ Generate token
//     const payload = { user: { id: updatedUser._id, role: updatedUser.role } };
//     jwt.sign(
//       payload,
//       process.env.JWT_SECRET,
//       { expiresIn: "40h" },
//       (err, token) => {
//         if (err) {
//           console.error("JWT Sign Error:", err);
//           return res.status(500).json({ message: "Error generating token" });
//         }

//         return res.json({
//           message: "Password reset successfully!",
//           user: {
//             _id: updatedUser._id,
//             name: updatedUser.name,
//             email: updatedUser.email,
//             role: updatedUser.role,
//           },
//           token,
//         });
//       }
//     );
//   } catch (error) {
//     console.error("Reset password error:", error);

//     // ✅ Enhanced error handling
//     if (error.code === 11000) {
//       return res.status(400).json({ message: "Duplicate entry" });
//     }

//     if (error.name === "ValidationError") {
//       const messages = Object.values(error.errors).map((err) => err.message);
//       return res.status(400).json({ message: messages.join(", ") });
//     }

//     return res.status(500).json({ message: "Internal server error" });
//   }
// });

// 🟩 Step 1: Send reset link
router.post("/forgot-password", async (req, res) => {
  const { email } = req.body;
  try {
    const user = await User.findOne({ email });
    if (!user)
      return res.status(404).json({ message: "User not found" });

    // generate token
    const token = crypto.randomBytes(32).toString("hex");
    user.resetToken = token;
    user.resetTokenExpire = Date.now() + 5 * 60 * 1000;
    await user.save();

    const resetUrl = `${frontendURL}/reset-password/${token}`;

    // ✅ FIX: make sure to pass "to" in sendMail
    await sendMail({
      to: user.email, // 👈 this is required
      subject: "Password Reset Request",
      message: `
        <h3>Hello ${user.name || ""},</h3>
        <p>You requested a password reset for your Raphaaa account.</p>
        <p>Click below to reset your password (valid for 5 minutes):</p>
        <a href="${resetUrl}" target="_blank" style="color:#0284c7;">${resetUrl}</a>
      `,
    });

    res.json({ message: "Reset link sent to your email" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to send reset link" });
  }
});

// 🟩 Step 2: Reset password
router.put("/reset-password/:token", async (req, res) => {
  const { token } = req.params;
  const { password } = req.body;
  try {
    const user = await User.findOne({
      resetToken: token,
      resetTokenExpire: { $gt: Date.now() },
    });

    if (!user)
      return res.status(400).json({ message: "Invalid or expired token" });

    const hashed = await bcrypt.hash(password, 10);
    user.password = password;
    user.passwordResetAt = new Date();
    user.passwordResetCount = (user.passwordResetCount || 0) + 1;
    user.resetToken = undefined;
    user.resetTokenExpire = undefined;
    await user.save();

    res.json({ message: "Password reset successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to reset password" });
  }
});

// @route GET /api/users/my-coupon
// @desc Get coupon for logged-in user
// @access Private
router.get("/my-coupon", protect, async (req, res) => {
  try {
    const cacheKey = `user:${req.user._id}:my-coupon`;
    const cached = await getJson("users", cacheKey);
    if (cached) return res.json(cached);

    const user = await User.findById(req.user._id).select("coupon");

    if (!user || !user.coupon) {
      return res.status(404).json({ message: "No coupon found" });
    }

    const Order = require("../models/Order");
    const hasAnyOrder = (await Order.countDocuments({ user: req.user._id }).limit(1)) > 0;
    const ordersWithSnapshot = await Order.find({ user: req.user._id })
      .select("couponSnapshot")
      .lean();
    const couponCode = String(user?.coupon?.code || "").trim().toUpperCase();
    const usedFromSnapshot = ordersWithSnapshot.some((o) => {
      const codes = Array.isArray(o?.couponSnapshot?.codes) ? o.couponSnapshot.codes : [];
      const personal = String(o?.couponSnapshot?.personalCouponCode || "").trim().toUpperCase();
      return (
        codes.some((c) => String(c || "").trim().toUpperCase() === couponCode) ||
        personal === couponCode
      );
    });
    // Legacy fallback: old orders may not have couponSnapshot, but welcome coupon is one-time.
    const usedLegacyWelcome = couponCode.startsWith("WELCOME") && hasAnyOrder;
    const used = usedFromSnapshot || usedLegacyWelcome;
    const isExpired = user?.coupon?.expiresAt ? new Date(user.coupon.expiresAt) <= new Date() : true;
    const payload = {
      ...user.coupon.toObject?.() || user.coupon,
      used,
      status: used ? "used" : isExpired ? "expired" : "unused",
    };
    await setJson("users", cacheKey, payload, 30);
    res.json(payload);
  } catch (error) {
    console.error("Coupon fetch failed:", error);
    res.status(500).json({ message: "Server error while fetching coupon" });
  }
});

router.post("/push-subscription", protect, async (req, res) => {
  try {
    const subscription = req.body?.subscription;
    if (!subscription?.endpoint || !subscription?.keys?.auth || !subscription?.keys?.p256dh) {
      return res.status(400).json({ message: "Invalid push subscription" });
    }

    req.user.pushSubscription = {
      endpoint: subscription.endpoint,
      keys: {
        auth: subscription.keys.auth,
        p256dh: subscription.keys.p256dh,
      },
    };

    await req.user.save();
    res.json({ message: "Push subscription saved" });
  } catch (error) {
    console.error("Save push subscription error:", error);
    res.status(500).json({ message: "Failed to save push subscription" });
  }
});

// @route GET /api/users/my-coupons
// @desc Get all coupons for logged-in user with status
// @access Private
router.get("/my-coupons", protect, async (req, res) => {
  try {
    const cacheKey = `user:${req.user._id}:my-coupons`;
    const cached = await getJson("users", cacheKey);
    if (cached) return res.json(cached);

    const Order = require("../models/Order");
    const user = await User.findById(req.user._id).select("coupon");
    const orders = await Order.find({ user: req.user._id }).select("orderId createdAt couponSnapshot").lean();

    const usedCodes = new Set();
    for (const o of orders) {
      const snapCodes = Array.isArray(o?.couponSnapshot?.codes) ? o.couponSnapshot.codes : [];
      snapCodes.forEach((c) => {
        const up = String(c || "").trim().toUpperCase();
        if (up) usedCodes.add(up);
      });
      const personal = String(o?.couponSnapshot?.personalCouponCode || "").trim().toUpperCase();
      if (personal) usedCodes.add(personal);
    }

    const list = [];
    if (user?.coupon?.code) {
      const code = String(user.coupon.code).trim().toUpperCase();
      const isExpired = user?.coupon?.expiresAt ? new Date(user.coupon.expiresAt) <= new Date() : true;
      const hasAnyOrder = orders.length > 0;
      const isUsed = usedCodes.has(code) || (code.startsWith("WELCOME") && hasAnyOrder);
      list.push({
        code,
        discount: Number(user?.coupon?.discount || 0),
        expiresAt: user?.coupon?.expiresAt || null,
        status: isUsed ? "used" : isExpired ? "expired" : "unused",
        source: "welcome",
      });
    }

    // Add any non-welcome coupon codes that were used in orders
    for (const code of usedCodes) {
      if (list.some((c) => c.code === code)) continue;
      const firstUsed = orders.find((o) =>
        (o?.couponSnapshot?.codes || []).some((x) => String(x || "").trim().toUpperCase() === code) ||
        String(o?.couponSnapshot?.personalCouponCode || "").trim().toUpperCase() === code
      );
      list.push({
        code,
        discount: null,
        expiresAt: null,
        status: "used",
        source: "order",
        usedAt: firstUsed?.createdAt || null,
        usedInOrderId: firstUsed?.orderId || null,
      });
    }

    const payload = { coupons: list };
    await setJson("users", cacheKey, payload, 30);
    res.json(payload);
  } catch (error) {
    console.error("Coupon list fetch failed:", error);
    res.status(500).json({ message: "Server error while fetching coupons" });
  }
});

// @route POST /api/users/validate-coupon
// @desc Validate user's coupon
// @access Private
router.post("/validate-coupon", protect, async (req, res) => {
  const { couponCode } = req.body;
  const user = await User.findById(req.user._id);
  const Order = require("../models/Order");
  const hasAnyOrder = (await Order.countDocuments({ user: req.user._id }).limit(1)) > 0;

  if (
    user &&
    user.coupon &&
    user.coupon.code.toUpperCase() === couponCode.toUpperCase() &&
    new Date(user.coupon.expiresAt) > new Date() &&
    !hasAnyOrder
  ) {
    return res.json({ valid: true, discount: user.coupon.discount });
  } else {
    return res
      .status(400)
      .json({ valid: false, message: "Invalid or expired coupon" });
  }
});

// @route GET /api/users/hierarchy
// @desc Get user hierarchy for admin > merchantise > marketing
// @access Public/View Only
router.get("/hierarchy", async (req, res) => {
  try {
    const admins = await User.find({ role: "admin" }).select(
      "name email photo"
    );
    const merchantisers = await User.find({ role: "merchantise" }).select(
      "name email photo"
    );
    const marketing = await User.find({ role: "marketing" }).select(
      "name email photo"
    );

    res.json({
      admin: admins,
      merchantise: merchantisers,
      marketing: marketing,
    });
  } catch (err) {
    console.error("Hierarchy fetch error:", err);
    res.status(500).json({ message: "Failed to fetch hierarchy" });
  }
});

// Admin: reset ANY user's password and email it to them
router.post("/reset-password", protect, roleCheck("admin", "merchantise"), async (req, res) => {
  try {
    const { email, newPassword } = req.body;

    if (!email) {
      return res.status(400).json({ message: "Email is required" });
    }

    // Generate a strong password if admin didn't provide one
    const generated = (() => {
      const chars =
        "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*";
      let out = "";
      for (let i = 0; i < 12; i++) out += chars[Math.floor(Math.random() * chars.length)];
      return out;
    })();

    const finalPass = (newPassword || generated).trim();
    if (finalPass.length < 6) {
      return res
        .status(400)
        .json({ message: "Password must be at least 6 characters" });
    }

    const user = await User.findOne({ email });
    if (!user) return res.status(404).json({ message: "User not found" });
    if (user.role === "fulfillment_executive" && req.user.role !== "admin") {
      return res.status(403).json({ message: "Only an admin can change this account" });
    }

    // Set & save — will be hashed by pre-save hook in User model
    user.password = finalPass;
    user.adminPasswordResetAt = new Date();
    await user.save(); // hashes via userSchema.pre('save') :contentReference[oaicite:7]{index=7}

    // Email the new password
    try {
      await sendMail({
        to: user.email,
        subject: "Your Raphaaa password has been reset",
        message: `
          <p>Hi ${user.name || "there"},</p>
          <p>Your password has been reset by an administrator.</p>
          <p><strong>New Password:</strong> ${finalPass}</p>
          <p>You can sign in and change it from your profile settings.</p>
          <p>– Team Raphaaa</p>
        `,
      }); // uses your nodemailer transport setup :contentReference[oaicite:8]{index=8}
    } catch (mailErr) {
      console.error("Failed to send password mail:", mailErr);
      // Still return success for reset, but inform about email failure
      return res.status(200).json({
        message:
          "Password reset. Failed to send email—please share the new password manually.",
        tempPassword: finalPass,
      });
    }

    return res.status(200).json({
      message: "Password reset and emailed to the user.",
      // (optional) expose tempPassword for admin UI if needed:
      // tempPassword: finalPass,
    });
  } catch (error) {
    console.error("Admin reset password error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
});


// Send 6-digit OTP to email (pre-registration)
router.post("/send-email-otp", async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) return res.status(400).json({ message: "Email is required" });

    // If you want to enforce "hard coded email id" usage:
    // if (ALLOWED_EMAILS.size && !ALLOWED_EMAILS.has(email)) {
    //   return res.status(403).json({ message: "Email not allowed for OTP" });
    // }

    const otp = generateEmailOTP();
    const expires = new Date(Date.now() + 10 * 60 * 1000); // 10 min validity
    emailOtps.set(email, { otp, expires });

    await sendMail({
      to: email,
      subject: "Your Raphaaa verification code",
      message: `
        <p>Use this 6-digit code to verify your email:</p>
        <p style="font-size: 24px; font-weight: bold; letter-spacing: 4px;">${otp}</p>
        <p>This code will expire in 10 minutes.</p>
      `,
    });

    return res.json({ message: "OTP sent to email" });
  } catch (err) {
    console.error("send-email-otp error:", err);
    return res.status(500).json({ message: "Failed to send OTP" });
  }
});

// Verify email OTP (pre-registration)
router.post("/verify-email-otp", async (req, res) => {
  try {
    const { email, otp } = req.body;
    if (!email || !otp) {
      return res.status(400).json({ message: "Email and OTP are required" });
    }

    const record = emailOtps.get(email);
    if (!record) {
      return res.status(400).json({ message: "No OTP found. Please request again." });
    }

    const now = new Date();
    if (record.otp !== otp || now > record.expires) {
      return res.status(400).json({ message: "Incorrect or expired OTP" });
    }

    // success -> clear the OTP so it can't be reused
    emailOtps.delete(email);
    return res.json({ message: "Email verified" });
  } catch (err) {
    console.error("verify-email-otp error:", err);
    return res.status(500).json({ message: "Verification failed" });
  }
});

module.exports = router;
