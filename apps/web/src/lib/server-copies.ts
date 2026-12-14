import type { ServerCopy } from "../types/stream";
import { request } from "./api";
import { requestWithSession } from "./session-request";
import type { MediaSrc } from "./vidstack";

// TypeType Server Copies is an optional companion service, reached on the same origin under this path when the
// web container's TYPETYPE_SERVER_COPIES_HOST points at it. Everything here does nothing when it is not running.
const SERVER_COPIES_BASE = "/server-copies";

const LOOKUP_TIMEOUT_MS = 1_500;

let installed: Promise<boolean> | null = null;

/** Whether the service answers; asked once per page load. */
export function serverCopiesInstalled(): Promise<boolean> {
  installed ??= request<{ installed?: boolean; enabled?: boolean }>(
    `${SERVER_COPIES_BASE}/api/v1/info`,
  )
    .then((info) => info.installed === true && info.enabled === true)
    .catch(() => false);
  return installed;
}

/** The server's copy of a video for the signed-in user, or null to play it normally. Never throws. */
export async function lookupServerCopy(
  url: string,
  signal?: AbortSignal,
): Promise<ServerCopy | null> {
  if (!(await serverCopiesInstalled())) return null;
  const timeout = AbortSignal.timeout(LOOKUP_TIMEOUT_MS);
  try {
    const copy = await requestWithSession<ServerCopy>(
      `${SERVER_COPIES_BASE}/api/v1/lookup?url=${encodeURIComponent(url)}`,
      { signal: signal ? AbortSignal.any([signal, timeout]) : timeout },
    );
    return copy.mediaUrl?.startsWith(`${SERVER_COPIES_BASE}/`) ? copy : null;
  } catch {
    return null;
  }
}

export function serverCopySrc(copy: ServerCopy | null | undefined): MediaSrc | null {
  if (!copy) return null;
  return { src: copy.mediaUrl, type: copy.mimeType === "video/webm" ? "video/webm" : "video/mp4" };
}

export function serverCopiesPlaylistHref(playlistId: string): string {
  return `${SERVER_COPIES_BASE}/playlists/${encodeURIComponent(playlistId)}`;
}

/** For tests: forget the cached installed check. */
export function resetServerCopiesInstalled(): void {
  installed = null;
}
