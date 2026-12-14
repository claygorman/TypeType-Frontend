import { useQuery } from "@tanstack/react-query";
import { HardDrive } from "lucide-react";
import { serverCopiesInstalled, serverCopiesPlaylistHref } from "../lib/server-copies";
import { m } from "../paraglide/messages.js";

/** Opens the Server Copies page for this playlist; shown only when that optional service is running. */
export function ServerCopiesLink({ playlistId }: { playlistId: string }) {
  const { data: installed } = useQuery({
    queryKey: ["server-copies", "installed"],
    queryFn: serverCopiesInstalled,
    staleTime: Number.POSITIVE_INFINITY,
  });
  if (!installed) return null;
  return (
    <a
      href={serverCopiesPlaylistHref(playlistId)}
      className="inline-flex items-center gap-1.5 rounded-lg border border-border-strong bg-surface px-3 py-1.5 font-medium text-fg text-xs transition-colors hover:bg-surface-strong"
    >
      <HardDrive className="h-3.5 w-3.5" aria-hidden="true" />
      {m.ui_server_copies_keep()}
    </a>
  );
}
