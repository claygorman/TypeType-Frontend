import { useNavigate } from "@tanstack/react-router";
import { Menu } from "@videojs/react";
import { CalendarCheck, HardDrive, ListVideo, type LucideIcon } from "lucide-react";
import {
  offlineCopySummary,
  offlinePlaylistsHint,
  offlineSavedLabel,
} from "../lib/playlist-offline";
import { BAR_BUTTON, BAR_MENU_ITEM, BAR_MENU_POPUP } from "../lib/videojs-menu-classes";
import { m } from "../paraglide/messages.js";
import { useOfflinePlaybackStore } from "../stores/offline-playback-store";
import { MenuGroupSubmenu, RowLabel } from "./videojs-menu-section";

const INFO_ITEM = `${BAR_MENU_ITEM.replace("cursor-pointer", "cursor-default")} min-h-12`;
const MUTED = "px-3 text-white/60 text-xs";

// Read-only rows: still menu items so arrow keys and screen readers reach them, but choosing one keeps the menu open.
function InfoRow({ icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return (
    <Menu.Item className={INFO_ITEM} onClick={(event) => event.preventDefault()}>
      <RowLabel icon={icon} label={label} />
      <span className="ml-auto text-right text-white/60">{value}</span>
    </Menu.Item>
  );
}

// The green drive icon while the server copy plays: opens a gear-style menu that says which copy it is, when it was
// saved and which playlists keep it. It changes nothing; the playlist page has the controls.
export function SkinServerCopyMenu() {
  const info = useOfflinePlaybackStore((state) => state.info);
  const navigate = useNavigate();
  if (!info) return null;
  const summary = offlineCopySummary(info);
  const saved = offlineSavedLabel(info.savedAt);
  const label = m.ui_offline_details();
  return (
    <Menu.Root side="top" align="end">
      <Menu.Trigger
        aria-label={label}
        title={label}
        className={BAR_BUTTON}
        render={<button type="button" />}
      >
        <HardDrive className="size-5 text-green-400" aria-hidden="true" />
      </Menu.Trigger>
      <Menu.Popup className={`typetype-settings-menu ${BAR_MENU_POPUP}`}>
        <Menu.Content className="typetype-menu-content">
          <p className={`${MUTED} pt-2 pb-1 font-medium`}>{m.ui_offline_server_copy()}</p>
          {summary && (
            <InfoRow icon={HardDrive} label={m.ui_offline_details_copy()} value={summary} />
          )}
          {saved && (
            <InfoRow icon={CalendarCheck} label={m.ui_offline_details_saved()} value={saved} />
          )}
          {info.playlists.length > 0 && (
            <MenuGroupSubmenu
              icon={ListVideo}
              label={m.ui_offline_details_playlists()}
              hint={offlinePlaylistsHint(info.playlists)}
            >
              {info.playlists.map((playlist) => (
                <Menu.Item
                  key={playlist.id}
                  className={BAR_MENU_ITEM}
                  onSelect={() =>
                    void navigate({ to: "/playlists/$id", params: { id: playlist.id } })
                  }
                >
                  <span className="truncate">{playlist.name}</span>
                </Menu.Item>
              ))}
            </MenuGroupSubmenu>
          )}
          <Menu.Separator className="my-1 h-px bg-white/10" />
          <p className={`${MUTED} pt-1 pb-2`}>{m.ui_offline_details_footer()}</p>
        </Menu.Content>
      </Menu.Popup>
    </Menu.Root>
  );
}
