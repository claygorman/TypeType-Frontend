import { Clock3, EyeOff, MessageCircle, Share2, ThumbsDown, ThumbsUp } from "lucide-react";
import { useRef, useState } from "react";
import { useAuth } from "../hooks/use-auth";
import { useBlocked } from "../hooks/use-blocked";
import { useShareUrl } from "../hooks/use-share-url";
import { useVideoReaction, type VideoReaction } from "../hooks/use-video-reaction";
import { useWatchLaterPlaylist } from "../hooks/use-watch-later-playlist";
import { shortsRouteKey, toPublicShortsUrl } from "../lib/shorts-route";
import { toWatchLaterPayload } from "../lib/watch-later-mappers";
import { m } from "../paraglide/messages.js";
import type { VideoStream } from "../types/stream";
import { ShareSheet } from "./share-sheet";
import { ShortsActionButton } from "./shorts-action-button";

type Props = {
  stream: VideoStream;
  onOpenComments: () => void;
  className?: string;
  compact?: boolean;
  showComments?: boolean;
};

export function ShortsActions({
  stream,
  onOpenComments,
  className,
  compact,
  showComments = true,
}: Props) {
  const { isAuthed } = useAuth();
  const { copied, share } = useShareUrl();
  const [shareOpen, setShareOpen] = useState(false);
  const shareAnchorRef = useRef<HTMLButtonElement>(null);
  const { reaction, press, isPending: reactionPending } = useVideoReaction(stream.id);
  const watchLater = useWatchLaterPlaylist();
  const { addVideo } = useBlocked();

  const savedForLater = watchLater.isInWatchLater(stream.id);

  function requireAuth(): boolean {
    if (isAuthed) return true;
    const redirect = `/shorts?v=${encodeURIComponent(shortsRouteKey(stream.id))}`;
    window.location.assign(`/login?redirect=${encodeURIComponent(redirect)}`);
    return false;
  }

  function pressThumb(thumb: VideoReaction) {
    if (requireAuth()) void press(thumb);
  }

  async function toggleWatchLater() {
    if (!requireAuth()) return;
    await watchLater.toggle(toWatchLaterPayload(stream));
  }

  // Hides this short everywhere (same as "Block video" on video cards). The feed's
  // blocked filter drops it, so the next short slides into place.
  function hideShort() {
    if (!requireAuth()) return;
    addVideo.mutate({ url: stream.id, global: false });
  }

  return (
    <div className={`pointer-events-auto flex flex-col items-center gap-3 ${className ?? ""}`}>
      <ShortsActionButton
        icon={ThumbsUp}
        label={m.watch_like()}
        active={reaction === "like"}
        disabled={reactionPending}
        compact={compact}
        onClick={() => pressThumb("like")}
      />
      <ShortsActionButton
        icon={ThumbsDown}
        label={m.watch_dislike()}
        active={reaction === "dislike"}
        disabled={reactionPending}
        compact={compact}
        onClick={() => pressThumb("dislike")}
      />
      <ShortsActionButton
        icon={Clock3}
        label={m.portability_category_watch_later()}
        stateLabel={savedForLater ? m.watch_saved_later() : m.watch_save()}
        active={savedForLater}
        disabled={watchLater.isPending}
        compact={compact}
        onClick={() => void toggleWatchLater()}
      />
      {showComments && (
        <ShortsActionButton
          icon={MessageCircle}
          label={m.watch_comments()}
          compact={compact}
          onClick={onOpenComments}
        />
      )}
      <ShortsActionButton
        buttonRef={shareAnchorRef}
        icon={Share2}
        label={m.watch_share()}
        stateLabel={copied ? m.ui_copied() : m.ui_link()}
        compact={compact}
        onClick={() => setShareOpen(true)}
      />
      {isAuthed && (
        <ShortsActionButton
          icon={EyeOff}
          label={m.watch_block_video()}
          disabled={addVideo.isPending}
          compact={compact}
          onClick={hideShort}
        />
      )}
      {shareOpen && (
        <ShareSheet
          anchorEl={shareAnchorRef.current}
          sourceUrl={stream.id}
          typetypeUrl={toPublicShortsUrl(stream.id, window.location.origin)}
          title={stream.title}
          onShare={(url, title) => void share(url, title)}
          onClose={() => setShareOpen(false)}
        />
      )}
    </div>
  );
}
