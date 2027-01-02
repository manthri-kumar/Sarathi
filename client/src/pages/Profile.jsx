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

        <div className="profile-page">
          {loadError && <p role="alert" className="inline-notice">{loadError}</p>}
          {loading && !user.username ? <ProfileSkeleton /> : <>

          {/* HERO */}
          <div className="hero-card">

            <div className="hero-left">

              <div className="avatar-ring"><Avatar user={user} size="large" label={ui("profileAvatar")} /></div>

              <div>
                <h1>
                  {user.username}
                </h1>

                <p>
                  {user.email}
                </p>

                {user.emailVerified && <span className="badge">✓ {ui("uiVerified")}</span>}
              </div>

            </div>

            <button
              className="logout-btn"
              onClick={
                handleLogout
              }
            >
              Logout
            </button>

          </div>

          {/* STATS */}
          <div className="stats-grid">

            <div className="glass-card">
              <h2>
                {tripCount}
              </h2>
              <p>{ui("ui_total_trips")}</p>
            </div>

            <div className="glass-card">
              <h2>
                {savedCount}
              </h2>
              <p>{ui("ui_saved_places")}</p>
            </div>

          </div>

          {/* DETAILS GRID */}
          <div className="profile-layout">

            {/* LEFT */}
            <div className="profile-box">

              <div className="box-head">

                <h3>{ui("ui_personal_details")}</h3>

                {!editing ? (
                  <button
                    className="mini-btn"
                    onClick={() =>
                      setEditing(
                        true
                      )
                    }
                  >{ui("ui_edit")}</button>
                ) : (
                  <button
                    className="mini-btn save-mini"
                    onClick={saveProfile}
                    disabled={saving}
                  >
                    {saving ? "Saving…" : ui("ui_save")}
                  </button>
                )}

              </div>

              {!editing ? (
                <div className="details-list">

                  <div>
                    <span>{ui("ui_name")}</span>
                    <strong>
                      {
                        user.username
                      }
                    </strong>
                  </div>

                  <div>
                    <span>{ui("ui_email")}</span>
                    <strong>
                      {user.email}
                    </strong>
                  </div>

                  <div>
                    <span>User ID</span>
                    <strong>
                      {user._id}
                    </strong>
                  </div>

                </div>
              ) : (
                <div className="edit-form">
                  {profileError && <p role="alert">{profileError}</p>}

                  <input
                    type="text"
                    value={
                      form.username
                    }
                    onChange={(e) =>
                      setForm({
                        ...form,
                        username:
                          e.target
                            .value
                      })
                    }
                  />

                  <p>Email: {user.email}</p>
                  <p>Email changes require account verification and are not available here.</p>

                </div>
              )}

            </div>

            {/* RIGHT */}
            <div className="profile-box">

              <div className="box-head">
                <h3>{ui("ui_account_activity")}</h3>
              </div>

              <div className="activity-list">

                <div>
                  💜 Saved Places
                  <strong>
                    {savedCount}
                  </strong>
                </div>

                <div>
                  📍 Total Trips
                  <strong>
                    {tripCount}
                  </strong>
                </div>

                <label>
                  <input type="checkbox" defaultChecked={!!localStorage.getItem("sarathi:countReturn")}
                    onChange={e=>e.target.checked ? localStorage.setItem("sarathi:countReturn",new Date().toISOString().slice(0,10))
                      : localStorage.removeItem("sarathi:countReturn")}/>
                  Count return visits from this browser. Only daily totals are kept.
                </label>

              </div>

            </div>

          </div>

          <section className="profile-box profile-preferences" aria-labelledby="profile-preferences-title">
            <div className="box-head"><h3 id="profile-preferences-title">{ui("uiTravelProfile")}</h3><span className="profile-readonly">{ui("uiProfileReadOnly")}</span></div>
            <div className="preference-grid">
              <div><span>{ui("language")}</span><strong>{ui("currentLanguage")}</strong></div>
              <div><span>{ui("currentLocation")}</span><strong>{localStorage.getItem("sarathi:manualCity") || ui("chooseCity")}</strong></div>
              <div><span>{ui("ui_saved_places")}</span><strong>{savedCount}</strong></div>
            </div>
          </section>
          </>}

        </div>
      </div>
    </div>
  );
};

export default Profile;
