import "./i18n";
import { Component, lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

import AuthPage from "./components/Auth/AuthPage";

import Dashboard from "./pages/Dashboard";
import { ExploreSearchProvider } from "./pages/ExploreSearchContext";
import { LocationProvider } from "./context/LocationContext";
import "./styles/product-polish.css";

import Explore from "./pages/Explore";
import "./styles/premium.css";
const Itinerary = lazy(() => import("./pages/Itinerary"));
const MyTrips = lazy(() => import("./pages/MyTrips"));
const Saved = lazy(() => import("./pages/Saved"));
const Profile = lazy(() => import("./pages/Profile"));
const DayPlanner = lazy(() => import("./pages/DayPlanner"));
const TripPlanner = lazy(() => import("./pages/TripPlanner"));
const TempleExplorer = lazy(() => import("./pages/TempleExplorer"));

const TempleDetailsPage = lazy(() => import("./components/temple/TempleDetailsPage"));


const ProtectedRoute = ({ children }) => {
  const token = localStorage.getItem("token");
  return token ? children : <Navigate to="/" replace />;
};

const PublicRoute = ({ children }) => {
  const token = localStorage.getItem("token");
  if (token) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
};

class RouteBoundary extends Component {
  state={failed:false};
  static getDerivedStateFromError() { return {failed:true}; }
  render(){
    if (!this.state.failed) return this.props.children;
    return <main role="alert" className="page-wait"><div>
      <h1>This page could not load</h1><p>Check your connection and reload to try again.</p>
      <button onClick={()=>window.location.reload()}>Reload page</button>
      <a href="/dashboard">Back to dashboard</a>
    </div></main>;
  }
}

function App() {
  return (
    <BrowserRouter><LocationProvider><ExploreSearchProvider>
        <RouteBoundary><Suspense fallback={<main className="page-wait" role="status">Loading your trip tools…</main>}>
        <Routes>

          {/* Auth */}
          <Route
            path="/"
            element={
              <PublicRoute>
                <AuthPage />
              </PublicRoute>
            }
          />

          {/* Dashboard */}
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <Dashboard />
              </ProtectedRoute>
            }
          />

          {/* Explore */}
          
          <Route
            path="/explore"
            element={
              <ProtectedRoute>
                <Explore />
              </ProtectedRoute>
            }
          />

          {/* Itinerary */}
          <Route
            path="/itinerary"
            element={
              <ProtectedRoute>
                <Itinerary />
              </ProtectedRoute>
            }
          />

          {/* Saved */}
          <Route
            path="/saved"
            element={
              <ProtectedRoute>
                <Saved />
              </ProtectedRoute>
            }
          />

          {/* Profile */}
          <Route
            path="/profile"
            element={
              <ProtectedRoute>
                <Profile />
              </ProtectedRoute>
            }
          />

          {/* Day Planner */}
          <Route
            path="/day-planner"
            element={
              <ProtectedRoute>
                <DayPlanner />
              </ProtectedRoute>
            }
          />

          {/* Trip Planner */}
          <Route
            path="/trip-planner"
            element={
              <ProtectedRoute>
                <TripPlanner />
              </ProtectedRoute>
            }
          />

          {/* My Trips */}
          <Route
            path="/my-trips"
            element={
              <ProtectedRoute>
                <MyTrips />
              </ProtectedRoute>
            }
          />

          {/* Temple Explorer */}
          <Route
            path="/temples"
            element={
              <ProtectedRoute>
                <TempleExplorer />
              </ProtectedRoute>
            }
          />

          {/* Temple Details */}
          <Route
            path="/temples/:placeId"
            element={
              <ProtectedRoute>
                <TempleDetailsPage />
              </ProtectedRoute>
            }
          />

        </Routes>
        </Suspense></RouteBoundary>
    </ExploreSearchProvider></LocationProvider></BrowserRouter>
  );
}

export default App;
