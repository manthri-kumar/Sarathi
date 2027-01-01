import React, { useEffect, useState } from "react";
import ReportIssue from "../ReportIssue";

const headings = {
  en: {historical:"Historical account", tradition:"Religious tradition", disputed:"Disputed account", operational:"Visitor information", reference:"Supplementary source", listen:"Listen to the original passage", stop:"Stop narration", empty:"No matching source passage was found for this temple."},
  hi: {historical:"ऐतिहासिक विवरण", tradition:"धार्मिक परंपरा", disputed:"विवादित विवरण", operational:"आगंतुक जानकारी", reference:"पूरक स्रोत", listen:"मूल अंश सुनें", stop:"रोकें", empty:"इस मंदिर के लिए संबंधित स्रोत नहीं मिला।"},
  te: {historical:"చారిత్రక వివరణ",tradition:"మత సంప్రదాయం",disputed:"వివాదాస్పద వివరణ",operational:"సందర్శన సమాచారం",reference:"అనుబంధ ఆధారం", listen:"మూలపాఠం వినండి", stop:"ఆపండి", empty:"ఈ ఆలయానికి సంబంధించిన ఆధారం దొరకలేదు."}
};

export default function HeritagePanel({ enriched, tab, loading, name, failed }) {
  const [language,setLanguage] = useState("en");
  const [reading,setReading] = useState(null);
  const [notice,setNotice] = useState("");
  const labels = headings[language];
  const synth = window.speechSynthesis;
  useEffect(() => () => { if (reading != null) synth?.cancel(); }, [reading,synth]);
  if (loading) return <p role="status">Checking sources for {name}…</p>;
  const evidence = enriched?.evidence;
  const claims = (evidence?.claims || []).filter(c => tab==="history" ?
    !["festival","ritual","visiting"].includes(c.topic) : c.topic+"s"===tab);
  const narrate = (text,index) => {
    synth.cancel();
    if (reading===index) { setReading(null); return; }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = /[\u0c00-\u0c7f]/.test(text) ? "te-IN" : /[\u0900-\u097f]/.test(text) ? "hi-IN" : "en-IN";
    utterance.onend = () => setReading(prev => prev===index ? null : prev);
    utterance.onerror = event => {
      if (!["canceled","interrupted"].includes(event.error)) {
        setNotice("No compatible voice was available on this device."); setReading(null);
      }
    };
    setNotice(""); setReading(index); synth.speak(utterance);
  };
  return <section className="tdp-section heritage-panel">
    <label>Guide language <select value={language} onChange={e=>setLanguage(e.target.value)}>
      <option value="en">English</option><option value="hi">हिंदी</option><option value="te">తెలుగు</option>
    </select></label>
    <p>Passages appear in the source language. Confirm current visiting arrangements with the temple.</p>
    {notice && <p role="status">{notice}</p>}
    {failed ? <p role="alert">The sources could not be reached. Try opening this temple again.</p> :
      !claims.length && <p role="status" lang={language}>{labels.empty}</p>}
    {evidence?.missing?.some(item=>item.includes("disagree")) && <p>Sources disagree. Conflicting details were withheld.</p>}
    {tab==="history" && enriched?.timeline?.length>0 && <details><summary>Historical timeline</summary>
      {enriched.timeline.map((event,i)=><details key={i}><summary>{event.title}</summary><p>{event.description}</p></details>)}</details>}
    {claims.map((claim,index) => <article key={index}>
      <h3 lang={language}>{labels[claim.claimType]}{claim.uncertainty && " · "+labels.reference}</h3>
      <p>{claim.text}</p>
      <ReportIssue area="history" source={evidence.sources.find(doc=>claim.supportingSourceIds.includes(doc.sourceId))}/>
      {evidence.sources.filter(doc => claim.supportingSourceIds.includes(doc.sourceId) && /^https:\/\//i.test(doc.url)).map(doc =>
        <p key={doc.sourceId}><a target="_blank" rel="noreferrer" href={doc.url}>{doc.domain} ↗</a> · Retrieved {new Date(doc.retrievedAt).toLocaleDateString()}</p>)}
      {synth && window.SpeechSynthesisUtterance && <button type="button" onClick={()=>narrate(claim.text,index)}>{reading===index?labels.stop:labels.listen}</button>}
    </article>)}
  </section>;
}
