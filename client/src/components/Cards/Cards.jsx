import React from "react";
import "./Cards.css";
import { MapPin, Backpack, Bot, Sun } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useLocationContext } from "../../context/LocationContext";

const cardData = [
  {
    key: "location",
    colorClass: "card--blue",
    Icon: MapPin,
    chipLabel: "useGps",
    titleKey: "addLocation",
    defaultTitle: "Add Your Current Location",
  },
  {
    key: "budget",
    colorClass: "card--green",
    Icon: Backpack,
    chipLabel: "compareOptions",
    titleKey: "budgetTrip",
    defaultTitle: "Plan a Trip in Budget",
  },

  
  {
    key: "chat",
    colorClass: "card--purple",
    Icon: Bot,
    chipLabel: "askAnything",
    titleKey: "chatSarathi",
    defaultTitle: "Chat with Sarathi",
  },
  {
    key: "planner",
    colorClass: "card--orange",
    Icon: Sun,
    chipLabel: "buildDay",
    titleKey: "planDay",
    defaultTitle: "Plan Your Day",
  },
];

const Cards = ({ openChat }) => {
  const { requestGps } = useLocationContext();
  const navigate = useNavigate();
  const { t } = useTranslation();

  const handleClick = async (key) => {
    switch (key) {
      case "location":
        await requestGps();
        navigate("/explore");
        break;

      case "budget":
        navigate("/trip-planner");
        break;

      case "chat":
        openChat(true);
        break;

      case "planner":
        navigate("/day-planner");
        break;

      default:
        break;
    }
  };

  return (
    <div className="qa-grid">
      {cardData.map(
        ({
          key,
          colorClass,
          Icon,
          chipLabel,
          titleKey,
          defaultTitle,
        }) => (
          <div
            key={key}
            className={`qa-card ${colorClass}`}
            onClick={() => handleClick(key)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === "Enter" && handleClick(key)}
          >
            {/* Tightly Nested Header Row Structure */}
            <div className="qa-header-row">
              <div className="qa-orb">
                <Icon size={18} strokeWidth={2.2} />
              </div>

              <h3 className="qa-title">
                {t(titleKey,{defaultValue:defaultTitle})}
              </h3>
            </div>

            {/* Bottom Chip Element Container */}
            <div className="qa-footer-row">
              <div className="qa-chip">{t(chipLabel)}</div>
            </div>

            {/* Lighting Effects Elements */}
            <div className="qa-glow" />
            <div className="qa-shimmer" />
          </div>
        )
      )}
    </div>
  );
};

export default Cards;
