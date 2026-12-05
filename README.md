# 🌾 Digital Krishi Officer — AI Smart Agriculture Platform

A full-stack smart farming platform built for Indian farmers, featuring live mandi prices, hyperlocal weather & pest alerts, AI crop disease diagnosis, crop recommendations, ROI & yield analytics, and government scheme navigation.

## ✨ Key Features

- **Role-Based Onboarding & Auth**: Welcome portal, Farmer / Visitor / Expert role selection, Email/Password auth, and Google & GitHub quick sign-in/sign-up.
- **Smart Farming Dashboard**: Live location selector (State → District → Tehsil → Village), real-time weather, MSP & mandi tickers, and multilingual support.
- **AI Query & Disease Scanner**: Ask farming questions and analyze crop leaf photos for disease diagnosis and treatment guidance.
- **Alerts & Tools**: Hyperlocal weather forecasting, pest alert feed, and field management.
- **Analytics & Market Explorer**: Live eNAM / Agmarknet mandi rates and market trend analytics.
- **Advanced Agri-Tools**: Crop Recommender, Income / ROI Calculator, NDVI Satellite view, Yield Prediction, Farm Passport, Community Feed, Farmer Onboarding Journey, and Offline Mode.
- **Government Schemes & Support**: PM-KISAN, KCC, state subsidies, and Krishi Officer support console.

## 🛠️ Tech Stack

- **Frontend**: React 18, Vite, React Router, Tailwind CSS, Chart.js / Recharts, Leaflet
- **Backend**: Node.js, Express, MongoDB (Mongoose), JWT Auth, Helmet, Multer, Gemini / Groq AI SDKs

## 🚀 Getting Started

### 1. Install dependencies
```bash
npm run install-all
```

### 2. Configure environment variables
Create `backened/.env` with your `PORT` (e.g. `5001`), `MONGO_URI`, and `JWT_SECRET`.

### 3. Run in development
Start the backend and frontend in separate terminals:
```bash
# Backend (port 5001)
npm --prefix backened start

# Frontend (port 5173)
npm --prefix frontend run dev
```

### 4. Production build
```bash
npm run build
npm start
```
