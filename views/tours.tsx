import { useState } from "react";
import { IconArrowUp, IconArrowDown, IconPencil, IconTrash, IconX, IconPlus } from "@tabler/icons-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { modes, type Poi, type Tour } from "@/lib/poi";
import { ModePicker } from "./route";

type Props = {
  tours: Tour[];
  pois: Poi[];
  draft: Tour | null;
  edit: (tour: Tour | null) => void;
  show: (tour: Tour) => void;
  update: (tours: Tour[]) => void;
  close: () => void;
};

export function Tours({ tours, pois, draft, edit, show, update, close }: Props) {
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(tour: Tour, remove = false) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(tour.id ? "/api/tours/" + tour.id : "/api/tours", {
        method: remove ? "DELETE" : tour.id ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: remove ? undefined : JSON.stringify(tour),
      });
      if (!response.ok) throw new Error();
      const next: Tour[] = await response.json();
      update(next);
      setConfirm("");
      if (!remove) show(tour.id ? next.find((t) => t.id === tour.id)! : next[next.length - 1]!);
    } catch {
      setError("Änderung fehlgeschlagen. Prüfe, ob die Orte noch vorhanden sind.");
    } finally {
      setBusy(false);
    }
  }

  if (!draft)
    return (
      <Dialog
        open
        onOpenChange={(open) => {
          if (!open && !busy) close();
        }}
      >
        <DialogContent className="max-h-[85dvh] grid-cols-1 gap-4 overflow-auto">
          <DialogTitle className="text-xl">Touren</DialogTitle>
          <DialogDescription>
            {tours.length ? "Wähle eine Tour für die Kartenansicht." : "Noch keine Touren gespeichert."}
          </DialogDescription>
          {tours.map((t) => (
            <div key={t.id} className="flex items-center gap-1">
              {confirm === t.id ? (
                <>
                  <p className="min-w-0 flex-1 break-words">„{t.name}“ löschen?</p>
                  <Button variant="ghost" disabled={busy} onClick={() => setConfirm("")}>
                    Abbrechen
                  </Button>
                  <Button variant="destructive" disabled={busy} onClick={() => submit(t, true)}>
                    Löschen
                  </Button>
                </>
              ) : (
                <>
                  <button
                    className="min-w-0 flex-1 rounded-xl p-2 text-left hover:bg-muted"
                    disabled={t.stops.length < 2}
                    onClick={() => show(t)}
                  >
                    <strong className="block break-words">{t.name}</strong>
                    <span className="text-muted-foreground">
                      {modes[t.mode]} mit {t.stops.length} {t.stops.length === 1 ? "Stopp" : "Stopps"}
                    </span>
                    {t.stops.length < 2 && (
                      <span className="block text-amber-800">Bitte weitere Orte hinzufügen.</span>
                    )}
                  </button>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={t.name + " bearbeiten"}
                    onClick={() => edit(t)}
                  >
                    <IconPencil />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={t.name + " löschen"}
                    onClick={() => setConfirm(t.id)}
                  >
                    <IconTrash />
                  </Button>
                </>
              )}
            </div>
          ))}
          {error && <p role="alert">{error}</p>}
          {pois.length < 2 && <p>Lege zuerst mindestens zwei Orte an.</p>}
          <Button
            className="action"
            disabled={pois.length < 2}
            onClick={() => edit({ id: "", name: "", mode: "foot", stops: [] })}
          >
            <IconPlus />
            Neue Tour
          </Button>
        </DialogContent>
      </Dialog>
    );

  function move(index: number, offset: number) {
    if (!draft) return;
    const stops = [...draft.stops];
    const to = index + offset;
    [stops[index], stops[to]] = [stops[to]!, stops[index]!];
    edit({ ...draft, stops });
  }

  return (
    <aside className="map-panel tour-editor">
      <div className="grid gap-3 overflow-y-auto">
        <h2 className="font-semibold">{draft.id ? "Tour bearbeiten" : "Neue Tour"}</h2>
        <Input
          aria-label="Tourname"
          placeholder="Tourname"
          className="h-11"
          value={draft.name}
          maxLength={120}
          onChange={(e) => edit({ ...draft, name: e.target.value })}
        />
        <ModePicker value={draft.mode} onChange={(mode) => edit({ ...draft, mode })} />
        <p className="text-sm">Wähle mindestens zwei Orte auf der Karte.</p>
        <ol>
          {draft.stops.map((id, i) => {
            const name = pois.find((p) => p.id === id)?.title;
            return (
              <li className="flex items-center py-1 text-sm" key={id}>
                <span className="min-w-0 flex-1 break-words">
                  {i + 1}. {name}
                </span>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={name + " nach oben"}
                  disabled={!i}
                  onClick={() => move(i, -1)}
                >
                  <IconArrowUp />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={name + " nach unten"}
                  disabled={i === draft.stops.length - 1}
                  onClick={() => move(i, 1)}
                >
                  <IconArrowDown />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={name + " entfernen"}
                  onClick={() => edit({ ...draft, stops: draft.stops.filter((s) => s !== id) })}
                >
                  <IconX />
                </Button>
              </li>
            );
          })}
        </ol>
        {error && <p role="alert">{error}</p>}
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="outline" className="h-11" disabled={busy} onClick={() => edit(null)}>
          Abbrechen
        </Button>
        <Button
          className="action"
          disabled={busy || !draft.name.trim() || draft.stops.length < 2}
          onClick={() => submit(draft)}
        >
          Speichern
        </Button>
      </div>
    </aside>
  );
}
