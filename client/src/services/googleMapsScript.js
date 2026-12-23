export function loadGoogleMaps(key) {
  if (!key || key === "YOUR_API_KEY" || key.includes("%REACT_APP_")) return;
  if (document.querySelector('script[data-sarathi-maps]')) return;

  const url = new URL("https://maps.googleapis.com/maps/api/js");
  url.searchParams.set("key", key);
  url.searchParams.set("loading", "async");
  const script = document.createElement("script");
  script.src = url.toString();
  script.async = true;
  script.dataset.sarathiMaps = "true";
  document.head.appendChild(script);
}
