import { modes, type Mode, type Position } from "./poi";

let nextRequest = 0;

export async function route(request: Request) {
  const data = (await request.json().catch(() => null)) as { mode: Mode; points: Position[] } | null;
  if (
    !data ||
    typeof data.mode !== "string" ||
    !Object.hasOwn(modes, data.mode) ||
    !Array.isArray(data.points) ||
    data.points.length < 2 ||
    !data.points.every(
      (p) =>
        p &&
        Number.isFinite(p.lng) &&
        Math.abs(p.lng) <= 180 &&
        Number.isFinite(p.lat) &&
        Math.abs(p.lat) <= 90,
    )
  )
    return new Response(null, { status: 400 });

  const base = process.env.OSRM_URL || "https://routing.openstreetmap.de";
  const coords = data.points.map((p) => p.lng.toFixed(6) + "," + p.lat.toFixed(6)).join(";");
  const url = `${base}/routed-${data.mode}/route/v1/driving/${coords}?overview=full&geometries=geojson&steps=false`;
  const start = Math.max(Date.now(), nextRequest);
  if (start - Date.now() > 4000) return new Response(null, { status: 429 });
  nextRequest = start + 1050;
  await Bun.sleep(Math.max(0, start - Date.now()));
  if (request.signal.aborted) return new Response(null, { status: 408 });
  try {
    const response = await fetch(url, {
      headers: { "User-Agent": "Karlsruhe-StadtApp/1.0 (Routenplanung)" },
      signal: AbortSignal.timeout(12000),
    });
    const result = (await response.json()) as {
      code: string;
      routes?: {
        distance: number;
        duration: number;
        geometry: { coordinates: [number, number][] };
      }[];
    };
    const first = result.routes?.[0];
    if (!response.ok || !first)
      return new Response(null, { status: ["NoRoute", "NoSegment"].includes(result.code) ? 422 : 502 });
    return Response.json(
      {
        distance: first.distance,
        duration: first.duration,
        path: first.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return new Response(null, { status: 502 });
  }
}
