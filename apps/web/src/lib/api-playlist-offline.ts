import type { PlaylistOffline } from "../types/playlist";
import { apiErrorFromResponse } from "./api";
import { authed } from "./authed";
import { API_BASE as BASE } from "./env";
import { normalizeApiPayload } from "./text-normalize";

const UNAVAILABLE: PlaylistOffline = { available: false, enabled: false, videos: [] };

function offlineUrl(id: string): string {
  return `${BASE}/playlists/${encodeURIComponent(id)}/offline`;
}

async function readOffline(res: Response): Promise<PlaylistOffline> {
  // Instances without the feature answer 404: treat that as "not available" rather than an error.
  if (res.status === 404) return UNAVAILABLE;
  if (!res.ok) throw apiErrorFromResponse(res, await res.json().catch(() => null));
  return normalizeApiPayload(await res.json()) as PlaylistOffline;
}

export async function fetchPlaylistOffline(id: string): Promise<PlaylistOffline> {
  return readOffline(await authed(offlineUrl(id), undefined, { silentStatuses: [404] }));
}

export async function enablePlaylistOffline(id: string): Promise<PlaylistOffline> {
  return readOffline(await authed(offlineUrl(id), { method: "PUT" }));
}

export async function disablePlaylistOffline(
  id: string,
  deleteFiles: boolean,
): Promise<PlaylistOffline> {
  return readOffline(
    await authed(`${offlineUrl(id)}?deleteFiles=${deleteFiles}`, { method: "DELETE" }),
  );
}
