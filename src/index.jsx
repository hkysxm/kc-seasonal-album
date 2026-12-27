import {
  notifyStart2Updated,
  startBackgroundScheduler,
  stopBackgroundScheduler,
} from './bgScanner';
import { SeasonalAlbumView } from './SeasonalAlbumView';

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
    notifyStart2Updated();
  }
}

export function pluginDidLoad() {
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('game.response', handleGameResponse);
  }
  // Automatically sync in background after poi finishes startup (ready to use when opened!)
  startBackgroundScheduler();
}

export function pluginWillUnload() {
  stopBackgroundScheduler();
  if (typeof window !== 'undefined' && window.removeEventListener) {
    window.removeEventListener('game.response', handleGameResponse);
  }
}
