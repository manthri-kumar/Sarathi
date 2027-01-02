import React, { useState, useRef, useEffect } from "react";
import "./Navbar.css";

import {
  Search,
  Bell,
  Languages,
  User,
  Luggage,
  Heart,
  LogOut,
} from "lucide-react";

import { useTranslation } from "react-i18next";
import { useNavigate, useLocation } from "react-router-dom";

import NotificationDropdown from "./NotificationDropdown";
import { useExploreSearchContext } from "../../pages/ExploreSearchContext";
import { useNotifications } from "../../hooks/useNotifications";

const Navbar = ({ toggleSidebar }) => {
  const { i18n, t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();

  const onExplore = location.pathname.startsWith("/explore");

  const exploreContext = useExploreSearchContext() || {};
  const query = exploreContext.query || "";
  const setQuery = exploreContext.setQuery || (() => {});
  const suggestions = exploreContext.suggestions || [];
  const resolveAndSelect = exploreContext.resolveAndSelect || (() => {});

  const [activeIdx, setActiveIdx] = useState(-1);
  const [showLanguages, setShowLanguages] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showNotificationDropdown, setShowNotificationDropdown] =
    useState(false);
  const [search, setSearch] = useState("");

  const desktopLangRef = useRef(null);
  const mobileLangRef = useRef(null);
  const desktopProfileRef = useRef(null);
  const mobileProfileRef = useRef(null);

  // Live unread count — updates instantly whenever notificationService writes
  const { unreadCount } = useNotifications();

  const user = JSON.parse(localStorage.getItem("user"));
  const username = user?.username || user?.name || "User";
  const profilePic = user?.picture;

  const getAvatarLetter = () => (username.charAt(0) || "U").toUpperCase();

  const appItems = [
    { name: "Dashboard", route: "/dashboard" },
    { name: "Explore", route: "/explore" },
    { name: "Trip Planner", route: "/trip-planner" },
    { name: "Day Planner", route: "/day-planner" },
    { name: "Saved", route: "/saved" },
    { name: "Profile", route: "/profile" },
    { name: "Itinerary", route: "/itinerary" },
  ];

  const profileMenuItems = [
    { icon: User, label: "My Profile", route: "/profile" },
    { icon: Luggage, label: "My Trips", route: "/my-trips" },
    { icon: Heart, label: "Saved Places", route: "/saved" },
  ];

  const filteredItems =
    search.length > 0
      ? appItems.filter((item) =>
          item.name.toLowerCase().includes(search.toLowerCase())
        )
      : [];

  const handleNavigate = (route) => {
    navigate(route);
    setSearch("");
    setShowProfileMenu(false);
  };

  const handleKeyboardAction = (event, action) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      action();
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    navigate("/");
    setShowProfileMenu(false);
  };

  const searchValue = onExplore ? query : search;

  const onSearchChange = (e) => {
    const v = e.target.value;
    if (onExplore) {
      setQuery(v);
      setActiveIdx(-1);
    } else {
      setSearch(v);
    }
  };

  const onSearchKeyDown = (e) => {
    if (!onExplore) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((i) => Math.min(i + 1, suggestions.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => Math.max(i - 1, -1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const pick =
        activeIdx >= 0 ? suggestions[activeIdx]?.description : query;
      resolveAndSelect(pick);
      setActiveIdx(-1);
    }
  };

  const onSuggestionClick = (description) => {
    resolveAndSelect(description);
    setActiveIdx(-1);
  };

  useEffect(() => {
    const handleClickOutside = (event) => {
      const insideProfile =
        desktopProfileRef.current?.contains(event.target) ||
        mobileProfileRef.current?.contains(event.target);
      const insideLang =
        desktopLangRef.current?.contains(event.target) ||
        mobileLangRef.current?.contains(event.target);

      if (!insideProfile) setShowProfileMenu(false);
      if (!insideLang) setShowLanguages(false);
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div className="navbar-container">
      {/* ===================== Desktop Navbar ===================== */}
      <div className="navbar desktop-nav">
        <div className="search-wrapper">
          <Search size={18} />
          <input
            value={searchValue}
            onChange={onSearchChange}
            onKeyDown={onSearchKeyDown}
            placeholder={t(onExplore ? "ui_search_city" : "ui_search_features")}
          />

          {onExplore
            ? suggestions?.length > 0 && (
                <div className="search-dropdown">
                  {suggestions.map((s, i) => (
                    <div
                      key={s.placeId}
                      className={`search-item ${
                        i === activeIdx ? "active" : ""
                      }`}
                      onClick={() => onSuggestionClick(s.description)}
                    >
                      {s.description}
                    </div>
                  ))}
                </div>
              )
            : filteredItems.length > 0 && (
                <div className="search-dropdown">
                  {filteredItems.map((item) => (
                    <div
                      key={item.route}
                      className="search-item"
                      onClick={() => handleNavigate(item.route)}
                    >
                      {item.name}
                    </div>
                  ))}
                </div>
              )}
        </div>

        <div className="nav-right">
          {/* Language Switcher */}
          <div className="language-wrapper" ref={desktopLangRef}>
            <button
              className="language-btn"
              onClick={() => setShowLanguages(!showLanguages)}
              title="Change Language"
              aria-expanded={showLanguages}
              aria-label="Change language"
            >
              <Languages size={20} />
            </button>

            {showLanguages && (
              <div className="language-dropdown">
                <div
                  onClick={() => {
                    i18n.changeLanguage("en");
                    setShowLanguages(false);
                  }}
                  className="dropdown-item"
                  role="button"
                  tabIndex={0}
                  onKeyDown={(event) => handleKeyboardAction(event, () => {
                    i18n.changeLanguage("en");
                    setShowLanguages(false);
                  })}
                >
                  🇬🇧 English
                </div>
                <div
                  onClick={() => {
                    i18n.changeLanguage("te");
                    setShowLanguages(false);
                  }}
                  className="dropdown-item"
                  role="button"
                  tabIndex={0}
                  onKeyDown={(event) => handleKeyboardAction(event, () => {
                    i18n.changeLanguage("te");
                    setShowLanguages(false);
                  })}
                >
                  🇮🇳 తెలుగు
                </div>
                <div
                  onClick={() => {
                    i18n.changeLanguage("hi");
                    setShowLanguages(false);
                  }}
                  className="dropdown-item"
                  role="button"
                  tabIndex={0}
                  onKeyDown={(event) => handleKeyboardAction(event, () => {
                    i18n.changeLanguage("hi");
                    setShowLanguages(false);
                  })}
                >
                  🇮🇳 हिन्दी
                </div>
              </div>
            )}
          </div>

          {/* Mail Icon */}
       

          {/* Notification Bell — live unread badge */}
          <div className="bell-wrapper">
            <button
              className="bell-icon"
              onClick={() =>
                setShowNotificationDropdown(!showNotificationDropdown)
              }
              title="Notifications"
              aria-label={t("ui_open_notifications")}
              aria-expanded={showNotificationDropdown}
            >
              <Bell size={18} />
              {unreadCount > 0 && (
                <span className="notification-dot" aria-label={`${unreadCount} unread`}></span>
              )}
            </button>

            <NotificationDropdown
              isOpen={showNotificationDropdown}
              onClose={() => setShowNotificationDropdown(false)}
            />
          </div>

          {/* Profile Section */}
          <div className="profile-wrapper" ref={desktopProfileRef}>
            <div
              className="profile-section"
              onClick={() => setShowProfileMenu(!showProfileMenu)}
              role="button"
              tabIndex={0}
              aria-expanded={showProfileMenu}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  setShowProfileMenu(!showProfileMenu);
                }
              }}
            >
              <div className="profile-avatar">
                {profilePic ? (
                  <img
                    src={profilePic}
                    alt={username}
                    className="avatar-image"
                  />
                ) : (
                  <div className="avatar-fallback">{getAvatarLetter()}</div>
                )}
              </div>
              <span className="profile-username">{username}</span>
            </div>

            {showProfileMenu && (
              <div className="profile-dropdown">
                <div className="profile-header">
                  <div className="header-avatar">
                    {profilePic ? (
                      <img
                        src={profilePic}
                        alt={username}
                        className="header-avatar-image"
                      />
                    ) : (
                      <div className="header-avatar-fallback">
                        {getAvatarLetter()}
                      </div>
                    )}
                  </div>
                  <div className="header-info">
                    <div className="header-name">{username}</div>
                    <div className="header-email">
                      {user?.email || "user@sarathi.com"}
                    </div>
                  </div>
                </div>

                <div className="dropdown-divider"></div>

                <div className="dropdown-items">
                  {profileMenuItems.map((item, index) => {
                    const IconComponent = item.icon;
                    return (
                      <div
                        key={index}
                        className="dropdown-item clickable"
                        onClick={() => handleNavigate(item.route)}
                        onKeyDown={(event) =>
                          handleKeyboardAction(event, () => handleNavigate(item.route))
                        }
                        role="link"
                        tabIndex={0}
                      >
                        <IconComponent size={18} />
                        <span>{item.label}</span>
                      </div>
                    );
                  })}
                </div>

                <div className="dropdown-divider"></div>

                <div
                  className="dropdown-item logout clickable"
                  onClick={handleLogout}
                  onKeyDown={(event) => handleKeyboardAction(event, handleLogout)}
                  role="button"
                  tabIndex={0}
                >
                  <LogOut size={18} />
                  <span>Logout</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ===================== Mobile Navbar ===================== */}
      <div className="navbar mobile-nav">
        <button
          className="menu-btn"
          onClick={toggleSidebar}
          aria-label="Toggle sidebar"
        >
          ☰
        </button>

        <div className="nav-right">
          <div className="language-wrapper" ref={mobileLangRef}>
            <button
              className="language-btn"
              onClick={() => setShowLanguages(!showLanguages)}
              title="Change Language"
              aria-expanded={showLanguages}
              aria-label="Change language"
            >
              <Languages size={18} />
            </button>

            {showLanguages && (
              <div className="language-dropdown">
                <div
                  onClick={() => {
                    i18n.changeLanguage("en");
                    setShowLanguages(false);
                  }}
                  className="dropdown-item"
                  role="button"
                  tabIndex={0}
                  onKeyDown={(event) => handleKeyboardAction(event, () => {
                    i18n.changeLanguage("en");
                    setShowLanguages(false);
                  })}
                >
                  English
                </div>
                <div
                  onClick={() => {
                    i18n.changeLanguage("te");
                    setShowLanguages(false);
                  }}
                  className="dropdown-item"
                  role="button"
                  tabIndex={0}
                  onKeyDown={(event) => handleKeyboardAction(event, () => {
                    i18n.changeLanguage("te");
                    setShowLanguages(false);
                  })}
                >
                  తెలుగు
                </div>
                <div
                  onClick={() => {
                    i18n.changeLanguage("hi");
                    setShowLanguages(false);
                  }}
                  className="dropdown-item"
                  role="button"
                  tabIndex={0}
                  onKeyDown={(event) => handleKeyboardAction(event, () => {
                    i18n.changeLanguage("hi");
                    setShowLanguages(false);
                  })}
                >
                  हिन्दी
                </div>
              </div>
            )}
          </div>


          {/* Mobile Bell — live unread badge */}
          <div className="bell-wrapper">
            <button
              className="bell-icon"
              onClick={() =>
                setShowNotificationDropdown(!showNotificationDropdown)
              }
              title="Notifications"
              aria-label={t("ui_open_notifications")}
              aria-expanded={showNotificationDropdown}
            >
              <Bell size={18} />
              {unreadCount > 0 && (
                <span className="notification-dot" aria-label={`${unreadCount} unread`}></span>
              )}
            </button>

            <NotificationDropdown
              isOpen={showNotificationDropdown}
              onClose={() => setShowNotificationDropdown(false)}
            />
          </div>

          <div className="profile-wrapper" ref={mobileProfileRef}>
            <button
              className="nav-avatar"
              onClick={() => setShowProfileMenu(!showProfileMenu)}
              aria-label="Profile menu"
              aria-expanded={showProfileMenu}
            >
              {profilePic ? (
                <img src={profilePic} alt={username} />
              ) : (
                <div className="avatar-fallback mobile">
                  {getAvatarLetter()}
                </div>
              )}
            </button>

            {showProfileMenu && (
              <div className="profile-dropdown mobile">
                <div className="dropdown-items">
                  {profileMenuItems.map((item, index) => {
                    const IconComponent = item.icon;
                    return (
                      <div
                        key={index}
                        className="dropdown-item clickable"
                        onClick={() => handleNavigate(item.route)}
                        onKeyDown={(event) =>
                          handleKeyboardAction(event, () => handleNavigate(item.route))
                        }
                        role="link"
                        tabIndex={0}
                      >
                        <IconComponent size={18} />
                        <span>{item.label}</span>
                      </div>
                    );
                  })}
                </div>

                <div className="dropdown-divider"></div>

                <div
                  className="dropdown-item logout clickable"
                  onClick={handleLogout}
                  onKeyDown={(event) => handleKeyboardAction(event, handleLogout)}
                  role="button"
                  tabIndex={0}
                >
                  <LogOut size={18} />
                  <span>Logout</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ===================== Mobile Search ===================== */}
      <div className="mobile-search">
        <Search size={18} />
        <input
          type="text"
          value={searchValue}
          onChange={onSearchChange}
          onKeyDown={onSearchKeyDown}
          placeholder={t(onExplore ? "ui_search_city" : "ui_search_features")}
        />

        {onExplore
          ? suggestions?.length > 0 && (
              <div className="search-dropdown">
                {(suggestions || []).map((s, i) => (
                  <div
                    key={s.placeId}
                    className={`search-item ${
                      i === activeIdx ? "active" : ""
                    }`}
                    onClick={() => onSuggestionClick(s.description)}
                  >
                    {s.description}
                  </div>
                ))}
              </div>
            )
          : filteredItems.length > 0 && (
              <div className="search-dropdown">
                {filteredItems.map((item) => (
                  <div
                    key={item.route}
                    className="search-item"
                    onClick={() => handleNavigate(item.route)}
                  >
                    {item.name}
                  </div>
                ))}
              </div>
            )}
      </div>
    </div>
  );
};


export default Navbar;
