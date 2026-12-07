// One log line per API request, for finding automated traffic in Workers Logs.
// It records the network (ASN and its owner), country, Origin and a cut user
// agent, never the IP address, a cookie, a token or a request body.
export function trafficLine(request, action) {
  const cf = request.cf || {};
  const header = name => (request.headers.get(name) || '').slice(0, 160);
  return {
    traffic: action,
    method: request.method,
    asn: Number.isInteger(cf.asn) ? cf.asn : null,
    org: typeof cf.asOrganization === 'string' ? cf.asOrganization.slice(0, 80) : null,
    country: typeof cf.country === 'string' ? cf.country : null,
    origin: header('Origin') || null,
    ua: header('User-Agent') || null,
    lang: header('Accept-Language').slice(0, 40) || null,
  };
}
export function logTraffic(request, action) {
  try { console.log(JSON.stringify(trafficLine(request, action))); } catch { /* logging never fails a request */ }
}

// Headless scraping browsers that walked the whole API from hosting networks
// in Dec 2026 (Workers Logs: ~1.5k requests in 2 days, many ASNs). They are
// refused before any cache or D1 read.
const blockedAgents = /Lightpanda/i;
export function blockedAgent(request) {
  return blockedAgents.test(request.headers.get('User-Agent') || '');
}
