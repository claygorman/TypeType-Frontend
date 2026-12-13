import { create } from "zustand";

export type OfflineCopyInfo = {
  height: number | null;
  fps: number | null;
  codec: string | null;
  sizeBytes: number | null;
};

// The player skin and its settings menu sit apart from the watch layout that knows the source, so the layout
// publishes here whether the server copy is what is playing.
type OfflinePlaybackStore = {
  info: OfflineCopyInfo | null;
  setActive: (info: OfflineCopyInfo) => void;
  clear: () => void;
};

export const useOfflinePlaybackStore = create<OfflinePlaybackStore>((set) => ({
  info: null,
  setActive: (info) => set({ info }),
  clear: () => set({ info: null }),
}));
