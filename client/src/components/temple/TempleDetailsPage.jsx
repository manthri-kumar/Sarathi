import { useTranslation as useUiTranslation } from "react-i18next";
import React, { useState, useEffect, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import axios from "axios";
import Sidebar from "../Sidebar/Sidebar";
import OverviewTab from "./tabs/OverviewTab";
import HeritagePanel from "./HeritagePanel";
import VideosTab from "./tabs/VideosTab";
import TravelGuideTab from "./tabs/TravelGuideTab";
import ChatPanel from "../ChatPanel/ChatPanel";
import { API_URL } from "../../config";
import "./TempleDetails.css";

const API_BASE = API_URL;

const TABS = [
  { id: "overview",  label: "Overview",     icon: "🛕" },
  { id: "history",   label: "History",      icon: "📜" },
  { id: "rituals",   label: "Rituals",      icon: "🪔" },
  { id: "festivals", label: "Festivals",    icon: "🎊" },
  { id: "videos",    label: "Videos",       icon: "▶️"  },
  { id: "travel",    label: "Travel Guide", icon: "🗺️" },
];

/* ─── Error Boundary ──────────────────────────────── */
class ErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { hasError: false, error: null }; }
  static getDerivedStateFromError(error) { return { hasError: true, error }; }
  render() {
    if (this.state.hasError) return (
      <div style={{ color:"#ff6b6b", padding:"40px", background:"#050f0a", minHeight:"100vh", fontFamily:"monospace" }}>
        <h2>This temple could not be displayed. Please try again.</h2>
        <button onClick={() => window.history.back()} style={{ marginTop:20, padding:"10px 20px", background:"#22c55e", border:"none", borderRadius:8, cursor:"pointer", color:"#fff" }}>← Go Back</button>
      </div>
    );
    return this.props.children;
  }
}

export default function TempleDetailsPage() {
  const { placeId } = useParams();
  return (
    <ErrorBoundary>
      <TempleDetailsPageInner key={placeId} />
    </ErrorBoundary>
  );
}

function TempleDetailsPageInner() {
  const { t: ui } = useUiTranslation();
  const { placeId } = useParams();
  const navigate    = useNavigate();

  const [activeTab,        setActiveTab]        = useState("overview");
  const [googleData,       setGoogleData]       = useState(null);
  const [enriched,         setEnriched]         = useState(null);
  const [enrichError,      setEnrichError]      = useState(false);
  const [videos,           setVideos]           = useState([]);
  const [nearbyServices,   setNearbyServices]   = useState(null);
  const [loadingGoogle,    setLoadingGoogle]    = useState(true);
  const [loadingEnriched,  setLoadingEnriched]  = useState(false);
  const [loadingVideos,    setLoadingVideos]    = useState(false);
  const [loadingServices,  setLoadingServices]  = useState(false);
  const [showChat,         setShowChat]         = useState(false);
  const [error,            setError]            = useState(null);

  /* ── 1. Google Places details (temple source of truth) ──────── */
  useEffect(() => {
    if (!placeId) return;
    setLoadingGoogle(true);
    setError(null);

    axios.get(`${API_BASE}/api/temples/details/${placeId}`)
      .then(res => {

        setGoogleData(res.data.temple);
      })
      .catch(e => {

        setError("templeDetailsUnavailable");
      })
      .finally(() => setLoadingGoogle(false));
  }, [placeId]);

  /* ── 2. Enriched — TEMPLE coords only, never browser location ── */
  useEffect(() => {
    if (!googleData?.name) return;

    const controller = new AbortController();
    setLoadingEnriched(true);
    setEnrichError(false);
    axios.get(API_BASE + "/api/temples/enriched", {
      params: {placeId}, timeout:25000, signal:controller.signal,
    }).then(({ data }) => {
      if (data?.placeId === placeId) setEnriched(data);
      else setEnrichError(true);
    }).catch(() => { if (!controller.signal.aborted) setEnrichError(true); })
      .finally(() => { if (!controller.signal.aborted) setLoadingEnriched(false); });
    return () => controller.abort();
  }, [googleData?.name,placeId]);

  /* ── 3. Videos — lazy (temple name only) ─────────────────────── */
  const fetchVideos = useCallback(async () => {
    if (!googleData?.name || videos.length > 0) return;

    setLoadingVideos(true);
    try {
      const res = await axios.get(`${API_BASE}/api/temples/videos`, {
        params: { name: googleData.name },
      });

      setVideos(res.data.videos || []);
    } catch (e) {

      setVideos([]);
    } finally {
      setLoadingVideos(false);
    }
  }, [googleData?.name, videos.length]);

  /* ── 4. Nearby services — lazy (TEMPLE coords) ───────────────── */
  const fetchNearbyServices = useCallback(async () => {
    if (!googleData?.lat || nearbyServices) return;

    setLoadingServices(true);
    try {
      const res = await axios.get(`${API_BASE}/api/temples/nearby-services`, {
        params: { lat: googleData.lat, lng: googleData.lng },
      });

      setNearbyServices(res.data);
    } catch (e) {

      setNearbyServices({ hotels: [], restaurants: [], parking: [] });
    } finally {
      setLoadingServices(false);
    }
  }, [googleData?.lat, googleData?.lng, nearbyServices]);

  const handleTabChange = (tabId) => {
    setActiveTab(tabId);
    if (tabId === "videos") fetchVideos();
    if (tabId === "travel") fetchNearbyServices();
  };

  /* ── Guards ───────────────────────────────────── */
  if (loadingGoogle) return (
    <div className="tdp-layout">
      <Sidebar />
      <div className="tdp-main"><LoadingSkeleton /></div>
    </div>
  );

  if (error) return (
    <div className="tdp-layout">
      <Sidebar />
      <div className="tdp-main">
        <ErrorState message={error} onBack={() => navigate("/temples")} />
      </div>
    </div>
  );

  if (!googleData) return (
    <div className="tdp-layout">
      <Sidebar />
      <div className="tdp-main">
        <ErrorState message="templeNotFound" onBack={() => navigate("/temples")} />
      </div>
    </div>
  );

  return (
    <div className="tdp-layout">
      {/* ── Sidebar ── */}
      <Sidebar />

      {/* ── Main Content ── */}
      <div className="tdp-main">

        {/* Hero */}
        <div
          className="tdp-hero"
          style={{
            backgroundImage: googleData.photos?.[0]
              ? `url(${googleData.photos[0]})`
              : "linear-gradient(135deg,#0a2a1a,#1a4a2a)",
          }}
        >
          <div className="tdp-hero-overlay" />
          <div className="tdp-hero-content">
            <button className="tdp-back-btn" onClick={() => navigate("/temples")}>
              ← Back
            </button>
            <h1 className="tdp-hero-title">{googleData.name}</h1>
            <p className="tdp-hero-addr">📍 {googleData.address}</p>
            <div className="tdp-hero-meta">
              {googleData.rating && (
                <span className="tdp-hero-badge">
                  ⭐ {googleData.rating} ({googleData.totalRatings?.toLocaleString()})
                </span>
              )}
              {enriched?.overview?.deity && (
                <span className="tdp-hero-badge">🙏 {enriched.overview.deity}</span>
              )}
              {googleData.openNow !== null && (
                <span className={`tdp-hero-badge ${googleData.openNow ? "open" : "closed"}`}>
                  {googleData.openNow ? "🟢 Open Now" : "🔴 Closed"}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="tdp-tabs-wrap">
          <div className="tdp-tabs">
            {TABS.map(tab => (
              <button
                key={tab.id}
                className={`tdp-tab ${activeTab === tab.id ? "active" : ""}`}
                onClick={() => handleTabChange(tab.id)}
                aria-label={ui("ui_" + tab.label.toLowerCase().replace(/ /g, "_"))}
                aria-pressed={activeTab === tab.id}
              >
                <span className="tdp-tab-icon">{tab.icon}</span>
                <span className="tdp-tab-label">{ui("ui_" + tab.label.toLowerCase().replace(/ /g, "_"))}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Content */}
        <div className="tdp-content">
          {activeTab === "overview" && (
            <OverviewTab
              google={googleData}
              enriched={enriched}
              loading={loadingEnriched}
              enrichError={enrichError}
            />
          )}
          {["history","rituals","festivals"].includes(activeTab) &&
            <HeritagePanel key={activeTab} tab={activeTab} enriched={enriched} name={googleData.name}
              loading={loadingEnriched} failed={enrichError} />}
          {activeTab === "videos" && (
            <VideosTab
              videos={videos}
              loading={loadingVideos}
              templeName={googleData.name}
            />
          )}
          {activeTab === "travel" && (
            <TravelGuideTab
              google={googleData}
              enriched={enriched}
              services={nearbyServices}
              loading={loadingServices}
            />
          )}
        </div>

        {/* FAB */}
        <button
          className="tdp-chat-fab"
          onClick={() => setShowChat(true)}
          title="Ask Temple Assistant"
        >
          Ask the guide

        </button>

        {/* Chat */}
        {showChat && (
          <ChatPanel
            closeChat={() => setShowChat(false)}
            templeContext={{ placeId, name: googleData.name, address: googleData.address || "", lat: googleData.lat, lng: googleData.lng }}
          />
        )}
      </div>
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div className="tdp-skeleton">
      <div className="tdp-skeleton-hero" />
      <div className="tdp-skeleton-tabs" />
      <div className="tdp-skeleton-body">
        {[1,2,3].map(i => <div key={i} className="tdp-skeleton-card" />)}
      </div>
    </div>
  );
}

function ErrorState({ message, onBack }) {
  const { t } = useTranslation();
  return (
    <div className="tdp-error" role="alert">
      <span aria-hidden="true">⌁</span>
      <h2>{t("templeDetailsTitle")}</h2>
      <p>{t(message)}</p>
      <button type="button" onClick={onBack}>← {t("backToTemples")}</button>
    </div>
  );
}
