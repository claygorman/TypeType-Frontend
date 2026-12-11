import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { shortsPrefetchQueries } from "../lib/shorts-prefetch";

export function useShortsPrefetch(
  shortIds: string[],
  index: number,
  useAuthenticatedStream: boolean,
  enabled: boolean,
): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!enabled) return;
    if (typeof window !== "undefined") {
      const slowNetwork =
        "connection" in navigator &&
        typeof navigator.connection === "object" &&
        navigator.connection !== null &&
        "saveData" in navigator.connection &&
        navigator.connection.saveData === true;
      if (slowNetwork) return;
    }
    for (const options of shortsPrefetchQueries(shortIds, index, useAuthenticatedStream)) {
      void queryClient.prefetchQuery(options).catch(() => undefined);
    }
  }, [enabled, index, queryClient, shortIds, useAuthenticatedStream]);
}
