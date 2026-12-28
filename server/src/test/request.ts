import express, { type Router } from "express";
import type { AddressInfo } from "node:net";

// Mounts router on a throwaway app and sends one request to it over HTTP.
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
    const res = await fetch(`http://localhost:${port}${path}`, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : undefined };
  } finally {
    server.close();
  }
}
