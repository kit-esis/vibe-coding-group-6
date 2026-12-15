import { useEffect, useRef, useState } from "react";
import { IconList, IconSearch, IconX, IconDirections } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import type { Place, Poi } from "@/lib/poi";
import { CategoryIcon } from "./categories";

type Props = {
  pois: Poi[];
  onPoi: (poi: Poi) => void;
  onPlace: (place: Place, route: boolean) => void;
};

export function Search({ pois, onPoi, onPlace }: Props) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [places, setPlaces] = useState<Place[]>([]);
  const [status, setStatus] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const pending = useRef<AbortController | null>(null);
  const term = query.trim().toLocaleLowerCase("de");
  const matches = pois
    .filter((p) =>
      [p.title, p.category, p.address, p.description].some((s) => s.toLocaleLowerCase("de").includes(term)),
    )
    .sort((a, b) => a.title.localeCompare(b.title, "de"));

  useEffect(() => {
    function outside(e: PointerEvent) {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      pending.current?.abort();
    };
  }, []);

  function reset(value: string) {
    pending.current?.abort();
    setPlaces([]);
    setQuery(value);
    setStatus("");
  }

  async function search() {
    setOpen(true);
    if (!term) return;
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setStatus("Adressen werden gesucht …");
    setPlaces([]);
    try {
      const response = await fetch("/api/search?q=" + encodeURIComponent(query.trim()), {
        signal: controller.signal,
      });
      if (response.status === 429) return setStatus("Bitte kurz warten und erneut suchen.");
      if (!response.ok) throw new Error();
      const results: Place[] = await response.json();
      if (!controller.signal.aborted) {
        setPlaces(results);
        setStatus(results.length ? "" : "Keine Adressen gefunden.");
      }
    } catch {
      if (!controller.signal.aborted) setStatus("Adresssuche derzeit nicht verfügbar.");
    }
  }

  return (
    <div
      ref={root}
      className="relative order-last w-full min-w-0 md:order-none md:max-w-lg md:flex-1"
      onKeyDown={(e) => {
        if (e.key === "Escape") setOpen(false);
      }}
    >
      <form
        className="flex items-center rounded-full bg-[#f1f5f4] focus-within:ring-2 focus-within:ring-teal-700"
        onSubmit={(e) => {
          e.preventDefault();
          search();
        }}
      >
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11"
          aria-label="Ortsliste"
          title="Ortsliste"
          aria-expanded={open}
          onClick={() => {
            reset("");
            setOpen(!open || !!query);
          }}
        >
          <IconList className="size-5" />
        </Button>
        <input
          aria-label="Orte und Adressen suchen"
          placeholder="Orte und Adressen suchen"
          className="h-11 min-w-0 flex-1 outline-none md:text-sm"
          value={query}
          maxLength={180}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            reset(e.target.value);
            setOpen(true);
          }}
        />
        {(open || query) && (
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label="Suche schließen"
            onClick={() => {
              reset("");
              setOpen(false);
            }}
          >
            <IconX />
          </Button>
        )}
        <Button variant="ghost" size="icon" className="size-11" aria-label="Suchen">
          <IconSearch className="size-5" />
        </Button>
      </form>
      {open && (
        <section className="absolute inset-x-0 top-full mt-2 max-h-[calc(100dvh-9rem)] overflow-y-auto rounded-2xl bg-white p-3 text-sm shadow-xl ring-1 ring-black/5">
          <h2 className="px-2 py-1 font-semibold">Meine Orte</h2>
          {!matches.length && (
            <p className="p-2 text-muted-foreground">
              {term ? "Keine passenden Orte." : "Noch keine Orte gespeichert."}
            </p>
          )}
          <div className={term ? "max-h-[28dvh] overflow-y-auto" : ""}>
            {matches.map((p) => (
              <button
                key={p.id}
                className="flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-muted"
                onClick={() => {
                  setOpen(false);
                  onPoi(p);
                }}
              >
                <span className="shrink-0">
                  <CategoryIcon category={p.category} />
                </span>
                <span className="min-w-0 break-words">
                  <strong className="block">{p.title}</strong>
                  <span className="block text-xs text-[#005c59]">{p.category}</span>
                  {p.address}
                </span>
              </button>
            ))}
          </div>
          {term && (
            <>
              <h2 className="mt-2 px-2 py-1 font-semibold">Adressen</h2>
              {!places.length && (
                <p className="p-2 text-muted-foreground" role="status">
                  {status || "Mit Enter oder der Lupe in Karlsruhe suchen."}
                </p>
              )}
              {places.map((place, i) => (
                <div key={i} className="rounded-xl p-2 hover:bg-muted">
                  <button
                    className="block w-full text-left"
                    onClick={() => {
                      setOpen(false);
                      onPlace(place, false);
                    }}
                  >
                    <strong className="block">{place.title}</strong>
                    {place.detail && <span className="block text-xs text-muted-foreground">{place.detail}</span>}
                  </button>
                  <Button
                    className="px-0 text-[#005c59]"
                    variant="link"
                    onClick={() => {
                      setOpen(false);
                      onPlace(place, true);
                    }}
                  >
                    <IconDirections />
                    Route hierher
                  </Button>
                </div>
              ))}
            </>
          )}
        </section>
      )}
    </div>
  );
}
