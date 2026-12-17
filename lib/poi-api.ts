import { categories, limits, type Place, type Poi, type Position } from "./poi";
import { db } from "./store";

function validPosition({ lat, lng }: Position) {
  return Number.isFinite(lat) && Math.abs(lat) <= 90 && Number.isFinite(lng) && Math.abs(lng) <= 180;
}

function parsePoi(value: unknown, id: string): Poi | null {
  if (!value || typeof value !== "object") return null;
  const input = value as Poi;
  if (!validPosition(input) || !categories.includes(input.category)) return null;
  for (const key of Object.keys(limits) as (keyof typeof limits)[]) {
    const field = input[key];
    if (typeof field !== "string" || !field.trim() || field.length > limits[key]) return null;
  }
  return {
    id,
    category: input.category,
    lat: input.lat,
    lng: input.lng,
    title: input.title.trim(),
    description: input.description.trim(),
    address: input.address.trim(),
    author: input.author.trim(),
  };
}

const list = db.query<Poi, []>("SELECT * FROM pois ORDER BY rowid");
const insert = db.query(`
  INSERT INTO pois (id, lat, lng, category, title, description, address, author)
  VALUES ($id, $lat, $lng, $category, $title, $description, $address, $author)
`);
const update = db.query(`
  UPDATE pois SET category = $category, lat = $lat, lng = $lng, title = $title, description = $description,
    address = $address, author = $author WHERE id = $id
`);
const remove = db.query("DELETE FROM pois WHERE id = ?");

export function listPois() {
  return Response.json(list.all(), { headers: { "Cache-Control": "no-store" } });
}

export async function changePoi(request: Request, id?: string) {
  if (request.method === "DELETE" && id) {
    if (!remove.run(id).changes) return new Response(null, { status: 404 });
  } else {
    if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
      return new Response(null, { status: 415 });
    }
    const poi = parsePoi(await request.json().catch(() => null), id ?? crypto.randomUUID());
    if (!poi) return new Response(null, { status: 400 });
    const statement = id ? update : insert;
    if (!statement.run(poi).changes) return new Response(null, { status: 404 });
  }
  return listPois();
}

const cache = new Map<string, string>();
let nextLookup = 0;

// Nominatim allows one request per second for the whole server. Requests wait for their
// turn instead of failing right away; only a long queue is rejected with false.
async function waitForTurn() {
  const now = Date.now();
  const turn = Math.max(now, nextLookup);
  if (turn - now > 4000) return false;
  nextLookup = turn + 1000;
  await Bun.sleep(turn - now);
  return true;
}

export async function lookupAddress(request: Request) {
  const params = new URL(request.url).searchParams;
  const lat = Number(params.get("lat") || NaN);
  const lng = Number(params.get("lng") || NaN);
  if (!validPosition({ lat, lng })) return new Response(null, { status: 400 });

  const key = lat.toFixed(5) + "," + lng.toFixed(5);
  if (cache.has(key)) return Response.json(cache.get(key));
  if (!(await waitForTurn())) return new Response(null, { status: 429 });

  const url = new URL(process.env.NOMINATIM_URL || "https://nominatim.openstreetmap.org/reverse");
  url.search = new URLSearchParams({
    lat: String(lat),
    lon: String(lng),
    format: "jsonv2",
    "accept-language": "de",
  }).toString();
  try {
    const response = await fetch(url, {
      headers: { "User-Agent": "Karlsruhe-StadtApp/1.0 (POI-Editor)" },
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) return new Response(null, { status: 502 });
    const result = (await response.json()) as { display_name?: string; address?: Record<string, string> };
    const a = result.address;
    const street = a?.road || a?.pedestrian || a?.square || a?.footway || a?.path;
    const address = street
      ? [
          [street, a?.house_number].filter(Boolean).join(" "),
          [a?.postcode, a?.city || a?.town || a?.village].filter(Boolean).join(" "),
        ]
          .filter(Boolean)
          .join(", ")
      : result.display_name;
    if (!address) return new Response(null, { status: 404 });
    if (cache.size >= 500) cache.delete(cache.keys().next().value!);
    cache.set(key, address);
    return Response.json(address);
  } catch {
    return new Response(null, { status: 502 });
  }
}

type SearchResult = {
  name?: string;
  display_name: string;
  lat: string;
  lon: string;
  address: Record<string, string>;
};

// Turns a Nominatim hit into a short title ("Kaiserstraße 12") and a detail line
// ("76131 Karlsruhe · Innenstadt-Ost") instead of the full display_name chain.
function formatPlace(r: SearchResult): Place {
  const a = r.address;
  const street = a.road || a.pedestrian || a.square || a.footway || a.path;
  const streetLine = street ? [street, a.house_number].filter(Boolean).join(" ") : "";
  const title = (a.house_number && streetLine) || r.name || streetLine || r.display_name.split(",")[0]!;
  const town = [a.postcode, a.city || a.municipality].filter(Boolean).join(" ");
  const district = a.city_district || a.suburb;
  const detail = [title === streetLine ? "" : streetLine, town, district].filter(Boolean).join(" · ");
  return { title, detail, lat: Number(r.lat), lng: Number(r.lon) };
}

export async function searchAddresses(request: Request) {
  const q = new URL(request.url).searchParams.get("q")?.trim();
  if (!q || q.length > 180) return new Response(null, { status: 400 });
  const key = "search:" + q.toLowerCase();
  if (cache.has(key)) return Response.json(JSON.parse(cache.get(key)!));
  if (!(await waitForTurn())) return new Response(null, { status: 429 });
  const url = new URL("search", process.env.NOMINATIM_URL || "https://nominatim.openstreetmap.org/reverse");
  url.search = new URLSearchParams({
    q: /karlsruhe/i.test(q) ? q : q + ", Karlsruhe",
    format: "jsonv2",
    "accept-language": "de",
    viewbox: "8.27,49.10,8.56,48.93",
    bounded: "1",
    addressdetails: "1",
    limit: "8",
    countrycodes: "de",
  }).toString();
  try {
    const response = await fetch(url, {
      headers: { "User-Agent": "Karlsruhe-StadtApp/1.0 (Ortssuche)" },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return new Response(null, { status: 502 });
    const results = (await response.json()) as SearchResult[];
    const places: Place[] = [];
    const seen = new Set<string>();
    for (const r of results) {
      if (r.address.city !== "Karlsruhe" && r.address.municipality !== "Karlsruhe") continue;
      const place = formatPlace(r);
      // Nominatim often returns several buildings at the same address; show it once.
      const id = place.title + "|" + place.detail;
      if (seen.has(id)) continue;
      seen.add(id);
      places.push(place);
    }
    if (cache.size >= 500) cache.delete(cache.keys().next().value!);
    cache.set(key, JSON.stringify(places));
    return Response.json(places);
  } catch {
    return new Response(null, { status: 502 });
  }
}
