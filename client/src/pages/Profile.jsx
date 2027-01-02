import { useTranslation as useUiTranslation } from "react-i18next";
import React, { useEffect, useState, useCallback } from "react";
import axios from "axios";
import Sidebar from "../components/Sidebar/Sidebar";
import Navbar from "../components/Navbar/Navbar";
import "./profile.css";
import { API_URL } from "../config";
import { getProfileCounts } from "../services/profileCounts";
import Avatar from "../components/Avatar/Avatar";
import { ProfileSkeleton } from "../components/LoadingSkeleton/LoadingSkeleton";

const Profile = () => {
  const { t: ui } = useUiTranslation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("profile");
  const [copied, setCopied] = useState(false);

  const [user, setUser] = useState({});
  const [tripCount, setTripCount] = useState(0);
  const [savedCount, setSavedCount] = useState(0);

  const [form, setForm] = useState({
    username: "",
    email: ""
  });

  const token = localStorage.getItem("token");

  /* LOAD PROFILE DATA */
const loadProfile = useCallback(async () => {
  try {
    setLoadError("");
    const headers = {
      Authorization: `Bearer ${token}`
    };

    const localUser =
      JSON.parse(localStorage.getItem("user")) || {};

    setUser(localUser);

    const [profileRes, tripRes, savedRes] = await Promise.all([
      axios.get(`${API_URL}/api/auth/profile`, { headers }),
      axios.get(`${API_URL}/api/trips`, { headers }),
      axios.get(`${API_URL}/api/saved`, { headers }),
    ]);
    const verifiedUser = profileRes.data.user;
    setUser(verifiedUser);
    setForm({ username: verifiedUser.username || "", email: verifiedUser.email || "" });
    localStorage.setItem("user", JSON.stringify(verifiedUser));

    const counts = getProfileCounts(tripRes.data, savedRes.data);
    setTripCount(counts.trips);
    setSavedCount(counts.saved);

  } catch (err) {
    setLoadError("Could not refresh your account details. Please try again.");
  } finally {
    setLoading(false);
  }
}, [token]);

useEffect(() => {
  loadProfile();
}, [loadProfile]);

  /* SAVE PROFILE */
  const saveProfile = async () => {
    setProfileError("");
    setSaving(true);
    try {
      const response = await axios.put(`${API_URL}/api/auth/profile`,
        { username: form.username }, { headers: { Authorization: `Bearer ${token}` } });
      const updatedUser = { ...user, ...response.data.user };
      localStorage.setItem("user", JSON.stringify(updatedUser));
      setUser(updatedUser);
      setEditing(false);
    } catch (error) {
      setProfileError(error.response?.data?.message || "Could not save your name. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  /* LOGOUT */
  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    window.location.href = "/";
  };

  const homeLocation = localStorage.getItem("sarathi:manualCity") || ui("chooseCity");
  const copyUserId = async () => {
    if (!user?._id) return;
    try {
      await navigator.clipboard.writeText(user._id);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      setCopied(false);
    }
  };

  const returnVisitsEnabled = Boolean(localStorage.getItem("sarathi:countReturn"));
  const toggleReturnVisits = (enabled) => {
    if (enabled) localStorage.setItem("sarathi:countReturn", new Date().toISOString().slice(0, 10));
    else localStorage.removeItem("sarathi:countReturn");
  };

  return (
    <div className="dashboard">
      <Sidebar isOpen={sidebarOpen} />

      {sidebarOpen && (
        <div
          className="overlay"
          onClick={() =>
            setSidebarOpen(false)
          }
        />
      )}

      <div className="main-content">

        <Navbar
          toggleSidebar={() =>
            setSidebarOpen(
              !sidebarOpen
            )
          }
        />

        <main className="profile-page">
          {loadError && <p role="alert" className="inline-notice">{loadError}</p>}
          {loading && !user.username ? <ProfileSkeleton /> : <>
          <div className="profile-heading">
            <div className="profile-breadcrumb">{ui("accountSettings")} <span>/</span> {ui("userProfile")}</div>
            <h1>{ui("accountSettings")}</h1>
            <nav className="profile-tabs" aria-label="Account settings">
              <button className={activeTab === "profile" ? "active" : ""} onClick={() => setActiveTab("profile")}>{ui("profile")}</button>
              <button className={activeTab === "travel" ? "active" : ""} onClick={() => { setActiveTab("travel"); document.getElementById("travel-profile")?.scrollIntoView({ behavior: "smooth", block: "center" }); }}>{ui("travelPreferences")}</button>
            </nav>
          </div>

          <div className="profile-top-grid">
            <section className="profile-overview-card" aria-labelledby="profile-name">
              <div className="profile-overview-main">
                <div className="profile-avatar-ring"><Avatar user={user} size="large" label={ui("profileAvatar")} /></div>
                <div className="profile-overview-copy">
                  <h2 id="profile-name">{user.username || "User"}</h2>
                  <p className="profile-display-name">{user.name || user.username || ""}</p>
                  <p className="profile-email">{user.email}</p>
                  {user.emailVerified && <span className="profile-badge">✓ {ui("uiVerified")}</span>}
                  <p className="profile-context">{homeLocation !== ui("chooseCity") ? `${ui("exploringIndia")} | ${homeLocation}` : ui("uiProfileReadOnly")}</p>
                </div>
              </div>
              <div className="profile-overview-actions">
                <button className="profile-secondary-btn" onClick={() => setEditing(true)}>✎ {ui("editProfile")}</button>
                <button className="profile-danger-btn" onClick={handleLogout}>⇥ {ui("signOut")}</button>
              </div>
            </section>

            <section className="profile-stats-panel" aria-label="Account activity">
              <div className="profile-stat-row">
                <div className="profile-stat-card"><span>{ui("ui_total_trips")}</span><strong>{tripCount}</strong><small>{ui("savedJourneys")}</small><b className="stat-icon">⌖</b></div>
                <div className="profile-stat-card"><span>{ui("ui_saved_places")}</span><strong>{savedCount}</strong><small>{ui("favouritePlaces")}</small><b className="stat-icon purple">♡</b></div>
              </div>
              <div className="profile-stat-card profile-stat-wide"><span>{ui("currentLocation")}</span><strong className="stat-location">{homeLocation}</strong><small>{ui("locationPersonalisation")}</small><b className="stat-icon">⌖</b></div>
            </section>
          </div>

          <div className="profile-lower-grid">
            <section className="profile-box profile-details-card" aria-labelledby="personal-details-title">
              <div className="box-head"><h3 id="personal-details-title">{ui("ui_personal_details")}</h3>{!editing ? <button className="profile-outline-btn" onClick={() => setEditing(true)}>✎ Edit Details</button> : <button className="profile-outline-btn save-mini" onClick={saveProfile} disabled={saving}>{saving ? "Saving…" : ui("ui_save")}</button>}</div>
              {profileError && <p role="alert" className="profile-form-error">{profileError}</p>}
              {!editing ? <div className="profile-fields">
                <div className="profile-field"><span>{ui("ui_name")}</span><strong>{user.username || "—"}</strong></div>
                <div className="profile-field"><span>{ui("ui_email")}</span><strong>{user.email || "—"}</strong><em>Primary</em></div>
                <div className="profile-field"><span>{ui("userId")}</span><strong className="profile-id">{user._id || "—"}</strong><button onClick={copyUserId} disabled={!user._id}>{copied ? ui("copied") : ui("copy")}</button></div>
                <div className="profile-field"><span>{ui("homeLocation")}</span><strong>{homeLocation}</strong></div>
              </div> : <div className="edit-form profile-fields"><label className="profile-field"><span>{ui("ui_name")}</span><input type="text" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} /></label><p className="profile-readonly">Email changes require account verification and are not available here.</p></div>}
            </section>

            <section id="travel-profile" className="profile-box travel-profile-card" aria-labelledby="travel-profile-title">
              <div className="box-head"><h3 id="travel-profile-title">{ui("travelProfileInterests")}</h3><button className="profile-icon-btn" aria-label={ui("travelPreferences")}>✎</button></div>
              <div className="profile-subsection"><span>{ui("language")}</span><strong>{ui("currentLanguage")}</strong></div>
              <div className="profile-subsection"><span>{ui("travelStyle")}</span><strong>{ui("personalisedRecommendations")}</strong></div>
              <div className="ai-preferences-panel"><h4>✦ {ui("aiPreferences")}</h4><div className="preference-toggle-row"><span>{ui("personalisedRecommendations")}</span><button className="toggle is-on" aria-label={ui("personalisedRecommendations")}><i /></button></div><div className="preference-toggle-row"><span>{ui("countReturnVisits")}<small>{ui("dailyTotalsOnly")}</small></span><button className={`toggle ${returnVisitsEnabled ? "is-on" : ""}`} aria-pressed={returnVisitsEnabled} onClick={() => toggleReturnVisits(!returnVisitsEnabled)} aria-label={ui("countReturnVisits")}><i /></button></div></div>
            </section>
          </div>

          <section className="profile-privacy-card" aria-labelledby="privacy-title"><span className="privacy-label" id="privacy-title">{ui("dataPrivacy")}:</span><span>{ui("accountDataProtected")}</span><button className="privacy-action" onClick={handleLogout}>{ui("signOutDevice")}</button></section>
          </>}
        </main>
      </div>
    </div>
  );
};

export default Profile;
