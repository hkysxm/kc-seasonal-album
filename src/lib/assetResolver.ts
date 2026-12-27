import type {
  GameServer,
  ShipFormData,
  ShipGroupFilter,
  StandardVoiceSlot,
} from '../types';

export type RuntimeMode = 'server' | 'static';

export const DEFAULT_GAME_SERVERS: GameServer[] = [
  { id: 'w01y', name: '横须贺镇守府 (w01y)', host: 'https://w01y.kancolle-server.com' },
  { id: 'w02k', name: '吴镇守府 (w02k)', host: 'https://w02k.kancolle-server.com' },
  { id: 'w03s', name: '佐世保镇守府 (w03s)', host: 'https://w03s.kancolle-server.com' },
  { id: 'w04m', name: '舞鹤镇守府 (w04m)', host: 'https://w04m.kancolle-server.com' },
  { id: 'w05o', name: '大凑警备府 (w05o)', host: 'https://w05o.kancolle-server.com' },
  { id: 'w06t', name: '特鲁克泊地 (w06t)', host: 'https://w06t.kancolle-server.com' },
];

export const DEFAULT_SHIP_GROUP_FILTERS: ShipGroupFilter[] = [
  { id: 'all', label: '全舰种' },
  { id: 'dd', label: '驱逐' },
  { id: 'cl', label: '轻巡/雷巡' },
  { id: 'ca', label: '重巡/航巡' },
  { id: 'bb', label: '战舰' },
  { id: 'cv', label: '空母' },
  { id: 'ss', label: '潜艇' },
  { id: 'de', label: '海防' },
  { id: 'aux', label: '辅助舰艇' },
];

export const DEFAULT_STANDARD_VOICE_SLOTS: StandardVoiceSlot[] = [
  { id: 1, key: 'Intro', label: '入手 / 介绍' },
  { id: 2, key: 'Sec1', label: '秘书舰1' },
  { id: 3, key: 'Sec2', label: '秘书舰2' },
  { id: 4, key: 'Sec3', label: '秘书舰3' },
  { id: 28, key: 'SecWed', label: '婚后母港' },
  { id: 29, key: 'Idle', label: '放置', requiresIdleFlag: true },
  { id: 27, key: 'Resupply', label: '补给' },
  { id: 24, key: 'Proposal', label: '结婚' },
  { id: 25, key: 'LibIntro', label: '图鉴介绍' },
  { id: 13, key: 'FleetOrg', label: '编成' },
  { id: 14, key: 'Sortie', label: '出击' },
  { id: 15, key: 'Battle', label: '战斗开始' },
  { id: 16, key: 'Atk1', label: '攻击1' },
  { id: 18, key: 'NightBattle', label: '夜战' },
  { id: 23, key: 'MVP', label: 'MVP' },
  { id: 7, key: 'Return', label: '归来' },
  { id: 11, key: 'DockLightDmg', label: '小破入渠' },
  { id: 12, key: 'DockMedDmg', label: '中破入渠' },
];

const RESOURCE_KEYS = [
  6657, 5699, 3371, 8909, 7719, 6229, 5449, 8561, 2987, 5501,
  3127, 9319, 4365, 9811, 9927, 2423, 3439, 1865, 5925, 4409,
  5509, 1517, 9695, 9255, 5325, 3691, 5519, 6949, 5607, 9539,
  4133, 7795, 5465, 2659, 6381, 6875, 4019, 9195, 5645, 2887,
  1213, 1815, 8671, 3015, 3147, 2991, 7977, 7045, 1619, 7909,
  4451, 6573, 4545, 8251, 5983, 2849, 7249, 7449, 9477, 5963,
  2711, 9019, 7375, 2201, 5631, 4893, 7653, 3719, 8819, 5839,
  1853, 9843, 9119, 7023, 5681, 2345, 9873, 6349, 9315, 3795,
  9737, 4633, 4173, 7549, 7171, 6147, 4723, 5039, 2723, 7815,
  6201, 5999, 5339, 4431, 2911, 4435, 3611, 4423, 9517, 3243,
];

const VC_KEYS = [
  604825, 607300, 613847, 615318, 624009, 631856, 635451, 637218, 640529,
  643036, 652687, 658008, 662481, 669598, 675545, 685034, 687703, 696444,
  702593, 703894, 711191, 714166, 720579, 728970, 738675, 740918, 743009,
  747240, 750347, 759846, 764051, 770064, 773457, 779858, 786843, 790526,
  799973, 803260, 808441, 816028, 825381, 827516, 832463, 837868, 843091,
  852548, 858315, 867580, 875771, 879698, 882759, 885564, 888837, 896168,
];

function createCipher(id: number, seed: string): string {
  let e = 0;
  for (let i = 0; i < seed.length; i++) e += seed.charCodeAt(i);
  const a = seed.length || 1;
  return (((17 * (id + 7) * RESOURCE_KEYS[(e + id * a) % 100]) % 8973) + 1000).toString();
}

function getServerHost(serverId: string): string {
  const found = DEFAULT_GAME_SERVERS.find((s) => s.id === serverId || s.host === serverId);
  return found ? found.host : DEFAULT_GAME_SERVERS[0].host;
}

export function resolveCgUrl(
  mode: RuntimeMode,
  form: Pick<ShipFormData, 'apiId' | 'graphFilename' | 'graphVersion'>,
  type: 'full' | 'full_dmg' | 'card' | 'card_dmg',
  serverId: string,
  downloadName?: string,
): string {
  if (mode === 'server') {
    const params = new URLSearchParams();
    if (serverId) params.set('server', serverId);
    if (downloadName) {
      params.set('download', '1');
      params.set('name', downloadName);
    }
    const qs = params.toString();
    return `/api/asset/cg/${form.apiId}/${type}${qs ? `?${qs}` : ''}`;
  }

  // Static mode: direct game server URL (zero proxy, zero CORS needed for <img>)
  const host = getServerHost(serverId);
  const cipher = createCipher(form.apiId, `ship_${type}`);
  const padId = String(form.apiId).padStart(4, '0');
  const isFull = type === 'full' || type === 'full_dmg';
  const suffix = isFull && form.graphFilename ? `_${form.graphFilename}` : '';
  const ver = form.graphVersion?.[0];
  const vq = ver && ver !== '1' ? `?version=${ver}` : '';
  return `${host}/kcs2/resources/ship/${type}/${padId}_${cipher}${suffix}.png${vq}`;
}

export function resolveBaseCgUrl(
  mode: RuntimeMode,
  fileName: string,
  directUrl: string,
): string {
  if (!fileName && !directUrl) return '';
  if (mode === 'server' && fileName) {
    return `/api/asset/yksk/${encodeURIComponent(fileName)}`;
  }
  return directUrl;
}

export function resolveVoiceUrl(
  mode: RuntimeMode,
  form: Pick<ShipFormData, 'apiId' | 'graphFilename' | 'graphVersion'>,
  voiceId: number,
  serverId: string,
  downloadName?: string,
): string {
  if (mode === 'server') {
    const params = new URLSearchParams();
    if (serverId) params.set('server', serverId);
    if (downloadName) {
      params.set('download', '1');
      params.set('name', downloadName);
    }
    const qs = params.toString();
    return `/api/asset/voice/${form.apiId}/${voiceId}${qs ? `?${qs}` : ''}`;
  }

  const host = getServerHost(serverId);
  const fn =
    voiceId >= 1 && voiceId <= 53
      ? (((form.apiId + 7) * 17 * (VC_KEYS[voiceId] - VC_KEYS[voiceId - 1])) % 99173) + 100000
      : voiceId;
  const vIdx = voiceId === 2 || voiceId === 3 ? 2 : 1;
  const ver = form.graphVersion?.[vIdx];
  const vq = ver && ver !== '1' ? `?version=${ver}` : '';
  return `${host}/kcs/sound/kc${form.graphFilename}/${fn}.mp3${vq}`;
}

let staticSubtitlesPromise: Promise<{
  zh: Record<string, Record<string, string>>;
  jp: Record<string, Record<string, string>>;
}> | null = null;

export async function fetchStandardSubtitles(
  mode: RuntimeMode,
  apiId: number,
): Promise<{ zh: Record<string, string>; jp: Record<string, string> }> {
  if (mode === 'server') {
    const res = await fetch(`/api/ship/${apiId}/standard-voices`);
    const data = await res.json();
    return { zh: data.zh || {}, jp: data.jp || {} };
  }

  if (!staticSubtitlesPromise) {
    staticSubtitlesPromise = fetch('./data/standard-subtitles.json')
      .then((r) => (r.ok ? r.json() : { zh: {}, jp: {} }))
      .catch(() => ({ zh: {}, jp: {} }));
  }
  const all = await staticSubtitlesPromise;
  return {
    zh: all.zh?.[String(apiId)] || {},
    jp: all.jp?.[String(apiId)] || {},
  };
}
