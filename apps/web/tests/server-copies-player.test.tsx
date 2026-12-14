import { expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { usePlayerError } from "../src/hooks/use-player-error";
import { useServerStatusStore } from "../src/stores/server-status-store";
import type { VideoStream } from "../src/types/stream";

const copy = {
  mediaUrl: "/server-copies/media/dQw4w9WgXcQ.mp4?u=1&e=2&s=3",
  mimeType: "video/mp4",
};

// The browser can play the SABR formats, so without a copy the player would stream with SABR.
Object.defineProperty(globalThis, "MediaSource", {
  configurable: true,
  value: { isTypeSupported: () => true },
});

function stream(serverCopy?: typeof copy): VideoStream {
  return {
    id: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    title: "A video",
    videoOnlyStreams: [
      {
        deliveryMethod: "sabr",
        sabrSessionUrl: "https://example.invalid/sabr",
        mimeType: "video/mp4",
        codec: "avc1.640028",
      },
    ],
    serverCopy,
  } as unknown as VideoStream;
}

// Renders the hook once and reports which source the player gets. `fail` reports a playback error on the first
// render, the way the player would after the copy failed to load.
function playerSource(s: VideoStream, { isLive = false, fail = false } = {}) {
  let failed = false;
  const Probe = () => {
    const player = usePlayerError(s, isLive);
    if (fail && !failed) {
      failed = true;
      player.handleError();
    }
    return <pre>{JSON.stringify({ src: player.manifestSrc, sabr: player.sabrEnabled })}</pre>;
  };
  const html = renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <Probe />
    </QueryClientProvider>,
  );
  return JSON.parse(
    html
      .replace(/^<pre>|<\/pre>$/g, "")
      .replaceAll("&quot;", '"')
      .replaceAll("&amp;", "&"),
  );
}

test("plays a kept copy as one file instead of streaming", () => {
  const result = playerSource(stream(copy));
  expect(result.src).toEqual({ src: copy.mediaUrl, type: "video/mp4" });
  expect(result.sabr).toBe(false);
});

test("streams as usual when there is no copy", () => {
  const result = playerSource(stream());
  expect(JSON.stringify(result.src)).not.toContain("/server-copies/");
  expect(result.sabr).toBe(true);
});

test("live streams ignore a copy", () => {
  expect(JSON.stringify(playerSource(stream(copy), { isLive: true }).src)).not.toContain(
    "/server-copies/",
  );
});

test("falls back to normal playback when the copy fails", () => {
  // Online, so the error is handled now instead of waiting for the connection to come back.
  Object.defineProperty(navigator, "onLine", { configurable: true, value: true });
  useServerStatusStore.setState({ connected: true, phase: "online" });
  expect(JSON.stringify(playerSource(stream(copy), { fail: true }).src)).not.toContain(
    "/server-copies/",
  );
});
