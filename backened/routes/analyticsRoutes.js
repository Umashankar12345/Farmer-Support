const express = require('express');
const router = express.Router();
const { verifyJWT } = require('../middleware/auth');
const User = require('../models/User');
const Field = require('../models/Field');
const Diagnosis = require('../models/Diagnosis');
const Query = require('../models/Query');
const Expense = require('../models/Expense');
const DATA_SOURCE = require('../constants/dataSource');

router.get('/dashboard', verifyJWT, async (req, res) => {
  try {
    const [totalUsers, totalFields, totalDiagnoses, totalQueries, totalExpenses, queryCategories] =
      await Promise.all([
        User.countDocuments(),
        Field.countDocuments(),
        Diagnosis.countDocuments(),
        Query.countDocuments(),
        Expense.countDocuments(),
        Query.aggregate([
          { $group: { _id: { $ifNull: ['$category', 'General'] }, count: { $sum: 1 } } },
          { $project: { _id: 0, category: '$_id', count: 1 } },
          { $sort: { count: -1 } },
          { $limit: 6 },
        ]),
      ]);

    res.json({
      success: true,
      dataSource: DATA_SOURCE.DATABASE,
      metrics: {
        totalUsers,
        totalFields,
        totalDiagnoses,
        totalQueries,
        totalExpenses,
      },
      queryCategories,
    });
  } catch (err) {
    console.error('[analyticsRoutes] Error:', err.message);
    res.status(500).json({ success: false, error: 'Failed to compute analytics from database' });
  }
});

module.exports = router;
