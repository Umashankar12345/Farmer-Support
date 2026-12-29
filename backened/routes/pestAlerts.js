const express = require("express");
const mongoose = require("mongoose");
const router = express.Router();
const PestAlert = require("../models/PestAlert");
const { verifyJWT } = require("../middleware/auth");
const DATA_SOURCE = require("../constants/dataSource");

const ADMIN_ROLES = ["Officer", "Admin", "Expert"];

function requireAdminRole(req, res, next) {
  const role = req.user?.role;
  if (!role || !ADMIN_ROLES.includes(role)) {
    return res.status(403).json({
      success: false,
      error: "Forbidden: Officer, Expert, or Admin role required to manage pest alerts.",
    });
  }
  next();
}

// GET /api/pest-alerts
router.get("/", async (req, res) => {
  try {
    const { region, crops } = req.query;
    const query = { isActive: true };

    if (region && region !== "All States") {
      query.region = String(region).trim();
    }
    if (crops && crops !== "All Crops") {
      query.affectedCrops = { $in: String(crops).split(",").map((c) => c.trim()).filter(Boolean) };
    }

    const alerts = await PestAlert.find(query).sort({ severity: -1, createdAt: -1 });
    res.json({
      success: true,
      dataSource: DATA_SOURCE.DATABASE,
      count: alerts.length,
      alerts,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/pest-alerts (authenticated admin/officer only)
router.post("/", verifyJWT, requireAdminRole, async (req, res) => {
  try {
    const { title, region, severity, description, affectedCrops } = req.body || {};
    if (!title || !String(title).trim() || !region || !String(region).trim()) {
      return res.status(400).json({
        success: false,
        error: "title and region are required.",
      });
    }

    const alert = new PestAlert({
      title: String(title).trim(),
      region: String(region).trim(),
      severity: severity || "Moderate",
      description: description ? String(description).trim() : "",
      affectedCrops: Array.isArray(affectedCrops) ? affectedCrops : [],
    });
    await alert.save();
    res.status(201).json({ success: true, dataSource: DATA_SOURCE.DATABASE, alert });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// DELETE /api/pest-alerts/:id (authenticated admin/officer only)
router.delete("/:id", verifyJWT, requireAdminRole, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, error: "Invalid alert ID." });
    }
    const deleted = await PestAlert.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ success: false, error: "Pest alert not found." });
    }
    res.json({ success: true, deletedId: req.params.id });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
