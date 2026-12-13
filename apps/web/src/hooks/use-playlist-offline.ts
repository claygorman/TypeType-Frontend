import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  disablePlaylistOffline,
  enablePlaylistOffline,
  fetchPlaylistOffline,
} from "../lib/api-playlist-offline";
import { playlistOfflinePollInterval } from "../lib/playlist-offline";
import type { PlaylistOffline } from "../types/playlist";

type TogglePayload = { enabled: true } | { enabled: false; deleteFiles: boolean };

export function usePlaylistOffline(id: string) {
  const qc = useQueryClient();
  const queryKey = ["playlists", id, "offline"];
  const query = useQuery({
    queryKey,
    queryFn: () => fetchPlaylistOffline(id),
    enabled: id.length > 0,
    refetchInterval: (current) => playlistOfflinePollInterval(current.state.data),
  });
  const toggle = useMutation({
    mutationFn: (payload: TogglePayload): Promise<PlaylistOffline> =>
      payload.enabled ? enablePlaylistOffline(id) : disablePlaylistOffline(id, payload.deleteFiles),
    onSuccess: (data) => qc.setQueryData(queryKey, data),
  });
  return { data: query.data, toggle };
}
