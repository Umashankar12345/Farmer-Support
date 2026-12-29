import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import Dashboard from './pages/Dashboard/Dashboard';
import AIQuery from './pages/Query/AIQuery';
import FarmingPortfolio from './components/FarmingPortfolio';
import MarketExplorer from './components/MarketExplorer';
import WeatherForecasting from './components/WeatherForecasting';
import SchemesPage from './pages/Schemes/SchemesPage';
import Analytics from './pages/Analytics/Analytics';
import SupportPage from './pages/Support/SupportPage';
import PestAlertPage from './pages/Pest/PestAlertPage';
import Login from './pages/Auth/Login';
import Signup from './pages/Auth/Signup';
import AdminDashboard from './pages/Admin/AdminDashboard';
import Navbar from './components/Layout/Navbar';
import Sidebar from './components/Layout/Sidebar';
import PerformanceTicker from './pages/Dashboard/components/PerformanceTicker';
import GenericPlaceholder from './pages/Placeholder/GenericPlaceholder';

// New Features
import CropRecommender from './pages/Features/CropRecommender';
import ROICalculator from './pages/Features/ROICalculator';
import NDVISatellite from './pages/Features/NDVISatellite';
import YieldPrediction from './pages/Features/YieldPrediction';
import CommunityFeed from './pages/Features/CommunityFeed';
import FarmPassport from './pages/Features/FarmPassport';
import OnboardingJourney from './pages/Features/OnboardingJourney';
import OfflineMode from './pages/Features/OfflineMode';
import DiseaseDetectorPage from './pages/Disease/DiseaseDetectorPage';
import FarmDashboard from './pages/MyFarm/FarmDashboard';
import ExpenseTracker from './pages/MyFarm/components/ExpenseTracker';
import MarketAdvisorPrototype from './pages/Features/MarketAdvisorPrototype';
import WelcomePage from './pages/Welcome/WelcomePage';
import RoleSelectionPage from './pages/Welcome/RoleSelectionPage';

const getCurrentRole = () => {
  try {
    const user = JSON.parse(localStorage.getItem('user') || '{}');
    return user.role || localStorage.getItem('user_role') || 'Farmer';
  } catch {
    return 'Farmer';
  }
};

const ProtectedRoute = ({ children, allowedRoles = null }) => {
  const token = localStorage.getItem('token');
  const isGuest = localStorage.getItem('guest_mode') === 'true';
  if (!token && !isGuest) return <Navigate to="/welcome" />;
  if (allowedRoles && !allowedRoles.includes(getCurrentRole())) {
    return <Navigate to="/" replace />;
  }
  return (
    <div className="saas-shell">
      <Navbar />
      <div className="saas-body">
        <Sidebar />
        <main className="saas-main">
          {children}
        </main>
      </div>
      <PerformanceTicker />
    </div>
  );
};

function App() {
  return (
    <Router future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/welcome" element={<WelcomePage />} />
        <Route path="/are-you-a-farmer" element={<RoleSelectionPage />} />
        <Route path="/role-select" element={<RoleSelectionPage />} />
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        
        <Route path="/" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
        <Route path="/query" element={<ProtectedRoute><AIQuery /></ProtectedRoute>} />
        <Route path="/farms" element={<ProtectedRoute><FarmingPortfolio /></ProtectedRoute>} />
        <Route path="/farms/:id" element={<ProtectedRoute><FarmDashboard /></ProtectedRoute>} />
        <Route path="/weather" element={<ProtectedRoute><WeatherForecasting /></ProtectedRoute>} />
        <Route path="/schemes" element={<ProtectedRoute><SchemesPage /></ProtectedRoute>} />
        <Route path="/analytics" element={<ProtectedRoute><Analytics /></ProtectedRoute>} />
        <Route path="/market-explorer" element={<ProtectedRoute><MarketExplorer /></ProtectedRoute>} />
        
        {/* Advanced Features */}
        <Route path="/prototype" element={<ProtectedRoute><MarketAdvisorPrototype /></ProtectedRoute>} />
        <Route path="/crop-rec" element={<ProtectedRoute><CropRecommender /></ProtectedRoute>} />
        <Route path="/roi" element={<ProtectedRoute><ROICalculator /></ProtectedRoute>} />
        <Route path="/ndvi" element={<ProtectedRoute><NDVISatellite /></ProtectedRoute>} />
        <Route path="/yield" element={<ProtectedRoute><YieldPrediction /></ProtectedRoute>} />
        <Route path="/community" element={<ProtectedRoute><CommunityFeed /></ProtectedRoute>} />
        <Route path="/passport" element={<ProtectedRoute><FarmPassport /></ProtectedRoute>} />
        <Route path="/onboard" element={<ProtectedRoute><OnboardingJourney /></ProtectedRoute>} />
        <Route path="/offline" element={<ProtectedRoute><OfflineMode /></ProtectedRoute>} />
        <Route path="/pest" element={<ProtectedRoute><PestAlertPage /></ProtectedRoute>} />
        <Route path="/disease" element={<ProtectedRoute><DiseaseDetectorPage /></ProtectedRoute>} />
        <Route path="/support" element={<ProtectedRoute><SupportPage /></ProtectedRoute>} />
        <Route path="/expenses" element={<ProtectedRoute><div className="max-w-5xl mx-auto p-4 sm:p-6"><ExpenseTracker /></div></ProtectedRoute>} />
        <Route path="/admin" element={<ProtectedRoute allowedRoles={['Officer', 'Admin', 'Expert']}><AdminDashboard /></ProtectedRoute>} />

        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </Router>
  );
}

export default App;