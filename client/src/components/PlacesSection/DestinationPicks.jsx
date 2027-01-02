import { useEffect, useRef, useState } from "react";
import { API_URL } from "../../config";
import PhotoCards from "./PhotoCards";
import ReportIssue from "../ReportIssue";
import { useTranslation } from "react-i18next";

export default function DestinationPicks({findNearby,city}) {
  const {t}=useTranslation();
  const [term,setTerm]=useState("");
  const [interest,setInterest]=useState("");
  const [places,setPlaces]=useState([]);
  const [message,setMessage]=useState("");
  const [loading,setLoading]=useState(false);
  const pending=useRef();
  useEffect(()=>()=>pending.current?.abort(),[]);
  const search = async event => {
    event.preventDefault();
    pending.current?.abort();
    const controller = pending.current=new AbortController();
    setLoading(true);setMessage("");setPlaces([]);
    try {
      const params=new URLSearchParams({city:term.trim() || city,category:interest,limit:"12"});
      const response=await fetch(API_URL+"/api/places/search?"+params,{signal:controller.signal});
      if (!response.ok) throw new Error();
      const rows=await response.json();
      if (controller.signal.aborted) return;
      setPlaces(rows.slice(0, 4));
      if (!rows.length) setMessage("discoveryEmpty");
    } catch {
      if (!controller.signal.aborted) setMessage("discoveryFailure");
    } finally {if (!controller.signal.aborted) setLoading(false);}
  };
  return <section className="city-picks">
    <h2>{t("discoveryTitle")}</h2>
    <form onSubmit={search} onChange={()=>{pending.current?.abort();setPlaces([]);setMessage("");setLoading(false);}}>
      <input aria-label={t("cityForDiscovery")} placeholder={city || t("cityForDiscovery")} maxLength={100} value={term} onChange={e=>setTerm(e.target.value)}/>
      <select aria-label={t("discoveryType")} value={interest} onChange={e=>setInterest(e.target.value)}>
        <option value="">{t("discoveryAll")}</option>
        {["beach","mountains","nature","adventure","heritage","spiritual","family"].map(x=><option key={x} value={x}>{t("discoveryInterest."+x)}</option>)}
      </select>
      <button disabled={!term.trim() && !city} type="submit">{t(loading ? "loading" : "discoveryFind")}</button>
      <button type="button" onClick={findNearby}>{t("useGps")}</button>
    </form>
    {message && <p role="status">{t(message)}</p>}
    {places.length>0 && <PhotoCards kind="places" places={places}/>}
    <ReportIssue area="recommendation" />
  </section>;
}
