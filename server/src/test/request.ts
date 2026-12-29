import express, { type Router } from "express";
import type { AddressInfo } from "node:net";

// Mounts router on a throwaway app and sends one request to it over HTTP.
// A FormData body goes as multipart; anything else as JSON.
export async function request(
  router: Router,
  method: string,
  path: string,
  body?: unknown,
) {
  const app = express();
  app.use(express.json());
  app.use(router);

  const server = app.listen(0);
  try {
    const { port } = server.address() as AddressInfo;
    const isForm = body instanceof FormData;
    const res = await fetch(`http://localhost:${port}${path}`, {
      method,
      headers: body === undefined || isForm ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    });
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : undefined };
  } finally {
    server.close();
  }
}
