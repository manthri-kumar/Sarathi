const PRODUCTION_API_URL = "https://sarathi-backend-7u0y.onrender.com";
const DEVELOPMENT_API_URL = "http://localhost:5000";

export const getApiUrl = ({
  nodeEnv = process.env.NODE_ENV,
  configuredUrl = process.env.REACT_APP_API_URL,
} = {}) => (configuredUrl || (nodeEnv === "production" ? PRODUCTION_API_URL : DEVELOPMENT_API_URL)).replace(/\/+$/, "");

export const API_URL = getApiUrl();
