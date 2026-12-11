import { describe, expect, test } from "bun:test";
import { streamQueryOptions } from "../src/hooks/use-stream";
import { shortsPrefetchQueries } from "../src/lib/shorts-prefetch";

const ids = [
  "https://youtube.com/shorts/aaaaaaaaaaa",
  "https://youtube.com/shorts/bbbbbbbbbbb",
  "https://youtube.com/shorts/ccccccccccc",
  "https://youtube.com/shorts/ddddddddddd",
];

describe("shortsPrefetchQueries", () => {
  test("prefetches the next two shorts", () => {
    const queries = shortsPrefetchQueries(ids, 0, false);
    expect(queries.map((q) => q.queryKey)).toEqual([
      streamQueryOptions(ids[1]).queryKey,
      streamQueryOptions(ids[2]).queryKey,
    ]);
  });

  test("uses the same query as the active short when signed in", () => {
    const [next] = shortsPrefetchQueries(ids, 0, true);
    expect(next?.queryKey).toEqual(streamQueryOptions(ids[1], true).queryKey);
    expect(next?.queryKey).not.toEqual(streamQueryOptions(ids[1], false).queryKey);
  });

  test("stops at the end of the list", () => {
    expect(shortsPrefetchQueries(ids, 3, true)).toEqual([]);
  });
});
