import http, { IncomingMessage, ServerResponse } from "http";
import { URL } from "url";
import { handleRequest } from "./api/routes";

const port = process.env.PORT ? Number(process.env.PORT) : 3000;

function setCors(res: ServerResponse) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
}

const server = http.createServer(async (req: IncomingMessage, res: ServerResponse) => {
  setCors(res);

  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (!req.url) {
    res.statusCode = 400;
    res.end("Bad Request");
    return;
  }

  const url = new URL(req.url, `http://localhost:${port}`);

  if (req.method === "GET" && url.pathname === "/") {
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.end("Omni-Logistics Connect API en ejecución. La UI se sirve desde el frontend (Vite/React).");
    return;
  }

  await handleRequest(req, res, port);

  if (!res.writableEnded) {
    res.statusCode = 404;
    res.end("Not Found");
  }
});

server.listen(port, () => {
  console.log(`Servidor HTTP de Omni-Logistics escuchando en http://localhost:${port}`);
});

