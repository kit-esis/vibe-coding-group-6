import { db } from "./store";
import { modes, type Tour } from "./poi";

const all = db.query<Omit<Tour, "stops">, []>("SELECT * FROM tours ORDER BY rowid");
const stops = db.query<{ poi: string }, [string]>(
  "SELECT poi FROM tour_stops WHERE tour = ? ORDER BY ordinal",
);

export function listTours() {
  const tours = all.all().map((tour) => ({ ...tour, stops: stops.all(tour.id).map((row) => row.poi) }));
  return Response.json(tours, { headers: { "Cache-Control": "no-store" } });
}

const save = db.transaction((tour: Tour, editing: boolean) => {
  const { id, name, mode, stops } = tour;
  if (editing) {
    if (!db.query("UPDATE tours SET name=?, mode=? WHERE id=?").run(name, mode, id).changes) return 404;
    db.query("DELETE FROM tour_stops WHERE tour=?").run(id);
  } else {
    db.query("INSERT INTO tours (id,name,mode) VALUES (?,?,?)").run(id, name, mode);
  }
  const insert = db.query("INSERT INTO tour_stops (tour,poi,ordinal) VALUES (?,?,?)");
  stops.forEach((poi, index) => insert.run(id, poi, index));
  return 200;
});

export async function changeTour(request: Request, id?: string) {
  if (request.method === "DELETE" && id) {
    if (!db.query("DELETE FROM tours WHERE id=?").run(id).changes) return new Response(null, { status: 404 });
  } else {
    if (!request.headers.get("content-type")?.startsWith("application/json"))
      return new Response(null, { status: 415 });
    const data = (await request.json().catch(() => null)) as Tour | null;
    if (
      !data ||
      typeof data.name !== "string" ||
      !data.name.trim() ||
      data.name.length > 120 ||
      typeof data.mode !== "string" ||
      !Object.hasOwn(modes, data.mode) ||
      !Array.isArray(data.stops) ||
      data.stops.length < 2 ||
      new Set(data.stops).size !== data.stops.length ||
      !data.stops.every(
        (stop) => typeof stop === "string" && db.query("SELECT id FROM pois WHERE id=?").get(stop),
      )
    ) {
      return new Response(null, { status: 400 });
    }
    const status = save({ ...data, id: id ?? crypto.randomUUID(), name: data.name.trim() }, !!id);
    if (status !== 200) return new Response(null, { status });
  }
  return listTours();
}
