import React, { createContext, useContext, useEffect, useState } from "react";
import { API_URL } from "../config";

const Context = createContext(null);
const KEY = "sarathi:manualCity";
const valid = (lat,lng) => Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat)<=90 && Math.abs(lng)<=180;

export function LocationProvider({children}) {
  const [manualCity,setManual] = useState(() => (localStorage.getItem(KEY) || "").slice(0,100));
  const [gps,setGps] = useState(null);
  const [status,setStatus] = useState("");
  useEffect(() => {
    const clear = () => { setGps(null); setManual(""); setStatus(""); };
    window.addEventListener("sarathi:logout",clear);
    return () => window.removeEventListener("sarathi:logout",clear);
  },[]);
  const setManualCity = value => {
    const city=String(value||"").trim().slice(0,100);
    setManual(city);
    if (city) localStorage.setItem(KEY,city); else localStorage.removeItem(KEY);
  };
  const requestGps = () => new Promise(resolve => {
    if (!navigator.geolocation || !window.isSecureContext) { setStatus("Location needs a secure browser and permission. Choose a city below."); resolve(null); return; }
    setStatus("Locating…");
    navigator.geolocation.getCurrentPosition(async ({coords}) => {
      const lat=coords.latitude,lng=coords.longitude;
      if (!valid(lat,lng)) { setStatus("Location coordinates were invalid. Choose a city below."); resolve(null); return; }
      const position={lat,lng,city:""};
      setGps(position);
      try {
        const response=await fetch(`${API_URL}/api/geocode/reverse?lat=${lat}&lng=${lng}`);
        const result=await response.json();
        if (!response.ok || result.status!=="OK") throw new Error();
        const parts=result.results?.[0]?.address_components || [];
        position.city=parts.find(p=>p.types?.includes("locality"))?.long_name || parts.find(p=>p.types?.includes("administrative_area_level_2"))?.long_name || "";
        setGps({...position});
        setStatus(position.city ? "" : "Location found, but its city could not be verified. You can enter a city below.");
      } catch { setStatus("Location found, but the map provider could not name it. You can enter a city below."); }
      resolve(position);
    }, () => { setStatus("Location permission was denied or timed out. Choose a city below."); resolve(null); }, {timeout:10000,maximumAge:300000});
  });
  return <Context.Provider value={{gps,manualCity,setManualCity,requestGps,status}}>{children}</Context.Provider>;
}
export function useLocationContext() { const value=useContext(Context); if (!value) throw new Error("LocationProvider missing"); return value; }
