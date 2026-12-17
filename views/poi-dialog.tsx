import { useEffect, useRef, useState } from "react";
import { IconMapPin, IconPencil, IconTrash, IconUser } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import { CategoryIcon } from "./categories";
import { categories, limits, type Place, type Poi, type Position } from "@/lib/poi";

type Props = {
  poi: Poi;
  onRoute: () => void;
  onClose: () => void;
  onChange: (pois: Poi[]) => void;
};

const primary = "h-11 bg-[#005c59] text-white hover:bg-[#004744]";

// Finds the position of a typed address via the address search:
// null if nothing matches, "unavailable" if the search itself failed.
async function locate(address: string): Promise<Position | null | "unavailable"> {
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      const response = await fetch("/api/search?q=" + encodeURIComponent(address));
      if (response.status === 429) {
        // The server allows one OpenStreetMap request per second.
        await new Promise((resolve) => setTimeout(resolve, 1100));
        continue;
      }
      if (!response.ok) break;
      const [first]: Place[] = await response.json();
      return first ? { lat: first.lat, lng: first.lng } : null;
    }
  } catch {}
  return "unavailable";
}

export function PoiDialog({ poi, onClose, onChange, onRoute }: Props) {
  const [mode, setMode] = useState<"info" | "form" | "delete">(poi.id ? "info" : "form");
  const [address, setAddress] = useState(poi.address);
  const [lookup, setLookup] = useState(poi.id ? "" : "Adresse wird gesucht …");
  const edited = useRef(false);
  // The address that belongs to the current position; only a different address moves the POI.
  const placed = useRef(poi.address);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (poi.id) return;
    const controller = new AbortController();
    async function resolve() {
      // OpenStreetMap is sometimes slow or busy, so try a few times before giving up.
      for (let attempt = 0; attempt < 3 && !edited.current; attempt++) {
        try {
          if (attempt) await new Promise((resolve) => setTimeout(resolve, 1500));
          const response = await fetch(`/api/pois/address?lat=${poi.lat}&lng=${poi.lng}`, {
            signal: controller.signal,
          });
          if (response.status === 404) break;
          if (!response.ok) continue;
          const result: string = await response.json();
          placed.current = result;
          if (!edited.current) setAddress(result);
          setLookup("");
          return;
        } catch {
          if (controller.signal.aborted) return;
        }
      }
      if (!controller.signal.aborted && !edited.current) setLookup("Bitte Adresse selbst eintragen.");
    }
    resolve();
    return () => controller.abort();
  }, [poi]);

  async function submit(form?: FormData) {
    setBusy(true);
    setError("");
    try {
      let position: Position | null = null;
      if (form && address.trim() !== placed.current.trim()) {
        const found = await locate(address.trim());
        if (found === "unavailable") {
          setError("Adresse konnte gerade nicht gesucht werden. Bitte erneut speichern.");
          return;
        }
        if (!found) {
          setError("Adresse nicht gefunden. Bitte Straße und Hausnummer in Karlsruhe prüfen.");
          return;
        }
        position = found;
      }
      const response = await fetch(poi.id ? "/api/pois/" + poi.id : "/api/pois", {
        method: !form ? "DELETE" : poi.id ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: form ? JSON.stringify({ ...poi, ...position, ...Object.fromEntries(form) }) : undefined,
      });
      if (!response.ok) {
        setError(
          response.status === 404
            ? "Dieser POI existiert nicht mehr. Bitte Seite neu laden."
            : response.status === 400
              ? "Bitte alle Felder ausfüllen."
              : "Änderung fehlgeschlagen. Bitte erneut versuchen.",
        );
        return;
      }
      onChange(await response.json());
      onClose();
    } catch {
      setError("Server nicht erreichbar. Bitte erneut versuchen.");
    } finally {
      setBusy(false);
    }
  }

  function cancel() {
    if (!poi.id || mode === "info") return onClose();
    setAddress(poi.address);
    setError("");
    setMode("info");
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent
        key={mode}
        showCloseButton={!busy}
        className="max-h-[90dvh] grid-cols-1 gap-5 overflow-y-auto rounded-3xl text-[#123532] [overflow-wrap:anywhere]"
      >
        <DialogTitle className="pr-9 text-xl leading-tight font-semibold">
          {mode === "info"
            ? poi.title
            : mode === "delete"
              ? "POI löschen?"
              : poi.id
                ? "POI bearbeiten"
                : "Neuer POI"}
        </DialogTitle>
        {mode === "info" ? (
          <>
            <div className="flex items-center gap-2 font-medium">
              <CategoryIcon category={poi.category} />
              {poi.category}
            </div>
            <DialogDescription className="whitespace-pre-wrap text-base text-foreground">
              {poi.description}
            </DialogDescription>
            <div className="grid gap-2 text-muted-foreground">
              <p className="flex gap-2">
                <IconMapPin className="size-5 shrink-0" />
                {poi.address}
              </p>
              <p className="flex gap-2">
                <IconUser className="size-5 shrink-0" />
                {poi.author}
              </p>
            </div>
            <Button className="action" onClick={onRoute}>
              Route hierher
            </Button>
            <div className="flex justify-end gap-2">
              <Button variant="destructive" className="h-11" onClick={() => setMode("delete")}>
                <IconTrash />
                Löschen
              </Button>
              <Button className={primary} onClick={() => setMode("form")}>
                <IconPencil />
                Bearbeiten
              </Button>
            </div>
          </>
        ) : mode === "delete" ? (
          <>
            <DialogDescription>
              „{poi.title}“ wird für alle dauerhaft von der Karte entfernt.
            </DialogDescription>
            <div className="flex justify-end gap-2">
              <Button variant="outline" className="h-11" disabled={busy} onClick={cancel}>
                Abbrechen
              </Button>
              <Button
                className="h-11 bg-red-700 text-white hover:bg-red-800"
                disabled={busy}
                onClick={() => submit()}
              >
                Löschen
              </Button>
            </div>
          </>
        ) : (
          <form
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              submit(new FormData(event.currentTarget));
            }}
          >
            <DialogDescription className="sr-only">Alle Felder sind erforderlich.</DialogDescription>
            <label className="grid gap-1.5 font-medium">
              Titel
              <Input
                className="h-11"
                name="title"
                defaultValue={poi.title}
                required
                maxLength={limits.title}
              />
            </label>
            <label className="grid gap-1.5 font-medium">
              Kategorie
              <NativeSelect
                className="w-full [&_select]:h-11 [&_select]:text-base"
                name="category"
                defaultValue={poi.id ? poi.category : ""}
                required
              >
                <option value="" disabled>
                  Kategorie wählen
                </option>
                {categories.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </NativeSelect>
            </label>
            <label className="grid gap-1.5 font-medium">
              Beschreibung
              <Textarea
                className="min-h-24"
                name="description"
                defaultValue={poi.description}
                required
                maxLength={limits.description}
              />
            </label>
            <div className="grid gap-1.5">
              <label className="grid gap-1.5 font-medium">
                Adresse
                <Input
                  className="h-11"
                  name="address"
                  value={address}
                  required
                  maxLength={limits.address}
                  onChange={(event) => {
                    edited.current = true;
                    setLookup("");
                    setAddress(event.target.value);
                  }}
                />
              </label>
              {lookup && (
                <span role="status" className="text-xs text-muted-foreground">
                  {lookup}
                </span>
              )}
              {!poi.id && (
                <a
                  className="w-fit text-xs text-muted-foreground underline"
                  href="https://www.openstreetmap.org/copyright"
                  target="_blank"
                  rel="noreferrer"
                >
                  © OpenStreetMap-Mitwirkende
                </a>
              )}
            </div>
            <label className="grid gap-1.5 font-medium">
              Autor:in
              <Input
                className="h-11"
                name="author"
                defaultValue={poi.author}
                required
                maxLength={limits.author}
              />
            </label>
            <div className="mt-1 flex justify-end gap-2">
              <Button type="button" className="h-11" variant="outline" disabled={busy} onClick={cancel}>
                Abbrechen
              </Button>
              <Button className={primary} disabled={busy}>
                Speichern
              </Button>
            </div>
          </form>
        )}
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
