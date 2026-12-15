export type Position = { lat: number; lng: number };
export type Poi = Position & {
  id: string;
  title: string;
  category: Category;
  description: string;
  address: string;
  author: string;
};

export const limits = { title: 120, description: 3000, address: 500, author: 100 };

export const categories = [
  "Sehenswürdigkeit",
  "Park",
  "Restaurant",
  "Café",
  "Kultur",
  "Bildung",
  "Sonstiges",
] as const;
export type Category = (typeof categories)[number];

export const modes = { foot: "Zu Fuß", bike: "Fahrrad", car: "Auto" };
export type Mode = keyof typeof modes;
export type Tour = { id: string; name: string; mode: Mode; stops: string[] };
export type Place = Position & { title: string; detail?: string };
export type Route = { distance: number; duration: number; path: [number, number][] };
