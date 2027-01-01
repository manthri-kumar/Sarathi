import React, { useEffect, useState } from "react";
import axios from "axios";
import { API_URL } from "../config";

const request = token => ({ headers: { Authorization: "Bearer " + token } });
const trips = API_URL + "/api/trips/";
const inr = paise => (paise / 100).toLocaleString("en-IN", {style:"currency",currency:"INR"});
function exportText(name, content) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type:"text/plain;charset=utf-8" }));
  a.download = name + ".txt";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function TravelPassport({ token, version }) {
  const [entries,setEntries] = useState(null);
  const [error,setError] = useState(false);
  useEffect(() => {
    const abort = new AbortController();
    setError(false);
    axios.get(trips+"passport/list",{...request(token),signal:abort.signal})
      .then(({data}) => setEntries(data)).catch(() => { if (!abort.signal.aborted) setError(true); });
    return () => abort.abort();
  },[token,version]);
  return <details className="private-journey">
    <summary>Travel passport · Private</summary>
    {error ? <p role="alert">Could not load your passport. Reload to retry.</p> : !entries ? <p>Loading…</p> :
      entries.length ? <ol>{entries.map(t => <li key={t.id}>
        <a href={"#trip-"+t.id}>{t.title || "Saved trip"}</a> · Confirmed {new Date(t.confirmed).toLocaleDateString()}
      </li>)}</ol> : <p>Mark a trip complete in Journey mode to add it here.</p>}
    <p>Only trips you confirm appear here, newest first. Up to 100 recent confirmations.</p>
  </details>;
}

export default function PrivateJourney({trip, token, refresh}) {
  const url = trips + trip._id + "/journey";
  const [data,setData] = useState(null);
  const [error,setError] = useState("");
  const [saved,setSaved] = useState(false);
  const [busy,setBusy] = useState(false);
  const [label,setLabel] = useState("");
  const [amount,setAmount] = useState("");
  useEffect(() => {
    const abort = new AbortController();
    axios.get(url,{ ...request(token), signal:abort.signal }).then(({data}) => setData(data))
      .catch(() => { if (!abort.signal.aborted) setError("Could not load your private journal. Close and retry."); });
    return () => abort.abort();
  }, [url,token]);
  if (!data) return <p role="status">{error || "Opening your journey…"}</p>;
  const schedule = trip.itinerary?.schedule;
  const slots = Array.isArray(schedule) ? schedule.flatMap(day => (Array.isArray(day?.slots) ? day.slots : [])
    .filter(slot => slot?.place?.name).map(slot => ({...slot.place, when:["Day "+day.day, slot.start || slot.time].join(" ")}))) : [];
  const stops = (slots.length ? slots : trip.places || []).filter(p=>typeof p?.name === "string")
    .map((p,i) => ({...p,key:JSON.stringify([p.placeId || p.name,p.when || "",i]).slice(0,300)}));
  const pending = stops.filter(p=>!data.visited.includes(p.key));
  const next = pending[0];
  const location = [next?.name,trip.destination].filter(Boolean).join(", ");
  const total = data.expenses.reduce((sum,e)=>sum+e.paise,0);
  const budget = /^\d{1,9}(\.\d{1,2})?$/.test(trip.budget) ? Math.round(Number(trip.budget)*100) : null;
  function change(patch) {
    setData({...data,...patch});
    setSaved(false);
    setError("");
  }
  function add() {
    if (!label.trim() || !/^\d{1,8}(\.\d{1,2})?$/.test(amount) || +amount<=0 || +amount>10000000)
      return setError("Enter a label and a positive amount with up to two decimal places.");
    change({expenses:[...data.expenses,{label:label.trim(),paise:Math.round(+amount*100)}]});
    setLabel(""); setAmount("");
  }
  async function save(complete) {
    if (label || amount) return setError("Add or clear the expense first.");
    setBusy(true);
    try {
      const response = await axios.put(url,{ ...data, complete },request(token));
      setData(response.data); setSaved(true); setError(""); refresh();
    } catch (e) {
      setError(e.response?.status === 409 ? "Journal changed elsewhere. Copy your changes before reopening." : "Could not save this journal. Retry.");
    } finally { setBusy(false); }
  }
  return <fieldset className="private-journey" disabled={busy}>
    <legend>Private journey</legend>
    <p>{data.completedAt ? "Completion confirmed" : "In your journal"} · {stops.length-pending.length} of {stops.length} stops visited</p>
    {next && <strong>Next · {next.name}</strong>}
    {stops.map(p=><label key={p.key}><input type="checkbox" checked={data.visited.includes(p.key)}
      onChange={e=>change({visited:e.target.checked ? [...data.visited,p.key] : data.visited.filter(v=>v!==p.key)})}/>
      {p.when} {p.name}</label>)}
    {Array.isArray(trip.itinerary?.journeys) && trip.itinerary.journeys.map((leg,i)=>
      <p key={i}>{i ? "Return" : "Outbound"} · {Number.isFinite(leg?.minutes) ? leg.minutes+" min planned" : "Time unavailable"} · Live status unavailable</p>)}
    {location && <nav aria-label="Search Google Maps">{["Directions","Restaurants","Restrooms","Attractions"].map(q=>
      <a key={q} target="_blank" rel="noreferrer" href={"https://www.google.com/maps/" +
        (q==="Directions" ? "dir/?api=1&destination="+encodeURIComponent(location) : "search/?api=1&query="+encodeURIComponent(q+" near "+location))}>{q}</a>)}</nav>}
    <h4>Actual expenses · entered by you</h4>
    {data.expenses.map((e,i)=><p key={i}>{e.label} · {inr(e.paise)} <button type="button"
      aria-label={"Remove "+e.label} onClick={()=>change({expenses:data.expenses.filter((_,j)=>j!==i)})}>Remove</button></p>)}
    <p>Recorded {inr(total)}{budget !== null && " · "+inr(Math.abs(budget-total))+(total>budget?" over budget":" left after recorded spend")}</p>
    <label>Expense label<input maxLength={60} value={label} onChange={e=>setLabel(e.target.value)}/></label>
    <label>Paid in INR<input inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
    <button disabled={data.expenses.length>=100} onClick={add}>Add expense</button>
    <label>Private memories<textarea rows={3} maxLength={1500} value={data.memory} onChange={e=>change({memory:e.target.value})}/></label>
    {error && <p role="alert">{error}</p>}
    {saved && <p role="status">Journal saved</p>}
    <button onClick={()=>save(Boolean(data.completedAt))}>Save journal</button>
    <button onClick={()=>save(!data.completedAt)}>{data.completedAt?"Undo completion":"Confirm trip completed"}</button>
    <p>Offline files stay on this device after sign-out. Excludes notes, costs and live details.</p>
    <button onClick={()=>exportText("itinerary",[trip.destination,...stops.map(p=>[p.when,p.name].filter(Boolean).join(" "))].join("\n"))}>Download stop list</button>
    {data.completedAt && <button onClick={()=>exportText("summary",[trip.destination,...stops.filter(p=>data.visited.includes(p.key)).map(p=>p.name)].join("\n"))}>Export visited places to share</button>}
  </fieldset>;
}
