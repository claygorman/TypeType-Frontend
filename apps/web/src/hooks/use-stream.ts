import { keepPreviousData, queryOptions, useQuery } from "@tanstack/react-query";
import { ApiError } from "../lib/api";
import { apiRetryDelay, shouldRetryApiError } from "../lib/api-retry";
import { fetchSabrBootstrap, fetchStream } from "../lib/api-stream";
import { mapStreamResponse } from "../lib/mappers";
import {
  isMemberOnlyApiError as isMemberOnlyApiResponse,
  MEMBER_ONLY_MESSAGE,
} from "../lib/member-only";
import { lookupServerCopy } from "../lib/server-copies";
import {
  sabrBootstrapEndpoint,
  sabrBootstrapQueryKey,
  streamQueryKey,
} from "../lib/stream-request";
import { preloadLiveMedia } from "../lib/videojs-media-loaders";
import { repairWaiter } from "../lib/youtube-repair";
import { useAuthStore } from "../stores/auth-store";

export function streamQueryOptions(
  url: string,
  useAuthenticatedStream = false,
  enabled = true,
  knownLive = false,
  preview = false,
) {
  const ownerId = useAuthenticatedStream ? useAuthStore.getState().me?.id : null;
  const repair = repairWaiter();
  return queryOptions({
    queryKey: streamQueryKey(url, useAuthenticatedStream, ownerId, knownLive),
    queryFn: ({ client, queryKey, signal }) => {
      repair.follow(client, queryKey);
      // Asked alongside the stream, so a kept copy is known before the player starts; previews skip it.
      const serverCopy = preview ? null : lookupServerCopy(url, signal);
      return fetchStream(
        url,
        useAuthenticatedStream ? "authenticated_first" : "anonymous_first",
        signal,
        knownLive,
        preview,
      ).then(async (r) => {
        preloadLiveMedia(r);
        return { ...mapStreamResponse(r, url), serverCopy: await serverCopy };
      });
    },
    enabled: enabled && url.startsWith("http"),
    staleTime: 3 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    retry: (count, error) => {
      if (repair.waits(error)) return true;
      if (
        error instanceof ApiError &&
        (error.status === 400 ||
          error.status === 403 ||
          error.status === 404 ||
          // A live event that has not started yet: asking again at once changes nothing.
          error.status === 409 ||
          error.status === 422)
      ) {
        return false;
      }
      return count < 2 && shouldRetryApiError(count, error);
    },
    retryDelay: apiRetryDelay,
    refetchOnWindowFocus: false,
  });
}

export function isStreamUnavailableError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return (
    error.message.includes("Error occurs when fetching the page") ||
    error.message.includes(MEMBER_ONLY_MESSAGE) ||
    error.message.includes("No suitable stream")
  );
}

export function isMemberOnlyApiError(error: unknown): boolean {
  return isMemberOnlyApiResponse(error);
}

export function useStream(
  url: string,
  useAuthenticatedStream = false,
  enabled = true,
  knownLive = false,
) {
  return useQuery({
    ...streamQueryOptions(url, useAuthenticatedStream, enabled, knownLive),
    placeholderData: keepPreviousData,
  });
}

export function sabrBootstrapQueryOptions(
  url: string,
  useAuthenticatedStream = false,
  enabled = true,
  ownerId: string | null | undefined = useAuthenticatedStream
    ? useAuthStore.getState().me?.id
    : null,
) {
  const repair = repairWaiter();
  return queryOptions({
    queryKey: sabrBootstrapQueryKey(url, useAuthenticatedStream, ownerId),
    queryFn: ({ client, queryKey, signal }) => {
      repair.follow(client, queryKey);
      return fetchSabrBootstrap(
        url,
        useAuthenticatedStream ? "authenticated_first" : "anonymous_first",
        signal,
      ).then((response) => mapStreamResponse(response, url));
    },
    enabled: enabled && url.startsWith("http") && !!sabrBootstrapEndpoint(url),
    staleTime: 3 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    retry: (count, error) => {
      if (repair.waits(error)) return true;
      if (error instanceof ApiError && [400, 403, 404, 409, 422].includes(error.status))
        return false;
      return count < 2 && shouldRetryApiError(count, error);
    },
    retryDelay: apiRetryDelay,
    refetchOnWindowFocus: false,
  });
}

export function useSabrBootstrap(url: string, useAuthenticatedStream = false, enabled = true) {
  const authenticatedOwnerId = useAuthStore((state) => state.me?.id);
  const ownerId = useAuthenticatedStream ? authenticatedOwnerId : null;
  return useQuery(sabrBootstrapQueryOptions(url, useAuthenticatedStream, enabled, ownerId));
}
