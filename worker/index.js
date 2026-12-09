/* ================================================================
   Routeberekening voor de prijscalculator (Cloudflare Worker)
   ----------------------------------------------------------------
   Alleen adressen onder /api/ komen hier binnen (zie wrangler.jsonc).
   Al de rest van de site blijft gewone bestanden uit dist/.

   GET /api/route?airport=LAT,LON&via=LAT,LON|LAT,LON&dir=out
     airport  de luchthaven
     via      ophaaladres en eventuele tussenstops, in volgorde
     dir      out  = Moda -> via -> luchthaven (wegbrengen, standaard)
              back = luchthaven -> via -> Moda (ophalen)

   Antwoord: de km van de vaste rit (Moda <-> luchthaven), de km
   van de rit langs de klant, en het verschil (de omweg).

   Google rekent hier ZONDER live verkeer (TRAFFIC_UNAWARE) en we
   sturen geen tijdstip mee. File op het moment van de aanvraag
   verandert de route en dus de prijs nooit.

   De Google-sleutel staat als geheime waarde GOOGLE_MAPS_API_KEY
   bij de Worker in Cloudflare, nooit in de code of de website.
   ================================================================ */

// Beringersteenweg 14, 3550 Heusden-Zolder: hier begint elke rit.
const MODA = { lat: 51.0271799, lon: 5.2654197 };

// Ophaaladres + tussenstops samen. Google rekent tot 10 tussenpunten
// aan het goedkoopste tarief.
const MAX_VIA = 6;

const GOOGLE_URL = "https://routes.googleapis.com/directions/v2:computeRoutes";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/route" || url.pathname === "/api/route/") {
      return handleRoute(request, env, url);
    }
    if (url.pathname.startsWith("/api/")) {
      return json({ ok: false, error: "onbekend" }, 404);
    }
    return env.ASSETS.fetch(request);
  },
};

async function handleRoute(request, env, url) {
  if (request.method !== "GET") return json({ ok: false, error: "alleen_get" }, 405);

  const airport = parsePoint(url.searchParams.get("airport"));
  if (!airport) return json({ ok: false, error: "luchthaven_ontbreekt" }, 400);

  const viaRaw = (url.searchParams.get("via") || "").split("|").filter(Boolean);
  if (viaRaw.length > MAX_VIA) return json({ ok: false, error: "te_veel_stops" }, 400);
  const via = viaRaw.map(parsePoint);
  if (via.some((p) => !p)) return json({ ok: false, error: "adres_ongeldig" }, 400);

  const back = url.searchParams.get("dir") === "back";

  if (!env.GOOGLE_MAPS_API_KEY) {
    return json({ ok: false, error: "geen_sleutel" }, 503);
  }

  const direct = back ? [airport, MODA] : [MODA, airport];
  const full = back ? [airport, ...via, MODA] : [MODA, ...via, airport];

  try {
    const [d0, d1] = await Promise.all([
      googleRoute(env, direct),
      via.length ? googleRoute(env, full) : null,
    ]);
    if (!d0 || (via.length && !d1)) return json({ ok: false, error: "geen_route" }, 422);

    const body = {
      ok: true,
      dir: back ? "back" : "out",
      direct_km: round1(d0.km),
      direct_min: Math.round(d0.min),
    };
    if (d1) {
      body.route_km = round1(d1.km);
      body.route_min = Math.round(d1.min);
      body.detour_km = round1(Math.max(0, d1.km - d0.km));
    }
    return json(body, 200);
  } catch (err) {
    return json({ ok: false, error: "google_fout", detail: String(err.message || err) }, 502);
  }
}

/* Eén route bij Google: snelste weg met de auto, zonder live verkeer.
   Geeft { km, min } terug, of null als er geen autoroute bestaat. */
async function googleRoute(env, points) {
  const wp = (p) => ({ location: { latLng: { latitude: p.lat, longitude: p.lon } } });
  const res = await fetch(GOOGLE_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": env.GOOGLE_MAPS_API_KEY,
      "X-Goog-FieldMask": "routes.distanceMeters,routes.duration",
    },
    body: JSON.stringify({
      origin: wp(points[0]),
      destination: wp(points[points.length - 1]),
      intermediates: points.slice(1, -1).map(wp),
      travelMode: "DRIVE",
      routingPreference: "TRAFFIC_UNAWARE",
      units: "METRIC",
    }),
  });

  if (!res.ok) {
    // Google's foutmelding doorgeven, zonder de sleutel.
    let msg = "HTTP " + res.status;
    try {
      const e = await res.json();
      if (e && e.error && e.error.message) msg += ": " + e.error.message;
    } catch (_) { /* geen JSON */ }
    throw new Error(msg);
  }

  const data = await res.json();
  const r = data && data.routes && data.routes[0];
  if (!r || typeof r.distanceMeters !== "number") return null;
  return { km: r.distanceMeters / 1000, min: parseInt(r.duration, 10) / 60 };
}

/* "51.02718,5.26542" -> { lat, lon }, of null als het geen geldig punt is. */
function parsePoint(s) {
  if (!s) return null;
  const parts = s.split(",");
  if (parts.length !== 2) return null;
  const lat = Number(parts[0]);
  const lon = Number(parts[1]);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  // Afronden op ongeveer een meter: nauwkeuriger heeft geen zin.
  return { lat: Math.round(lat * 1e5) / 1e5, lon: Math.round(lon * 1e5) / 1e5 };
}

function round1(x) {
  return Math.round(x * 10) / 10;
}

/* Geen Access-Control-Allow-Origin: andere websites kunnen deze
   berekening dus niet vanuit een browser gebruiken, onze eigen
   pagina's wel (zelfde adres). */
function json(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
