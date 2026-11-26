const express = require("express");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const authenticateToken = require("../middleware/authenticateToken");
const db = require("../database/db");

const router = express.Router();

const allowedRoles = ["traveler", "agent"];

function isEmailAlreadyRegistered(email, usersList) {
  return usersList.some((user) => user.email === email);
}

function normalizeEmail(email) {
  return email.trim().toLowerCase();
}

// Test endpoint - returns sanitized users (excluding passwords) in non-production environments
router.get("/register", (req, res) => {
  if (process.env.NODE_ENV === "production") {
    return res.status(404).json({ message: "Not found" });
  }
  const sanitizedUsers = db.getUsers().map(({ password: _password, ...user }) => user);
  res.json(sanitizedUsers);
});

router.post("/register", async (req, res) => {
  try {
    const {
      email,
      password,
      role,
      name,
      surname,
      citizenship,
      chronicDiseases,
    } = req.body;

    if (!email || !password || !name || !surname) {
      return res
        .status(400)
        .json({ message: "Name, surname, email, and password are required" });
    }

    if (typeof password !== "string" || password.length < 8) {
      return res.status(400).json({
        message: "Password must be at least 8 characters long",
      });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const normalizedEmail = normalizeEmail(email);

    if (!emailRegex.test(normalizedEmail)) {
      return res.status(400).json({
        message: "Invalid email address format",
      });
    }

    if (isEmailAlreadyRegistered(normalizedEmail, db.getUsers())) {
      return res.status(409).json({
        message: "the user has already registered",
      });
    }

    if (!allowedRoles.includes(role)) {
      return res.status(400).json({
        message: "Invalid role",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const allUsers = db.getUsers();
    const nextId =
      allUsers.length > 0 ? Math.max(...allUsers.map((u) => u.id)) + 1 : 1;

    const user = {
      id: nextId,
      role,
      name: name.trim(),
      surname: surname.trim(),
      citizenship,
      chronicDiseases,
      email: normalizedEmail,
      password: hashedPassword,
    };

    db.addUser(user);

    return res.status(201).json({
      message: "User registered successfully",
    });
  } catch (e) {
    console.error(e);

    return res.status(500).json({
      message: "Internal server error",
    });
  }
});

router.post("/login", async (req, res) => {
  const normalizedEmail = normalizeEmail(req.body.email);

  try {
    const user = db.findUserByEmail(normalizedEmail);
    if (!user) {
      return res.status(401).json({ message: "invalid email or password" });
    }

    const isPasswordValid = await bcrypt.compare(
      req.body.password,
      user.password,
    );

    if (!isPasswordValid) {
      return res.status(401).json({
        message: "invalid email or password",
      });
    }

    const secret = process.env.ACCESS_TOKEN_SECRET;
    if (!secret) {
      console.error("ACCESS_TOKEN_SECRET environment variable is missing");
      return res.status(500).json({ message: "Server configuration error" });
    }

    const token = jwt.sign(
      {
        id: user.id,
        email: user.email,
        userRole: user.role,
      },
      secret,
      {
        expiresIn: "1h",
      },
    );

    return res.json({
      accessToken: token,
    });
  } catch (error) {
    console.log(error);

    return res.status(500).json({
      message: "Internal server error",
    });
  }
});

router.get("/me", authenticateToken, (req, res) => {
  const user = db.findUserByEmail(req.user.email);
  if (!user) {
    return res.status(404).json({ message: "User not found" });
  }

  const { password: _password, ...sanitizedUser } = user;
  return res.json(sanitizedUser);
});

module.exports = router;
