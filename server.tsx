import { renderToString } from "react-dom/server";
import { HomePage } from "./views";
import { route } from "./lib/routing";
import { changeTour, listTours } from "./lib/tour-api";
import { searchAddresses, changePoi, listPois, lookupAddress } from "./lib/poi-api";

function home() {
  const html = renderToString(<HomePage />);
  return new Response(`<!doctype html>\n${html}`, {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

async function clientScript() {
  if (process.env.NODE_ENV === "production") {
    return new Response(Bun.file("./dist/client.js"));
  }

  // Rebuild on refresh so edits to client-only imports are picked up too.
  const { outputs } = await Bun.build({
    entrypoints: ["./client.tsx"],
    target: "browser",
    sourcemap: "inline",
  });
  return new Response(outputs[0], {
    headers: { "Cache-Control": "no-store" },
  });
}

async function styles() {
  if (process.env.NODE_ENV !== "production") {
    await Bun.$`bun run build:css`.quiet();
  }
  return new Response(Bun.file("./dist/styles.css"));
}

const server = Bun.serve({
  hostname: "0.0.0.0",
  port: Number(process.env.PORT || 3000),
  maxRequestBodySize: 64 * 1024,
  routes: {
    "/": { GET: home, HEAD: home },
    "/api/search": { GET: searchAddresses },
    "/api/route": { POST: route },
    "/api/tours": { GET: listTours, POST: (request) => changeTour(request) },
    "/api/tours/:id": {
      PUT: (request) => changeTour(request, request.params.id),
      DELETE: (request) => changeTour(request, request.params.id),
    },
    "/api/pois": { GET: listPois, POST: (request) => changePoi(request) },
    "/api/pois/:id": {
      PUT: (request) => changePoi(request, request.params.id),
      DELETE: (request) => changePoi(request, request.params.id),
    },
    "/api/pois/address": { GET: lookupAddress },
    "/client.js": { GET: clientScript },
    "/styles.css": { GET: styles },
    "/karlsruhe.svg": () => new Response(Bun.file("./public/karlsruhe.svg")),
    "/leaflet.css": () => new Response(Bun.file("./node_modules/leaflet/dist/leaflet.css")),
    "/files/:font": (request) => {
      const { font } = request.params;
      if (!/^geist-[a-z-]+-wght-normal\.woff2$/.test(font)) {
        return new Response("Not Found", { status: 404 });
      }
      return new Response(Bun.file(`node_modules/@fontsource-variable/geist/files/${font}`));
    },
  },
  fetch: () => new Response("Not Found", { status: 404 }),
});

console.log(`Stadtapp läuft auf http://localhost:${server.port}`);
