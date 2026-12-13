import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { bilibiliVariantCount } from "../lib/bilibili-manifest";
import { recordClientEvent } from "../lib/client-debug-log";
import { sanitizeVideoContext } from "../lib/debug-sanitize";
import { isIosDevice } from "../lib/ios-device";
import { OfflinePlayerRecovery } from "../lib/offline-player-recovery";
import { offlineMediaSrc } from "../lib/playlist-offline";
import { detectProvider } from "../lib/provider";
import { claimAutomaticSabrRecovery, resetAutomaticSabrRecovery } from "../lib/sabr-error-recovery";
import { isServerAvailable } from "../lib/server-status";
import {
  directProgressiveStreams,
  hasDirectDashPair,
  hasSabrPlayback,
} from "../lib/stream-delivery";
import {
  claimStreamRefresh,
  refreshesExpiredLinks,
  type StreamRefreshClaim,
} from "../lib/stream-refresh";
import { resolveManifestSrc, shouldUseHls } from "../lib/stream-src";
import type { MediaSrc } from "../lib/vidstack";
import { useServerStatusStore } from "../stores/server-status-store";
import type { VideoStream } from "../types/stream";
import { useInstance } from "./use-instance";

// SABR feeds the player itself: one shared empty source, so the player is not handed a new one on
// every render.
const SABR_PLACEHOLDER_SRC: MediaSrc = { src: "", type: "video/mp4" };

type UsePlayerErrorReturn = {
  manifestSrc: MediaSrc;
  manifestLoading: boolean;
  sabrEnabled: boolean;
  playerFailed: boolean;
  qualityFailed: boolean;
  /** True while the server-side offline copy is the source playing. */
  offlineActive: boolean;
  clearFailed: () => void;
  handleError: () => void;
  handleSeeking: (positionMs: number) => void;
  reset: () => void;
  retryKey: number;
  seekStartTime: number | null;
};

type StreamFreshness = {
  loadedAt: number;
  refresh: () => void;
};

export function usePlayerError(
  stream: VideoStream,
  isLive: boolean,
  freshness?: StreamFreshness,
): UsePlayerErrorReturn {
  const debugVideo = sanitizeVideoContext(stream.id) ?? "unknown";
  const provider = detectProvider(stream.id);
  const iosDevice = isIosDevice();
  const { data: instance } = useInstance();
  const playbackSourceId = stream.id;
  const preferServerManifests = instance?.guestAllowed !== false;
  const directDashPair = hasDirectDashPair(stream);
  const hasDirectPlaybackFallback = directDashPair || directProgressiveStreams(stream).length > 0;
  const highQualityEnabled =
    !isLive &&
    !iosDevice &&
    preferServerManifests &&
    !stream.hlsUrl &&
    directDashPair &&
    provider === "youtube";
  const hlsEnabled = shouldUseHls(stream.hlsUrl, isLive, false, directDashPair);
  const [hlsFailed, setHlsFailed] = useState(false);
  const [highQualityFailed, setHighQualityFailed] = useState(false);
  const [qualityFailed, setQualityFailed] = useState(false);
  const [compatibilityFallback, setCompatibilityFallback] = useState(false);
  const [bilibiliVariant, setBilibiliVariant] = useState(0);
  const [playerFailed, setPlayerFailed] = useState(false);
  const [offlineFailed, setOfflineFailed] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const sabrRecoveryRef = useRef(false);
  const streamRefreshRef = useRef<StreamRefreshClaim>({ refreshedFor: null });
  const freshnessRef = useRef(freshness);
  freshnessRef.current = freshness;
  const offlineRecoveryRef = useRef<OfflinePlayerRecovery | null>(null);
  if (!offlineRecoveryRef.current) {
    offlineRecoveryRef.current = new OfflinePlayerRecovery();
  }
  const bilibiliVariants =
    provider === "bilibili"
      ? bilibiliVariantCount(stream.videoOnlyStreams ?? [], stream.audioStreams ?? [])
      : 0;
  const isYoutubeLive = provider === "youtube" && isLive;
  // A copy kept on the server is played as one progressive file; if it fails, normal playback takes over.
  const offlineMediaUrl = stream.offlineMediaUrl;
  const offlineMediaType = stream.offlineMediaType;
  const offlineSrc = useMemo(
    () => offlineMediaSrc(offlineMediaUrl, offlineMediaType),
    [offlineMediaUrl, offlineMediaType],
  );
  const offlineActive = offlineSrc !== null && !offlineFailed && !isLive;
  const sabrSelected = provider === "youtube" && !isLive && !offlineActive;
  const sabrEnabled = sabrSelected && hasSabrPlayback(stream);

  const fallbackSrc = useMemo(
    () =>
      resolveManifestSrc(stream, isLive, qualityFailed, {
        compatibilityMode: compatibilityFallback,
        enableHighQualityPlayback: highQualityEnabled,
        highQualityFailed,
        hlsFailed,
        allowServerManifests: preferServerManifests,
        bilibiliVariant,
      }),
    [
      stream,
      isLive,
      qualityFailed,
      compatibilityFallback,
      highQualityEnabled,
      highQualityFailed,
      hlsFailed,
      preferServerManifests,
      bilibiliVariant,
    ],
  );
  const manifestSrc: MediaSrc =
    offlineActive && offlineSrc ? offlineSrc : sabrSelected ? SABR_PLACEHOLDER_SRC : fallbackSrc;
  const missingYoutubeLiveHls = isYoutubeLive && !stream.hlsUrl;
  const handleError = useCallback(() => {
    if (
      typeof navigator !== "undefined" &&
      offlineRecoveryRef.current?.deferErrorUntilOnline(
        navigator.onLine && isServerAvailable(useServerStatusStore.getState()),
      )
    ) {
      recordClientEvent("player.network_retry_waiting", { video: debugVideo });
      return;
    }
    if (offlineActive) {
      recordClientEvent("player.offline_media_failed", { video: debugVideo });
      setOfflineFailed(true);
      setRetryKey((k) => k + 1);
    } else if (isYoutubeLive) {
      recordClientEvent("player.hls_failed", { video: debugVideo });
      setPlayerFailed(true);
    } else if (sabrSelected) {
      if (claimAutomaticSabrRecovery(sabrRecoveryRef)) {
        recordClientEvent("player.sabr_recovering", { video: debugVideo });
        setRetryKey((k) => k + 1);
        return;
      }
      recordClientEvent("player.sabr_failed", { video: debugVideo });
      setPlayerFailed(true);
    } else if (hlsEnabled && !hlsFailed) {
      recordClientEvent("player.hls_failed", { video: debugVideo });
      if (!hasDirectPlaybackFallback) {
        setPlayerFailed(true);
        return;
      }
      setHlsFailed(true);
      setRetryKey((k) => k + 1);
    } else if (
      refreshesExpiredLinks(provider) &&
      freshnessRef.current &&
      claimStreamRefresh(streamRefreshRef.current, freshnessRef.current.loadedAt, Date.now())
    ) {
      recordClientEvent("player.stream_refreshed", { video: debugVideo, provider });
      freshnessRef.current.refresh();
    } else if (provider === "bilibili" && bilibiliVariant < bilibiliVariants - 1) {
      recordClientEvent("player.bilibili_variant_failed", { video: debugVideo });
      setBilibiliVariant((variant) => variant + 1);
      setRetryKey((k) => k + 1);
    } else if (highQualityEnabled && !highQualityFailed) {
      recordClientEvent("player.high_quality_failed", { video: debugVideo });
      setHighQualityFailed(true);
      setRetryKey((k) => k + 1);
    } else if (directDashPair && !qualityFailed) {
      recordClientEvent("player.quality_failed", { video: debugVideo });
      setQualityFailed(true);
      setRetryKey((k) => k + 1);
    } else if (!isLive && hasDirectPlaybackFallback && !compatibilityFallback) {
      recordClientEvent("player.compatibility_fallback", { video: debugVideo });
      setCompatibilityFallback(true);
      setRetryKey((k) => k + 1);
    } else {
      recordClientEvent("player.failed", { video: debugVideo });
      setPlayerFailed(true);
    }
  }, [
    debugVideo,
    offlineActive,
    hlsEnabled,
    hlsFailed,
    isYoutubeLive,
    sabrSelected,
    hasDirectPlaybackFallback,
    provider,
    bilibiliVariant,
    bilibiliVariants,
    highQualityEnabled,
    highQualityFailed,
    directDashPair,
    qualityFailed,
    compatibilityFallback,
    isLive,
  ]);

  useEffect(() => {
    const handleOnline = () => {
      if (!offlineRecoveryRef.current?.resumeIfOnline(navigator.onLine)) return;
      recordClientEvent("player.network_recovered", { video: debugVideo });
      setPlayerFailed(false);
      setRetryKey((key) => key + 1);
    };
    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, [debugVideo]);

  const serverResumes = useServerStatusStore((state) => state.resumes);
  const playerFailedRef = useRef(playerFailed);
  playerFailedRef.current = playerFailed;
  useEffect(() => {
    if (serverResumes === 0) return;
    // A restarted server has lost its SABR sessions, but the buffer can carry playback past the restart: the 404
    // then arrives after this point, so the automatic SABR retry is handed back here even when nothing failed yet.
    resetAutomaticSabrRecovery(sabrRecoveryRef);
    const waiting = offlineRecoveryRef.current?.resumeIfOnline(navigator.onLine) ?? false;
    if (!waiting && !playerFailedRef.current) return;
    recordClientEvent("player.server_recovered", { video: debugVideo });
    setPlayerFailed(false);
    setRetryKey((key) => key + 1);
  }, [serverResumes, debugVideo]);

  const reset = useCallback(() => {
    offlineRecoveryRef.current?.reset();
    setOfflineFailed(false);
    setHlsFailed(false);
    setHighQualityFailed(false);
    setQualityFailed(false);
    setCompatibilityFallback(false);
    setBilibiliVariant(0);
    setPlayerFailed(false);
    resetAutomaticSabrRecovery(sabrRecoveryRef);
    setRetryKey((k) => k + 1);
  }, []);

  const clearFailed = useCallback(() => {
    offlineRecoveryRef.current?.reset();
    setPlayerFailed(false);
    resetAutomaticSabrRecovery(sabrRecoveryRef);
  }, []);
  useEffect(() => {
    if (playbackSourceId.length === 0) return;
    offlineRecoveryRef.current?.reset();
    setOfflineFailed(false);
    setHlsFailed(false);
    setHighQualityFailed(false);
    setQualityFailed(false);
    setCompatibilityFallback(false);
    setBilibiliVariant(0);
    setPlayerFailed(false);
    resetAutomaticSabrRecovery(sabrRecoveryRef);
    setRetryKey(0);
  }, [playbackSourceId]);

  return {
    manifestSrc,
    manifestLoading: false,
    sabrEnabled,
    playerFailed: playerFailed || missingYoutubeLiveHls,
    qualityFailed,
    offlineActive,
    clearFailed,
    handleError,
    handleSeeking: () => undefined,
    reset,
    retryKey,
    seekStartTime: null,
  };
}
