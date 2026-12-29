const mongoose = require('mongoose');
const HarvestLog = require('../models/HarvestLog');

// Reference district average yield baselines (Tonnes/Hectare)
const DISTRICT_AVG_YIELD = {
  Wheat: 3.5,
  Mustard: 1.8,
  Millet: 2.1,
  Rice: 4.0,
  Default: 3.0,
};

exports.addHarvestLog = async (req, res) => {
  try {
    const { userId, cropName, seasonYear, yieldAmount, area, soilPH, rainfallMM } = req.body || {};
    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ success: false, error: 'Valid MongoDB userId is required' });
    }
    if (!cropName || !seasonYear || !yieldAmount || !area) {
      return res.status(400).json({ success: false, error: 'cropName, seasonYear, yieldAmount, and area are required' });
    }

    const newLog = new HarvestLog({
      userId,
      cropName,
      seasonYear,
      yieldAmount: Number(yieldAmount),
      area: Number(area),
      soilPH: soilPH ? Number(soilPH) : undefined,
      rainfallMM: rainfallMM ? Number(rainfallMM) : undefined,
    });

    await newLog.save();
    res.status(201).json({ success: true, dataSource: 'DATABASE', data: newLog });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.getPrediction = async (req, res) => {
  try {
    const { userId, cropName = 'Wheat', area = 2.0 } = req.query;
    const numericArea = Number(area);
    if (!Number.isFinite(numericArea) || numericArea <= 0) {
      return res.status(400).json({ success: false, error: 'area must be a positive number' });
    }

    const districtAvgPerHa = DISTRICT_AVG_YIELD[cropName] || DISTRICT_AVG_YIELD.Default;
    const districtAvgTotal = Number((districtAvgPerHa * numericArea).toFixed(2));

    const historicalLogs =
      userId && mongoose.Types.ObjectId.isValid(userId)
        ? await HarvestLog.find({ userId, cropName }).sort({ seasonYear: 1 })
        : [];

    if (historicalLogs.length === 0) {
      return res.status(200).json({
        success: true,
        dataSource: 'STATIC_REFERENCE',
        predictionType: 'DISTRICT_STATISTICAL_BASELINE',
        farmerPredictionAvailable: false,
        estimationMethod: 'District-level reference average (no farmer-specific HarvestLog records found)',
        confidenceLimitation:
          'This is a regional statistical baseline, NOT a farmer-specific yield prediction. Log past harvests to enable personalized estimates.',
        data: {
          cropName,
          area: numericArea,
          predictedTotalYield: null,
          predictedYieldPerHa: null,
          districtAvgPerHa,
          districtAvgTotal,
          historicalLogs: [],
        },
      });
    }

    let totalYield = 0;
    let totalArea = 0;
    historicalLogs.forEach((log) => {
      totalYield += Number(log.yieldAmount || 0);
      totalArea += Number(log.area || 0);
    });

    const historicalAvgPerHa = totalArea > 0 ? totalYield / totalArea : districtAvgPerHa;
    const predictedYieldPerHa = Number((historicalAvgPerHa * 0.7 + districtAvgPerHa * 0.3).toFixed(2));
    const predictedTotalYield = Number((predictedYieldPerHa * numericArea).toFixed(2));

    return res.status(200).json({
      success: true,
      dataSource: 'DATABASE',
      predictionType: 'FARMER_HISTORICAL_MODEL',
      farmerPredictionAvailable: true,
      estimationMethod: `Weighted average (70% farmer HarvestLog across ${historicalLogs.length} season(s), 30% district reference)`,
      confidenceLimitation: 'Based on self-reported harvest logs; does not incorporate live weather or soil-lab anomalies.',
      data: {
        cropName,
        area: numericArea,
        predictedTotalYield,
        predictedYieldPerHa,
        districtAvgPerHa,
        districtAvgTotal,
        historicalLogs,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
