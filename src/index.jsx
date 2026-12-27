import { SeasonalAlbumView } from './SeasonalAlbumView';
import { clearSharedFileLookupCache } from './sharedResources';

export const reactClass = SeasonalAlbumView;

export const windowMode = true;

export const windowOptions = {
  width: 1120,
  height: 760,
  minWidth: 760,
  minHeight: 540,
};

function handleGameResponse(e) {
  if (e?.detail?.path === '/kcsapi/api_start2/getData') {
    clearSharedFileLookupCache();
    window.dispatchEvent(new CustomEvent('kcsa:start2-updated'));
  }
}

export function pluginDidLoad() {
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('game.response', handleGameResponse);
  }
}

export function pluginWillUnload() {
  if (typeof window !== 'undefined' && window.removeEventListener) {
    window.removeEventListener('game.response', handleGameResponse);
  }
}
