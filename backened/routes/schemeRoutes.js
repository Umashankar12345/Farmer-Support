const express = require('express');
const router = express.Router();
const { verifyJWT } = require('../middleware/auth');

const OFFICIAL_SCHEMES = [
  {
    id: 'PMK-01',
    name: 'PM-KISAN (Pradhan Mantri Kisan Samman Nidhi)',
    category: 'Income Support',
    benefits: '₹6,000 per year in three equal installments of ₹2,000 via Direct Benefit Transfer (DBT).',
    eligibilityCriteria: 'Landholding farmer families with cultivable land (subject to exclusion criteria for institutional landholders and income tax payers).',
    requiredDocuments: ['Aadhaar Card', 'Land Ownership Records (Khatauni/Jamabandi)', 'Bank Account linked with Aadhaar (DBT enabled)'],
    applicationProcess: 'Register online on pmkisan.gov.in (New Farmer Registration) or through your nearest CSC / State Agriculture Nodal Officer, followed by e-KYC.',
    officialSourceUrl: 'https://pmkisan.gov.in',
    lastVerifiedDate: '2026-12-01',
  },
  {
    id: 'PMFBY-02',
    name: 'Pradhan Mantri Fasal Bima Yojana (PMFBY)',
    category: 'Crop Insurance',
    benefits: 'Comprehensive crop insurance against natural calamities, pests, and post-harvest losses. Farmer premium share is up to 2% (Kharif), 1.5% (Rabi), and 5% (horticultural/commercial crops).',
    eligibilityCriteria: 'All farmers including sharecroppers and tenant farmers growing notified crops in notified areas.',
    requiredDocuments: ['Aadhaar Card', 'Bank Passbook', 'Land Record / Sowing Certificate', 'Tenancy Agreement (if tenant farmer)'],
    applicationProcess: 'Apply via pmfby.gov.in, nearest CSC, or bank branch before the seasonal cut-off date.',
    officialSourceUrl: 'https://pmfby.gov.in',
    lastVerifiedDate: '2026-12-01',
  },
  {
    id: 'SHC-03',
    name: 'Soil Health Card Scheme',
    category: 'Soil & Advisory',
    benefits: 'Free soil sampling and lab testing across 12 nutrient parameters with crop-wise fertilizer recommendations.',
    eligibilityCriteria: 'All farmers across India.',
    requiredDocuments: ['Aadhaar Card', 'Farm Plot / Khasra Details'],
    applicationProcess: 'Contact your local Krishi Vigyan Kendra (KVK) or State Agriculture Department soil testing lab, or view cards at soilhealth.dac.gov.in.',
    officialSourceUrl: 'https://soilhealth.dac.gov.in',
    lastVerifiedDate: '2026-12-01',
  },
  {
    id: 'PMKSY-04',
    name: 'PM Krishi Sinchai Yojana (Per Drop More Crop)',
    category: 'Irrigation',
    benefits: 'Financial assistance/subsidy for micro-irrigation (drip and sprinkler systems) as per state norms.',
    eligibilityCriteria: 'Farmers with cultivable land and valid water source; subsidy percentage varies by state and farmer category.',
    requiredDocuments: ['Aadhaar Card', 'Land Record', 'Bank Passbook', 'Micro-irrigation vendor quotation'],
    applicationProcess: 'Apply through your State Agriculture / Horticulture portal or District Agriculture Office.',
    officialSourceUrl: 'https://pmksy.gov.in',
    lastVerifiedDate: '2026-12-01',
  },
  {
    id: 'KCC-05',
    name: 'Kisan Credit Card (KCC)',
    category: 'Credit',
    benefits: 'Short-term working capital credit for crop cultivation, post-harvest expenses, and allied activities at subsidized interest rates.',
    eligibilityCriteria: 'Owner cultivators, tenant farmers, oral lessees, and SHGs/JLGs involved in agriculture or allied sectors.',
    requiredDocuments: ['Aadhaar / PAN / Voter ID', 'Landholding documents', 'Passport-size photos'],
    applicationProcess: 'Apply at any commercial, regional rural, or cooperative bank, or via PM-KISAN KCC form.',
    officialSourceUrl: 'https://www.myscheme.gov.in',
    lastVerifiedDate: '2026-12-01',
  },
];

router.get('/', verifyJWT, async (req, res) => {
  res.json({
    success: true,
    dataSource: 'STATIC_REFERENCE',
    disclaimer: 'Curated reference data from official government portals. Verify final deadlines on official portals.',
    schemes: OFFICIAL_SCHEMES,
    enrolled: OFFICIAL_SCHEMES.slice(0, 1).map((s) => ({
      id: s.id,
      name: s.name,
      benefit: s.benefits,
      status: 'Active',
      officialSourceUrl: s.officialSourceUrl,
      lastVerifiedDate: s.lastVerifiedDate,
    })),
    available: OFFICIAL_SCHEMES.slice(1).map((s) => ({
      id: s.id,
      name: s.name,
      benefit: s.benefits,
      eligibility: s.eligibilityCriteria,
      requiredDocuments: s.requiredDocuments,
      applicationProcess: s.applicationProcess,
      officialSourceUrl: s.officialSourceUrl,
      lastVerifiedDate: s.lastVerifiedDate,
    })),
  });
});

module.exports = router;
