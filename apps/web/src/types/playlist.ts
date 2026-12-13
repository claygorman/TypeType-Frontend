import type { VideoItem } from "./api";

export type { PlaylistItem } from "./user";

export type WatchPlaylistItem = {
  key: string;
  url: string;
  title: string;
  thumbnail: string;
  channelName?: string;
  channelUrl?: string;
};

export type PublicPlaylistInfo = {
  id: string;
  title: string;
  url: string;
  thumbnailUrl: string;
  uploaderName: string;
  streamCount: number;
  playlistType: string;
};

export type PublicPlaylistResponse = {
  playlist: PublicPlaylistInfo;
  videos: VideoItem[];
  nextpage: string | null;
};

export type SavedPlaylistItem = {
  id: string;
  publicPlaylistId: string;
  url: string;
  title: string;
  thumbnailUrl: string;
  uploaderName: string;
  streamCount: number;
  playlistType: string;
  savedAt: number;
};

export type ChannelPlaylistsResponse = {
  playlists: PublicPlaylistInfo[];
  nextpage: string | null;
};

type PlaylistOfflineStatus = "queued" | "downloading" | "ready" | "failed" | "none";

export type PlaylistOfflineVideo = {
  url: string;
  status: PlaylistOfflineStatus;
  sizeBytes: number | null;
  error: string | null;
};

export type PlaylistOffline = {
  available: boolean;
  enabled: boolean;
  videos: PlaylistOfflineVideo[];
};
