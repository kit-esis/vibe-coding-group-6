import { renderToString } from "react-dom/server";
import { HomePage } from "./views";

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

const server = Bun.serve({
  hostname: "0.0.0.0",
  port: 3000,
  routes: {
    "/": { GET: home, HEAD: home },
    "/client.js": { GET: clientScript },
  },
  fetch: () => new Response("Not Found", { status: 404 }),
});

console.log(`Stadtapp läuft auf http://localhost:${server.port}`);
