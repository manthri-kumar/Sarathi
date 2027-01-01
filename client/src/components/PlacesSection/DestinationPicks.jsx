import { useEffect, useRef, useState } from "react";
import { API_URL } from "../../config";
import PlacesSection from "./PlacesSection";
import ReportIssue from "../ReportIssue";

const guides = [
  ["Madurai","Meenakshi Temple","https://madurai.nic.in/tourist-place/sri-meenakshi-sundareswarar-temple/"],
  ["Hampi","Virupaksha Temple","https://vijayanagara.nic.in/en/tourist-place/virupaksha-temple/"],
  ["Thanjavur","Brihadeeshwara Temple","https://thanjavur.nic.in/tourist-place/big-brihadeeshwara-temple/"],
];

export default function DestinationPicks({findNearby,city}) {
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
      const ranked=rows.filter(place=>place.reviewCount>0 && place.rating>0)
        .sort((a,b)=>b.reviewCount-a.reviewCount || b.rating-a.rating).slice(0,4);
      setPlaces(ranked);
      if (!ranked.length) setMessage("No reviewed matches. Try a wider category or another city.");
    } catch {
      if (!controller.signal.aborted) setMessage("City search is unavailable. Try again or open a district guide below.");
    } finally {if (!controller.signal.aborted) setLoading(false);}
  };
  return <section className="city-picks">
    <h2>Discover a city</h2>
    <form onSubmit={search} onChange={()=>{pending.current?.abort();setPlaces([]);setMessage("");setLoading(false);}}>
      <input aria-label="City to explore" placeholder={city || "City or town"} maxLength={100} value={term} onChange={e=>setTerm(e.target.value)}/>
      <select aria-label="Type of place" value={interest} onChange={e=>setInterest(e.target.value)}>
        <option value="">All attractions</option>
        {["Beach","Mountains","Nature","Adventure","Heritage","Spiritual","Family"].map(x=><option key={x} value={x.toLowerCase()}>{x}</option>)}
      </select>
      <button disabled={!term.trim() && !city} type="submit">{loading?"Searching…":"Find places"}</button>
      <button type="button" onClick={findNearby}>Use my location</button>
    </form>
    {message && <p role="status">{message}</p>}
    {places.length>0 && <PlacesSection title="Popular in this area" subtitle="Ordered by Google review count among these matches, then by rating." places={places}/>}
    <h3>Heritage picks</h3>
    <div className="guide-grid">{guides.map(([town,name,url])=><article key={town}>
      <small>{town}</small><h4>{name}</h4>
      <a href={url} rel="noreferrer" target="_blank">District guide ↗</a>
      <a href={"https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(name+", "+town)} rel="noreferrer" target="_blank">Map ↗</a>
    </article>)}</div>
    <a href="/trip-planner">Explore weekend trips by budget →</a>
    <ReportIssue area="recommendation" />
  </section>;
}
