import { useEffect, useState } from "react";
import { IconWalk, IconBike, IconCar, IconX } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import { modes, type Mode, type Place, type Position, type Route, type Tour } from "@/lib/poi";

const icons = { foot: IconWalk, bike: IconBike, car: IconCar };
export function ModePicker({ value, onChange }: { value: Mode; onChange: (mode: Mode) => void }) {
  return (
    <div role="group" aria-label="Fortbewegungsart" className="flex rounded-2xl bg-muted p-1">
      {(Object.keys(modes) as Mode[]).map((key) => {
        const Icon = icons[key];
        return (
          <Button
            key={key}
            type="button"
            variant="ghost"
            aria-pressed={key === value}
            className="h-10 flex-1 rounded-xl px-1 text-xs aria-pressed:bg-white aria-pressed:shadow-sm"
            onClick={() => onChange(key)}
          >
            <Icon />
            {modes[key]}
          </Button>
        );
      })}
    </div>
  );
}

export type Trip = { tour: Tour; points: Place[] } | { place: Place; start: boolean };
type Props = {
  trip: Trip;
  leaflet: typeof import("leaflet");
  map: import("leaflet").Map;
  close: () => void;
};

function duration(seconds: number) {
  const min = Math.max(1, Math.round(seconds / 60));
  return min < 60 ? min + " Min." : Math.floor(min / 60) + " Std. " + (min % 60) + " Min.";
}

export function RoutePanel({ trip, leaflet, map, close }: Props) {
  const [mode, setMode] = useState<Mode>("tour" in trip ? trip.tour.mode : "foot");
  const [origin, setOrigin] = useState<Position>();
  const [route, setRoute] = useState<Route>();
  const [status, setStatus] = useState("");
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [locating, setLocating] = useState(false);

  function locate() {
    if (!navigator.geolocation)
      return setStatus("Standort nicht verfügbar. Öffne die App über HTTPS oder localhost.");
    setLocating(true);
    setStatus("Standort wird ermittelt …");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false);
        setOrigin({ lat: coords.latitude, lng: coords.longitude });
      },
      (error) => {
        setLocating(false);
        setStatus(
          error.code === 1
            ? "Standortzugriff verweigert. Erlaube den Standort in den Website-Einstellungen deines Browsers und versuche es erneut."
            : "Standort nicht verfügbar. Bitte prüfe die Ortungsdienste und versuche es erneut.",
        );
      },
      { timeout: 12000, enableHighAccuracy: true },
    );
  }

  useEffect(() => {
    if ("place" in trip && trip.start) locate();
  }, [trip]);

  useEffect(() => {
    const group = leaflet.layerGroup().addTo(map);
    const controller = new AbortController();
    const points = "tour" in trip ? trip.points : origin ? [origin, trip.place] : [trip.place];
    if ("place" in trip) {
      leaflet
        .circleMarker(trip.place, {
          radius: 9,
          color: "white",
          weight: 3,
          fillColor: "#b33b58",
          fillOpacity: 1,
        })
        .addTo(group);
      if (origin)
        leaflet
          .circleMarker(origin, { radius: 8, color: "white", fillColor: "#215bdb", fillOpacity: 1 })
          .addTo(group);
    }
    async function draw() {
      setFailed(false);
      setRoute(undefined);
      setStatus("Route wird berechnet …");
      try {
        const response = await fetch("/api/route", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode, points: points.map(({ lat, lng }) => ({ lat, lng })) }),
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        if (response.status === 422) {
          setFailed(true);
          return setStatus("Für diese Fortbewegungsart gibt es keine Verbindung.");
        }
        if (!response.ok) throw new Error();
        const result: Route = await response.json();
        if (controller.signal.aborted) return;
        leaflet
          .polyline(result.path, { color: "white", weight: 9, interactive: false })
          .addTo(group)
          .bringToBack();
        const line = leaflet
          .polyline(result.path, { color: "#3158d5", weight: 5, interactive: false })
          .addTo(group);
        map.invalidateSize();
        map.fitBounds(line.getBounds().extend(leaflet.latLngBounds(points)), {
          padding: [40, 45],
          maxZoom: 17,
        });
        setRoute(result);
        setStatus("");
      } catch {
        if (!controller.signal.aborted) {
          setFailed(true);
          setStatus("Route konnte nicht berechnet werden. Bitte erneut versuchen.");
        }
      }
    }
    if (points.length > 1) draw();
    return () => {
      controller.abort();
      group.remove();
    };
  }, [trip, mode, origin, retry, leaflet, map]);

  return (
    <aside className="map-panel">
      <div className="flex items-start justify-between gap-2">
        <h2 className="line-clamp-2 font-semibold break-words">
          {"tour" in trip ? trip.tour.name : trip.place.title}
        </h2>
        <Button className="size-10" variant="ghost" aria-label="Route ausblenden" onClick={close}>
          <IconX />
        </Button>
      </div>
      <ModePicker value={mode} onChange={setMode} />
      {status && (
        <p role="status" className="text-sm">
          {status}
        </p>
      )}
      {"place" in trip && !origin && (
        <Button className="action" disabled={locating} onClick={locate}>
          Route hierher
        </Button>
      )}
      {failed && (
        <Button variant="outline" onClick={() => setRetry(retry + 1)}>
          Erneut versuchen
        </Button>
      )}
      {route && (
        <div role="status" className="flex gap-5 text-lg font-semibold text-[#005c59]">
          <span>
            {route.distance < 1000
              ? Math.round(route.distance) + " m"
              : (route.distance / 1000).toLocaleString("de-DE", { maximumFractionDigits: 1 }) + " km"}
          </span>
          <span>ca. {duration(route.duration)}</span>
        </div>
      )}
      {"tour" in trip && (
        <ol className="grid gap-2 text-sm">
          {trip.points.map((p, i) => (
            <li key={i}>
              {i + 1}. {p.title}
            </li>
          ))}
        </ol>
      )}
      <p className="text-xs text-muted-foreground">
        Routing über{" "}
        <a
          className="underline"
          href="https://routing.openstreetmap.de/about.html"
          target="_blank"
          rel="noreferrer"
        >
          OSRM bei FOSSGIS
        </a>{" "}
        <a
          className="underline"
          href="https://www.openstreetmap.org/fixthemap"
          target="_blank"
          rel="noreferrer"
        >
          Karte verbessern
        </a>
      </p>
    </aside>
  );
}
