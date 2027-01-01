import React, { useState, useRef, useEffect } from "react";
import Sidebar from "../components/Sidebar/Sidebar";
import Navbar from "../components/Navbar/Navbar";
import Cards from "../components/Cards/Cards";
import ChatPanel from "../components/ChatPanel/ChatPanel";
import Hero from "../components/Hero/Hero";
import { API_URL } from "../config";
import DestinationPicks from "../components/PlacesSection/DestinationPicks";
import RecommendedPlaces from "../components/PlacesSection/RecommendedPlaces";
import { useTranslation } from "react-i18next";
import { useLocationContext } from "../context/LocationContext";

import "../styles/layout.css";

const Dashboard = () => {
  const [openChat, setOpenChat] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const {gps,manualCity,setManualCity,requestGps,status:locationError} = useLocationContext();

  const [userName, setUserName] = useState("");
  const city = manualCity || gps?.city || "";


  const userLocation = gps || {lat:null,lng:null};





  const touchStartX = useRef(0);

  const { t } = useTranslation();

  /* ================= USER ================= */
  useEffect(()=>{
    const key="sarathi:countReturn";
    const previous=localStorage.getItem(key);
    const today=new Date().toISOString().slice(0,10);
    if (previous && previous!==today) {
      localStorage.setItem(key,today);
      fetch(API_URL+"/api/feedback/return",{method:"POST",
        headers:{Authorization:"Bearer "+localStorage.getItem("token")}}).catch(()=>{});
    }
  },[]);
  useEffect(() => {
    const user = JSON.parse(
      localStorage.getItem("user")
    );

    if (user) {
      setUserName(
        user.name ||
        user.username ||
        "User"
      );
    }
  }, []);

  /* ================= LOCATION ================= */
  const findNearby = () => requestGps();

  /* ================= TOUCH ================= */

  const handleTouchStart = (e) => {
    touchStartX.current =
      e.touches[0].clientX;
  };

  const handleTouchEnd = (e) => {

    const diff =
      e.changedTouches[0].clientX -
      touchStartX.current;

    if (diff > 80)
      setSidebarOpen(true);

    if (diff < -80)
      setSidebarOpen(false);

  };

  return (
    <div
      className={openChat ? "dashboard chat-open" : "dashboard"}
      onTouchStart={
        handleTouchStart
      }
      onTouchEnd={
        handleTouchEnd
      }
    >
      {/* Sidebar */}

      <Sidebar
        isOpen={sidebarOpen}
      />

      {/* Overlay */}

      {sidebarOpen && (
        <div
          className="overlay"
          onClick={() =>
            setSidebarOpen(false)
          }
        />
      )}

      {/* Main Content */}

      <div className="main-content">

        <Navbar
          toggleSidebar={() =>
            setSidebarOpen(
              !sidebarOpen
            )
          }
        />

        {/* Greeting */}

        <div className="greeting">

          <h2>
            {t("hello")}{" "}
            {userName}
          </h2>

          <p>

            {gps?.city ? (
              <>
                {t("youAreIn")}{" "}

                <span
                  style={{
                    color:
                      "#22c55e"
                  }}
                >
                  {gps.city}
                </span>
              </>
            ) : manualCity ? (
              <>{t("exploringCity")} <span style={{color:"#22c55e"}}>{manualCity}</span></>
            ) : t("chooseCity")}

          </p>

        </div>

        {locationError && (
          <div className="inline-notice" role="status">
            {t(locationError)}
          </div>
        )}

        <div className="dashboard-city"><label htmlFor="dashboard-city">{t("cityForDiscovery")}</label><input id="dashboard-city" value={manualCity} onChange={e=>setManualCity(e.target.value)} placeholder={t("cityForDiscovery")} /></div>
        <Cards
          openChat={
            setOpenChat
          }
        />

        <Hero />

{/* Recommended For You */}
<RecommendedPlaces
  userLocation={userLocation}
/>

{/* Manual city search works with location turned off. */}
<DestinationPicks findNearby={findNearby} city={city} />

      </div>

      {/* Chat Panel */}

      {openChat && (
        <ChatPanel location={{...userLocation,city}}
          closeChat={() =>
            setOpenChat(false)
          }
        />
      )}

    </div>
  );
};

export default Dashboard;
