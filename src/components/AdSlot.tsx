// Placeholder for an ad unit. When you sign up with an ad network (e.g. Google
// AdSense), put its snippet here and add its script tag to index.html.
// Until VITE_ADS_ENABLED=true is set at build time, nothing is shown to visitors.

export function AdSlot({ id }: { id: string }) {
  if (import.meta.env.VITE_ADS_ENABLED === "true") {
    return <div className="ad-slot" data-ad-slot={id} />;
  }
  if (import.meta.env.DEV) {
    return <div className="ad-slot placeholder">Ad slot “{id}” (hidden in production until ads are enabled)</div>;
  }
  return null;
}
