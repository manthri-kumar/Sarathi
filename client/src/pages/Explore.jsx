import React, {
  useEffect,
  useState,
  useRef,
  useCallback,
} from "react";

import Sidebar from "../components/Sidebar/Sidebar";
import Navbar from "../components/Navbar/Navbar";
import PlacesSection from "../components/PlacesSection/PlacesSection";
import FoodSection from "../components/FoodSection/FoodSection";

import { useTranslation } from "react-i18next";
import { useExploreSearchContext } from "./ExploreSearchContext";
import { API_URL } from "../config";
import { useLocationContext } from "../context/LocationContext";

import "./Explore.css";

const API_BASE = API_URL;

const Explore = () => {
  const { t } = useTranslation();
  const {gps,manualCity,setManualCity,requestGps,status:locationStatus} = useLocationContext();
  const [locationError,setLocationError] = useState("");

  const { selectedCity } =
    useExploreSearchContext();

  const [places, setPlaces] = useState([]);
  const [restaurants, setRestaurants] =
    useState([]);
  const [hotels, setHotels] = useState([]);
  const [foods, setFoods] = useState([]);

  const [activeTab, setActiveTab] =
    useState("places");

  const [loading, setLoading] =
    useState(false);

  const [foodLoading, setFoodLoading] =
    useState(false);

  const [locationLoaded, setLocationLoaded] = useState(false);

  const [locationName, setLocationName] =
    useState("");

  const [sidebarOpen, setSidebarOpen] =
    useState(false);

  const touchStartX = useRef(0);

  const handleTouchStart = (e) => {
    touchStartX.current =
      e.touches[0].clientX;
  };

  const handleTouchEnd = (e) => {
    const diff =
      e.changedTouches[0].clientX -
      touchStartX.current;

    if (diff > 80) {
      setSidebarOpen(true);
    }

    if (diff < -80) {
      setSidebarOpen(false);
    }
  };

  const fetchFood = useCallback(
    async (city) => {
      const cleanCity =
        String(city || "").trim();

      if (!cleanCity) {
        setFoods([]);
        return;
      }

      setFoodLoading(true);

      try {
        const response = await fetch(
          `${API_BASE}/api/food?city=${encodeURIComponent(
            cleanCity
          )}`
        );

        if (!response.ok) {
          throw new Error(
            `Food API returned ${response.status}`
          );
        }

        const data =
          await response.json();

        setFoods(
          Array.isArray(data.dishes)
            ? data.dishes
            : []
        );
      } catch (error) {
        console.error(
          "Error fetching local food:",
          error
        );

        setFoods([]);
      } finally {
        setFoodLoading(false);
      }
    },
    []
  );

  const fetchData = useCallback(async () => {
    const position = gps || await requestGps();
    if (!position) return;
    setLoading(true);
    try {
      const response = await fetch(`${API_BASE}/api/places?lat=${position.lat}&lng=${position.lng}`);
      if (!response.ok) throw new Error();
      const data = await response.json();
      setPlaces(data.places || []);
      setRestaurants(data.restaurants || []);
      setHotels(data.hotels || []);
      setLocationName(position.city || manualCity || "Your GPS location");
      setLocationLoaded(true);
      if (position.city) await fetchFood(position.city);
    } catch {
      setLocationError("Nearby places are unavailable from the map provider. Search by city or retry later.");
    } finally { setLoading(false); }
  }, [gps,requestGps,manualCity,fetchFood]);

  const searchManualCity = async event => {
    event.preventDefault();
    if (!manualCity.trim()) return;
    setLoading(true); setLocationError("");
    try {
      const response=await fetch(`${API_BASE}/api/places/search?city=${encodeURIComponent(manualCity)}&limit=20`);
      const rows=await response.json();
      if (!response.ok) throw new Error(rows.error || "City search unavailable.");
      setPlaces(Array.isArray(rows) ? rows : []);
      setRestaurants([]); setHotels([]);
      setLocationName(manualCity);
      setLocationLoaded(true);
      await fetchFood(manualCity);
    } catch (error) { setLocationError(error.message || "City search unavailable."); }
    finally { setLoading(false); }
  };
  useEffect(() => {
    if (
      !selectedCity ||
      !selectedCity.lat ||
      !selectedCity.lng
    ) {
      return;
    }

    setActiveTab("places");

    setLocationName(
      selectedCity.city
    );
    setLocationLoaded(true);

    setLoading(true);

    const controller = new AbortController();

    const fetchSelectedCity =
      async () => {
        try {
          const [
            placesRes,
            foodRes,
          ] = await Promise.all([
            fetch(
              `${API_BASE}/api/places?lat=${selectedCity.lat}&lng=${selectedCity.lng}`,
              { signal: controller.signal }
            ),
            fetch(
              `${API_BASE}/api/food?city=${encodeURIComponent(
                selectedCity.city
              )}`,
              { signal: controller.signal }
            ),
          ]);

          if (!placesRes.ok) throw new Error(`Places API returned ${placesRes.status}`);
          const placesData =
            await placesRes.json();

          const foodData =
            foodRes.ok ? await foodRes.json() : {};

          setPlaces(
            placesData.places || []
          );

          setRestaurants(
            placesData.restaurants || []
          );

          setHotels(
            placesData.hotels || []
          );

          setFoods(
            Array.isArray(foodData.dishes)
              ? foodData.dishes
              : []
          );
        } catch (error) {
          if (error.name === "AbortError") return;
          console.error(
            "Error fetching selected city data:",
            error
          );

          setFoods([]);
        } finally {
          if (!controller.signal.aborted) {
            setLoading(false);
            setFoodLoading(false);
          }
        }
      };

    fetchSelectedCity();
    return () => controller.abort();
  }, [selectedCity]);

  return (
    <div
      className="dashboard"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <Sidebar
        isOpen={sidebarOpen}
      />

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
          showGreeting={false}
        />

        {(locationError || locationStatus) && <p role="status" className="inline-notice">{locationError || t(locationStatus)}</p>}
        <form className="dashboard-city" onSubmit={searchManualCity}>
          <label htmlFor="explore-city">{t("cityForDiscovery")}</label>
          <input id="explore-city" value={manualCity} onChange={e=>setManualCity(e.target.value)} placeholder={t("cityForDiscovery")} maxLength={100}/>
          <button type="submit" disabled={!manualCity.trim() || loading}>{t("explorePlaces")}</button>
        </form>
        {!locationLoaded && !selectedCity && (
          <div
            style={{
              padding: "20px",
            }}
          >
            <h2>
              {t(
                "enableLocation"
              )}
            </h2>

            <div
              className="card blue"
              onClick={fetchData}
            >
              <h3>
                {t(
                  "addLocation"
                )}
              </h3>

              <p>
                {t(
                  "localSuggestions"
                )}
              </p>
            </div>
          </div>
        )}

        {loading && (
          <h3
            style={{
              padding: "20px",
            }}
          >
            {t("loading")}
          </h3>
        )}

        {locationLoaded &&
          !loading && (
            <>
              <div className="location-header">
                <h2>
                  {locationName}
                </h2>

                <p>
                  {t(
                    "showingResults"
                  )}
                </p>
              </div>

              <div className="tabs">
                <button
                  className={
                    activeTab ===
                    "places"
                      ? "active"
                      : ""
                  }
                  onClick={() =>
                    setActiveTab(
                      "places"
                    )
                  }
                >
                  {t("places")}
                </button>

                <button
                  className={
                    activeTab ===
                    "restaurants"
                      ? "active"
                      : ""
                  }
                  onClick={() =>
                    setActiveTab(
                      "restaurants"
                    )
                  }
                >
                  {t(
                    "restaurants",
                    {
                      defaultValue:
                        "Restaurants",
                    }
                  )}
                </button>

                <button
                  className={
                    activeTab ===
                    "food"
                      ? "active"
                      : ""
                  }
                  onClick={() =>
                    setActiveTab(
                      "food"
                    )
                  }
                >
                  {t(
                    "food",
                    {
                      defaultValue:
                        "Food",
                    }
                  )}
                </button>

                <button
                  className={
                    activeTab ===
                    "hotels"
                      ? "active"
                      : ""
                  }
                  onClick={() =>
                    setActiveTab(
                      "hotels"
                    )
                  }
                >
                  {t("hotels")}
                </button>
              </div>

              {activeTab ===
                "places" && (
                <PlacesSection
                  places={places}
                  title={t(
                    "popularPlaces"
                  )}
                />
              )}

              {activeTab ===
                "restaurants" && (
                <PlacesSection
                  places={
                    restaurants
                  }
                  title={t(
                    "topRestaurants"
                  )}
                />
              )}

              {activeTab ===
                "food" && (
                <FoodSection
                  dishes={foods}
                  loading={
                    foodLoading
                  }
                  title={t(
                    "foodToTaste",
                    {
                      defaultValue:
                        "Food to Taste",
                    }
                  )}
                />
              )}

              {activeTab ===
                "hotels" && (
                <PlacesSection
                  places={hotels}
                  title={t(
                    "bestHotels"
                  )}
                />
              )}
            </>
          )}
      </div>
    </div>
  );
};

export default Explore;
