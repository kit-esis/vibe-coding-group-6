import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  IconBuildingCastle,
  IconTrees,
  IconToolsKitchen2,
  IconCoffee,
  IconMasksTheater,
  IconSchool,
  IconMapPin,
  IconFilter,
} from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { categories, type Category, type Poi } from "@/lib/poi";

const styles = {
  Sehenswürdigkeit: { color: "#b33b58", Icon: IconBuildingCastle },
  Park: { color: "#247745", Icon: IconTrees },
  Restaurant: { color: "#c34a0a", Icon: IconToolsKitchen2 },
  Café: { color: "#87502e", Icon: IconCoffee },
  Kultur: { color: "#7943bd", Icon: IconMasksTheater },
  Bildung: { color: "#225fc1", Icon: IconSchool },
  Sonstiges: { color: "#005c59", Icon: IconMapPin },
};

export function CategoryIcon({ category, pin = false }: { category: Category; pin?: boolean }) {
  const { color, Icon } = styles[category];
  return (
    <span
      style={{ backgroundColor: color }}
      className={
        pin
          ? "absolute top-0 left-1 grid size-8 -rotate-45 place-items-center rounded-full rounded-bl-none border-2 border-white shadow-md"
          : "grid size-7 place-items-center rounded-full"
      }
    >
      <Icon aria-hidden className={pin ? "size-5 rotate-45 text-white" : "size-4 text-white"} />
    </span>
  );
}

type MarkerProps = {
  leaflet: typeof import("leaflet");
  map: import("leaflet").Map;
  poi: Poi;
  number?: number;
  selecting: boolean;
  onSelect: (poi: Poi) => void;
};

export function PoiMarker({ leaflet, map, poi, selecting, onSelect, number }: MarkerProps) {
  const [host] = useState(() => document.createElement("span"));
  useEffect(() => {
    const icon = leaflet.divIcon({
      html: host,
      className: "poi-pin",
      iconSize: [40, 44],
      iconAnchor: [20, 38],
    });
    const label = `${poi.title}, ${poi.category}`;
    const marker = leaflet
      .marker([poi.lat, poi.lng], {
        icon,
        zIndexOffset: number ? 1000 : 0,
        title: label,
        interactive: !selecting,
        keyboard: !selecting,
      })
      .addTo(map);
    marker.getElement()?.setAttribute("aria-label", label);
    marker.on("click", () => onSelect(poi));
    return () => {
      marker.remove();
    };
  }, [leaflet, map, poi, selecting, onSelect, host, number]);

  return createPortal(
    number ? (
      <span className="absolute left-1 top-1 grid size-8 place-items-center rounded-full border-2 border-white bg-[#3158d5] text-base font-bold text-white shadow-md">
        {number}
      </span>
    ) : (
      <CategoryIcon category={poi.category} pin />
    ),
    host,
  );
}

type FilterProps = {
  hidden: Category[];
  onChange: (hidden: Category[]) => void;
};

export function CategoryFilter({ hidden, onChange }: FilterProps) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          aria-label="Filter"
          title="Filter"
          className="relative size-11 px-0 sm:w-auto sm:px-4"
        >
          <IconFilter className="size-5" />
          <span className="hidden sm:inline">Filter</span>
          {hidden.length > 0 && (
            <span className="absolute -top-1 -right-1 grid size-5 place-items-center rounded-full bg-[#005c59] text-xs text-white">
              {hidden.length}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={10}
        collisionPadding={8}
        aria-label="Kategorien filtern"
        className="max-h-[var(--radix-popover-content-available-height)] gap-1 overflow-y-auto p-3 text-[#123532]"
      >
        <div className="flex items-center justify-between px-2">
          <h2 className="font-semibold">Kategorien</h2>
          <Button
            variant="link"
            className="px-0 text-[#005c59]"
            disabled={!hidden.length}
            onClick={() => onChange([])}
          >
            Alle anzeigen
          </Button>
        </div>
        {categories.map((name) => (
          <label
            key={name}
            className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-2 hover:bg-muted"
          >
            <CategoryIcon category={name} />
            {name}
            <Checkbox
              className="ml-auto size-5 data-checked:border-[#005c59] data-checked:bg-[#005c59]"
              checked={!hidden.includes(name)}
              onCheckedChange={(checked) =>
                onChange(checked ? hidden.filter((item) => item !== name) : [...hidden, name])
              }
            />
          </label>
        ))}
      </PopoverContent>
    </Popover>
  );
}
