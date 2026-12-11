import { streamQueryOptions } from "../hooks/use-stream";

const PREFETCH_AHEAD = 2;

export function shortsPrefetchQueries(
  shortIds: string[],
  index: number,
  useAuthenticatedStream: boolean,
): ReturnType<typeof streamQueryOptions>[] {
  return shortIds
    .slice(index + 1, index + 1 + PREFETCH_AHEAD)
    .map((id) => streamQueryOptions(id, useAuthenticatedStream));
}
