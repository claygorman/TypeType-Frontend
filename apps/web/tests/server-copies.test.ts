import { afterEach, expect, test } from "bun:test";
import {
  lookupServerCopy,
  resetServerCopiesInstalled,
  serverCopiesPlaylistHref,
  serverCopySrc,
} from "../src/lib/server-copies";
import { useAuthStore } from "../src/stores/auth-store";

const realFetch = globalThis.fetch;
const realToken = useAuthStore.getState().token;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const copy = {
  mediaUrl: "/server-copies/media/dQw4w9WgXcQ.mp4?u=1&e=2&s=3",
  mimeType: "video/mp4",
};

afterEach(() => {
  globalThis.fetch = realFetch;
  useAuthStore.setState({ token: realToken });
  resetServerCopiesInstalled();
});

test("plays normally without asking for a copy when the service is not installed", async () => {
  const asked: string[] = [];
  globalThis.fetch = ((url: string) => {
    asked.push(new URL(String(url), "http://lab").pathname);
    return Promise.resolve(new Response("Bad Gateway", { status: 502 }));
  }) as typeof fetch;
  expect(await lookupServerCopy("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBeNull();
  expect(await lookupServerCopy("https://www.youtube.com/watch?v=aaaaaaaaaaa")).toBeNull();
  expect(asked).toEqual(["/server-copies/api/v1/info"]);
});

test("returns the copy, asked with the user's token", async () => {
  let authorization: string | null = null;
  useAuthStore.setState({ token: "lab" });
  globalThis.fetch = ((url: string, init?: RequestInit) => {
    const path = new URL(String(url), "http://lab").pathname;
    if (path.endsWith("/info")) return Promise.resolve(json({ installed: true, enabled: true }));
    authorization = new Headers(init?.headers).get("Authorization");
    return Promise.resolve(json(copy));
  }) as typeof fetch;
  expect(await lookupServerCopy("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toEqual(copy);
  expect(authorization).toBe("Bearer lab");
});

test("a missing copy or a turned-off service means normal playback", async () => {
  globalThis.fetch = ((url: string) => {
    const path = new URL(String(url), "http://lab").pathname;
    if (path.endsWith("/info")) return Promise.resolve(json({ installed: true, enabled: false }));
    return Promise.resolve(json(copy));
  }) as typeof fetch;
  expect(await lookupServerCopy("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBeNull();
  resetServerCopiesInstalled();
  globalThis.fetch = ((url: string) => {
    const path = new URL(String(url), "http://lab").pathname;
    if (path.endsWith("/info")) return Promise.resolve(json({ installed: true, enabled: true }));
    return Promise.resolve(json({ error: "no copy" }, 404));
  }) as typeof fetch;
  expect(await lookupServerCopy("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBeNull();
});

test("ignores a media URL outside the service", async () => {
  globalThis.fetch = ((url: string) => {
    const path = new URL(String(url), "http://lab").pathname;
    if (path.endsWith("/info")) return Promise.resolve(json({ installed: true, enabled: true }));
    return Promise.resolve(json({ ...copy, mediaUrl: "https://elsewhere.example/v.mp4" }));
  }) as typeof fetch;
  expect(await lookupServerCopy("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBeNull();
});

test("player source and playlist link", () => {
  expect(serverCopySrc(null)).toBeNull();
  expect(serverCopySrc({ ...copy, mimeType: "video/webm" })?.type).toBe("video/webm");
  expect(serverCopySrc(copy)).toEqual({ src: copy.mediaUrl, type: "video/mp4" });
  expect(serverCopiesPlaylistHref("a b")).toBe("/server-copies/playlists/a%20b");
});
