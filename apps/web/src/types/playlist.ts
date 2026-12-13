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
  /** Live progress, only while this video is the one downloading. */
  progressPercent?: number | null;
  etaSeconds?: number | null;
  /** Height of the stored copy, only on ready videos. */
  height?: number | null;
};

export type PlaylistOffline = {
  available: boolean;
  enabled: boolean;
  videos: PlaylistOfflineVideo[];
  /** Sum of the sizes of this playlist's ready copies. */
  readyBytes?: number;
};
