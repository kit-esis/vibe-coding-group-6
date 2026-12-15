import { useCallback, useEffect, useRef, useState } from "react";
import { IconRoute, IconFocus2, IconMinus, IconPlus, IconX } from "@tabler/icons-react";
import type { Map, LeafletMouseEvent } from "leaflet";
import { CategoryFilter, PoiMarker } from "./categories";
import { Search } from "./search";
import { Tours } from "./tours";
import { RoutePanel, type Trip } from "./route";
import type { Category, Poi, Tour, Place } from "@/lib/poi";
import { PoiDialog } from "./poi-dialog";
import { Button } from "@/components/ui/button";

const cityCenter: [number, number] = [49.0094, 8.4044];
const initialZoom = 14;
const maxZoom = 19;

export function HomePage() {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<Map | null>(null);
  const [leaflet, setLeaflet] = useState<typeof import("leaflet") | null>(null);
  const [pois, setPois] = useState<Poi[] | null>(null);
  const [hidden, setHidden] = useState<Category[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Poi | null>(null);
  const [tours, setTours] = useState<Tour[]>([]);
  const [tourOpen, setTourOpen] = useState(false);
  const [draft, setDraft] = useState<Tour | null>(null);
  const [trip, setTrip] = useState<Trip | null>(null);
  const [tourError, setTourError] = useState(false);
  const [zoom, setZoom] = useState(initialZoom);

  useEffect(() => {
    // Leaflet accesses window when imported, so load it after hydration.
    const element = container.current!;
    let disposed = false;
    const observer = new ResizeObserver(() => map.current?.invalidateSize({ pan: true, animate: false }));
    import("leaflet").then((L) => {
      if (disposed) return;
      const instance = L.map(element, { zoomControl: false, maxZoom }).setView(cityCenter, initialZoom);
      map.current = instance;
      observer.observe(element);
      setLeaflet(L);
      instance.attributionControl.setPrefix(false);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom,
        attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap-Mitwirkende</a>',
      }).addTo(instance);
      instance.on("zoomend", () => setZoom(instance.getZoom()));
    });

    return () => {
      disposed = true;
      observer.disconnect();
      map.current?.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/pois", { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error();
        return response.json();
      })
      .then(setPois)
      .catch(() => {
        if (!controller.signal.aborted) setLoadError(true);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const instance = map.current;
    if (!instance || !selecting) return;
    function choose({ latlng }: LeafletMouseEvent) {
      setSelecting(false);
      setSelected({
        id: "",
        category: "Sonstiges",
        lat: latlng.lat,
        lng: latlng.wrap().lng,
        title: "",
        description: "",
        address: "",
        author: "",
      });
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setSelecting(false);
    }
    instance.on("click", choose);
    window.addEventListener("keydown", onKey);
    return () => {
      instance.off("click", choose);
      window.removeEventListener("keydown", onKey);
    };
  }, [selecting]);

  async function openTours() {
    setSelecting(false);
    setTourError(false);
    try {
      const response = await fetch("/api/tours");
      if (!response.ok) throw new Error();
      setTours(await response.json());
      setTourOpen(true);
    } catch {
      setTourError(true);
    }
  }

  const pick = useCallback(
    (poi: Poi) => {
      if (draft) {
        if (!draft.stops.includes(poi.id)) setDraft({ ...draft, stops: [...draft.stops, poi.id] });
      } else {
        setSelected(poi);
      }
    },
    [draft],
  );

  function focus(place: Place) {
    setSelecting(false);
    requestAnimationFrame(() => map.current?.invalidateSize().setView(place, 17, { animate: false }));
  }

  function go(place: Place, start: boolean) {
    setSelected(null);
    setTrip({ place, start });
    focus(place);
  }

  function showTour(tour: Tour) {
    const points = tour.stops.map((id) => pois?.find((p) => p.id === id)).filter((p): p is Poi => !!p);
    if (points.length !== tour.stops.length) {
      setTourOpen(false);
      setTourError(true);
      return;
    }
    setDraft(null);
    setTourOpen(false);
    setTrip({ tour, points });
    requestAnimationFrame(() =>
      map.current?.invalidateSize().fitBounds(
        points.map((p) => [p.lat, p.lng]),
        { padding: [40, 45], maxZoom: 17 },
      ),
    );
  }

  const stops = draft?.stops ?? (trip && "tour" in trip ? trip.tour.stops : []);
  return (
    <html lang="de">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>Karlsruhe | Stadtplan</title>
        <link rel="icon" href="/karlsruhe.svg" />
        <link rel="stylesheet" href="/styles.css" />
        <link rel="stylesheet" href="/leaflet.css" />
      </head>
      <body className="flex h-dvh flex-col text-[#123532]">
        <nav
          aria-label="Kartennavigation"
          className="relative z-10 flex shrink-0 flex-wrap items-center justify-between gap-y-2 bg-white p-2 shadow-sm md:h-18 md:flex-nowrap md:gap-3 md:px-4 xl:px-7"
        >
          <h1 className="flex items-center gap-1 text-lg max-[340px]:text-base min-[380px]:text-xl sm:gap-2 font-semibold tracking-tight sm:text-2xl">
            <img src="/karlsruhe.svg" alt="" className="size-8 max-[340px]:size-6 sm:size-10" />
            Karlsruhe
          </h1>
          {!draft && (
            <Search
              pois={pois ?? []}
              onPoi={(poi) => {
                setTrip(null);
                setHidden(hidden.filter((c) => c !== poi.category));
                focus(poi);
                setSelected(poi);
              }}
              onPlace={go}
            />
          )}
          <div className="flex items-center gap-1 lg:gap-3">
            <Button
              variant="secondary"
              aria-label="Stadtmitte"
              title="Stadtmitte"
              className="h-11 w-11 gap-2 bg-[#e6f4f1] px-0 text-[#005c59] hover:bg-[#d4ebe7] lg:w-auto lg:px-4"
              onClick={() => map.current?.setView(cityCenter, initialZoom)}
            >
              <IconFocus2 className="size-5" />
              <span className="hidden lg:inline">Stadtmitte</span>
            </Button>
            {!draft && (
              <>
                <Button
                  variant="outline"
                  aria-label="Touren"
                  title="Touren"
                  disabled={!leaflet}
                  className="size-11 px-0 sm:w-auto sm:px-3"
                  onClick={openTours}
                >
                  <IconRoute className="size-5" />
                  <span className="hidden sm:inline">Touren</span>
                </Button>
                <CategoryFilter hidden={hidden} onChange={setHidden} />
                <Button
                  className="h-11 max-[420px]:w-11 max-[420px]:px-0 bg-[#005c59] px-3 text-white hover:bg-[#004744] sm:px-4"
                  disabled={!leaflet || (!pois && !loadError)}
                  aria-label={selecting ? "Abbrechen" : "Neuer POI"}
                  title={selecting ? "Abbrechen" : "Neuer POI"}
                  onClick={() => {
                    setTrip(null);
                    setSelecting(!selecting);
                  }}
                >
                  {selecting ? (
                    <>
                      <IconX />
                      <span className="max-[420px]:hidden">Abbrechen</span>
                    </>
                  ) : (
                    <>
                      <IconPlus />
                      <span className="max-[420px]:hidden">Neuer POI</span>
                    </>
                  )}
                </Button>
              </>
            )}
          </div>
        </nav>
        <div className="flex min-h-0 flex-1 flex-col md:flex-row-reverse">
          <main className="relative min-h-0 min-w-0 flex-1">
            <div
              ref={container}
              role="region"
              aria-label="Interaktive Karte von Karlsruhe"
              className="inset-0 z-0"
              // Leaflet sets position: relative inline if it starts before the stylesheet loads.
              style={{ position: "absolute", cursor: selecting ? "crosshair" : undefined }}
            />
            {leaflet &&
              map.current &&
              pois
                ?.filter((poi) => draft || stops.includes(poi.id) || !hidden.includes(poi.category))
                .map((poi) => (
                  <PoiMarker
                    key={poi.id}
                    leaflet={leaflet}
                    map={map.current!}
                    poi={poi}
                    selecting={selecting}
                    onSelect={pick}
                    number={stops.indexOf(poi.id) + 1}
                  />
                ))}
            {(selecting || loadError || tourError) && (
              <p
                role="status"
                className="pointer-events-none absolute inset-x-3 top-4 mx-auto w-fit rounded-2xl bg-white px-4 py-3 text-center text-sm font-medium shadow-md"
              >
                {selecting
                  ? "Wähle eine Stelle auf der Karte."
                  : tourError
                    ? "Touren konnten nicht geladen werden. Bitte Seite neu laden."
                    : "POIs konnten nicht geladen werden. Bitte Seite neu laden."}
              </p>
            )}
            {selected && (
              <PoiDialog
                poi={selected}
                onRoute={() => go(selected, true)}
                onClose={() => setSelected(null)}
                onChange={(entries) => {
                  setPois(entries);
                  setLoadError(false);
                  setTrip(null);
                }}
              />
            )}
            <div className="absolute right-4 bottom-9 flex flex-col rounded-2xl bg-white shadow-md ring-1 ring-black/10 sm:right-7">
              <Button
                variant="ghost"
                size="icon"
                className="size-12 rounded-t-2xl rounded-b-none"
                aria-label="Vergrößern"
                disabled={zoom >= maxZoom}
                onClick={() => map.current?.zoomIn()}
              >
                <IconPlus className="size-5" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="size-12 rounded-t-none rounded-b-2xl"
                aria-label="Verkleinern"
                disabled={zoom <= 0}
                onClick={() => map.current?.zoomOut()}
              >
                <IconMinus className="size-5" />
              </Button>
            </div>
          </main>
          {tourOpen && (
            <Tours
              tours={tours}
              pois={pois ?? []}
              draft={draft}
              update={(entries) => {
                setTours(entries);
                if (trip && "tour" in trip && !entries.some((t) => t.id === trip.tour.id)) setTrip(null);
              }}
              edit={(tour) => {
                setTrip(null);
                setDraft(tour);
              }}
              show={showTour}
              close={() => {
                setTourOpen(false);
                setDraft(null);
              }}
            />
          )}
          {trip && leaflet && map.current && (
            <RoutePanel
              key={"tour" in trip ? trip.tour.id : [trip.place.lat, trip.place.lng, trip.start].join(",")}
              trip={trip}
              leaflet={leaflet}
              map={map.current}
              close={() => setTrip(null)}
            />
          )}
        </div>
        <script type="module" src="/client.js" />
      </body>
    </html>
  );
}
