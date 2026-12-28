// Automatically determine the correct API URL based on environment
let API_URL = import.meta.env.VITE_API_URL || '/api';

const isNativeCapacitor = typeof window !== 'undefined' && (window.location.protocol === 'capacitor:' || window.Capacitor?.isNativePlatform?.());

if (window.location.protocol === 'file:') {
  API_URL = 'http://localhost:5001/api';
} else if (!import.meta.env.VITE_API_URL && (isNativeCapacitor || window.location.hostname.includes('github.io') || window.location.hostname.includes('vercel.app'))) {
  // Fallback for native Capacitor Android or static hosting if no env var is set
  API_URL = 'https://farmer-support-backend.onrender.com/api';
}

export const apiRequest = async (endpoint, method = 'GET', data = null) => {
  const token = localStorage.getItem('token');
  
  const headers = {
    'Content-Type': 'application/json',
  };
  
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  
  const config = {
    method,
    headers,
  };
  
  if (data) {
    config.body = JSON.stringify(data);
  }
  
  try {
    const response = await fetch(`${API_URL}${endpoint}`, config);
    const contentType = response.headers.get('content-type');
    let result;
    
    if (contentType && contentType.includes('application/json')) {
      result = await response.json();
    } else {
      const text = await response.text();
      throw new Error(`Server error: ${response.status}`);
    }
    
    if (!response.ok) {
      const isAuthEndpoint = endpoint.startsWith('/auth/');
      const isAuthPage = window.location.pathname === '/login' || window.location.pathname === '/signup';
      if ((response.status === 401 || response.status === 403) && !isAuthEndpoint && !isAuthPage) {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        localStorage.removeItem('krishi_jwt');
        window.location.href = '/login';
      }
      throw new Error(result.error || result.message || 'Request failed');
    }
    
    return result;
  } catch (error) {
    console.error('API Error:', error);
    if (error.message === 'Failed to fetch' || error.message.includes('NetworkError')) {
      throw new Error('Unable to connect to the server. Please try again later.');
    }
    throw error;
  }
};

export const authAPI = {
  signup: (userData) => apiRequest('/auth/signup', 'POST', userData),
  login: (credentials) => apiRequest('/auth/login', 'POST', credentials),
  sendOTP: (phoneData) => apiRequest('/auth/send-otp', 'POST', phoneData),
  verifyOTP: (otpData) => apiRequest('/auth/verify-otp', 'POST', otpData),
  googleLogin: (data = {}) => apiRequest('/auth/google', 'POST', data),
  githubLogin: (data = {}) => apiRequest('/auth/github', 'POST', data),
};

export const locationAPI = {
  reverseGeocode: (lat, lng) => apiRequest(`/location/reverse?lat=${lat}&lng=${lng}`),
};

export const dashboardAPI = {
  getDashboard: () => apiRequest('/dashboard/data'),
};

export const queryAPI = {
  askAI: (queryData) => apiRequest('/query/ask', 'POST', queryData),
};

export const commentAPI = {
  postComment: (commentData) => apiRequest('/comments', 'POST', commentData),
  getComments: () => apiRequest('/comments', 'GET'),
};

export const visitorAPI = {
  getVisitors: () => apiRequest('/visitors', 'GET'),
};

export const weatherAPI = {
  getForecast: (cropStage) => apiRequest(`/weather${cropStage ? `?cropStage=${cropStage}` : ''}`),
};

export const pestAPI = {
  getAlerts: (region, crops) => {
    const params = new URLSearchParams();
    if (region && region !== "All States") params.append("region", region);
    if (crops && crops !== "All Crops") params.append("crops", crops);
    return apiRequest(`/pest-alerts?${params.toString()}`);
  }
};

export const portfolioAPI = {
  getPortfolio: () => apiRequest('/portfolio', 'GET'),
  logAction: (fieldId, actionData) => apiRequest(`/portfolio/${fieldId}/action`, 'POST', actionData),
  updateTask: (fieldId, taskId, statusData) => apiRequest(`/portfolio/${fieldId}/task/${taskId}`, 'PUT', statusData),
};