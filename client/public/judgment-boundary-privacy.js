/* Run before optional trackers. Inbound records and UTM values stay in memory only. */
(() => {
  if (location.pathname !== "/finops/judgment-boundary") return;
  const safe = new URLSearchParams();
  const query = new URLSearchParams(location.search);
  for (const key of ["utm_source","utm_medium","utm_campaign"]) {
    const value = query.get(key);
    if (value && /^[a-zA-Z0-9_. -]{1,100}$/.test(value)) safe.set(key,value);
  }
  window.__judgmentBoundaryLanding = {
    fragment:location.hash.length <= 12004 ? location.hash : "#invalid",
    search:safe.toString() ? "?" + safe.toString() : "",
  };
  if (location.search || location.hash) history.replaceState(history.state,"",location.pathname);
})();
