import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from "react";
import { API_URL } from "../config";
import { useLocation } from "react-router-dom";

const Context = createContext(null);
const KEY = "sarathi:manualCity";
const valid = (lat,lng) => Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat)<=90 && Math.abs(lng)<=180;

export function LocationProvider({children}) {
  const route=useLocation();
  const [manualCity,setManual] = useState(() => (localStorage.getItem(KEY) || "").slice(0,100));
  const [gps,setGps] = useState(null);
  const [status,setStatus] = useState("");
  const generation=useRef(0);
  const pending=useRef(null);
  useEffect(() => {
    const clear = () => { generation.current++; pending.current=null; setGps(null); setManual(""); setStatus(""); };
    window.addEventListener("sarathi:logout",clear);
    return () => window.removeEventListener("sarathi:logout",clear);
  },[]);
  const setManualCity = value => {
    const city=String(value||"").trim().slice(0,100);
    setManual(city);
    if (city) localStorage.setItem(KEY,city); else localStorage.removeItem(KEY);
  };
  const requestGps = useCallback(() => {
    if (pending.current) return pending.current;
    const requestId=generation.current;
    const task=new Promise(resolve => {
    if (!navigator.geolocation || !window.isSecureContext) { setStatus("locationUnavailable"); resolve(null); return; }
    setStatus("locating");
    navigator.geolocation.getCurrentPosition(async ({coords}) => {
      if (requestId!==generation.current) { resolve(null); return; }
      const lat=coords.latitude,lng=coords.longitude;
      if (!valid(lat,lng)) { setStatus("locationInvalid"); resolve(null); return; }
      const position={lat,lng,city:""};
      setGps(position);
      try {
        const response=await fetch(`${API_URL}/api/geocode/reverse?lat=${lat}&lng=${lng}`);
        const result=await response.json();
        if (requestId!==generation.current) { resolve(null); return; }
        if (!response.ok || result.status!=="OK") throw new Error();
        const parts=result.results?.[0]?.address_components || [];
        position.city=parts.find(p=>p.types?.includes("locality"))?.long_name ||
          parts.find(p=>p.types?.includes("administrative_area_level_3"))?.long_name ||
          parts.find(p=>p.types?.includes("administrative_area_level_2"))?.long_name || "";
        setGps({...position});
        setStatus(position.city ? "" : "locationUnnamed");
      } catch { setStatus("locationProviderUnavailable"); }
      resolve(position);
    }, () => { if (requestId===generation.current) setStatus("locationDenied"); resolve(null); }, {timeout:10000,maximumAge:300000});
    });
    pending.current=task;
    task.finally(()=>{if(pending.current===task) pending.current=null;});
    return task;
  },[]);
  useEffect(() => {
    let active=true;
    if (route.pathname!=="/" && localStorage.getItem("token") && navigator.permissions?.query)
      navigator.permissions.query({name:"geolocation"})
      .then(permission => { if (active && permission.state==="granted") requestGps(); })
      .catch(()=>{});
    return () => {active=false;};
  },[requestGps,route.pathname]);
  return <Context.Provider value={{gps,manualCity,setManualCity,requestGps,status}}>{children}</Context.Provider>;
}
export function useLocationContext() { const value=useContext(Context); if (!value) throw new Error("LocationProvider missing"); return value; }
