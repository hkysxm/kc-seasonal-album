export const GAME_SERVERS = [
  { id: 'w01y', name: '横须贺镇守府 (w01y)', host: 'https://w01y.kancolle-server.com' },
  { id: 'w02k', name: '吴镇守府 (w02k)', host: 'https://w02k.kancolle-server.com' },
  { id: 'w03s', name: '佐世保镇守府 (w03s)', host: 'https://w03s.kancolle-server.com' },
  { id: 'w04m', name: '舞鹤镇守府 (w04m)', host: 'https://w04m.kancolle-server.com' },
  { id: 'w05o', name: '大凑警备府 (w05o)', host: 'https://w05o.kancolle-server.com' },
  { id: 'w06t', name: '特鲁克泊地 (w06t)', host: 'https://w06t.kancolle-server.com' },
];

export const DEFAULT_SERVER_HOST = GAME_SERVERS[0].host;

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

export function createCipher(id, seed) {
  let e = 0;
  for (let i = 0; i < seed.length; i++) {
    e += seed.charCodeAt(i);
  }
  const a = seed.length || 1;
  return (((17 * (id + 7) * RESOURCE_KEYS[(e + id * a) % 100]) % 8973) + 1000).toString();
}

export function getShipImagePath(shipId, graph, type = 'full', damaged = false) {
  const ntype = damaged ? `${type}_dmg` : type;
  const cipher = createCipher(shipId, `ship_${ntype}`);
  const padId = String(shipId).padStart(4, '0');
  const suffix = type === 'full' && graph?.api_filename ? `_${graph.api_filename}` : '';
  const ver = graph?.api_version?.[0];
  const vq = ver && ver !== '1' ? `?version=${ver}` : '';
  return `/kcs2/resources/ship/${ntype}/${padId}_${cipher}${suffix}.png${vq}`;
}

export function getShipImageUrl(serverHost, shipId, graph, type = 'full', damaged = false) {
  return `${serverHost}${getShipImagePath(shipId, graph, type, damaged)}`;
}

export function computeVoiceFilename(shipId, voiceId) {
  if (voiceId >= 1 && voiceId <= 53) {
    const diff = VC_KEYS[voiceId] - VC_KEYS[voiceId - 1];
    return (((shipId + 7) * 17 * diff) % 99173) + 100000;
  }
  return voiceId;
}

export function getVoicePath(shipId, graph, voiceId) {
  const fn = computeVoiceFilename(shipId, voiceId);
  const vIdx = voiceId === 2 || voiceId === 3 ? 2 : 1;
  const ver = graph?.api_version?.[vIdx];
  const vq = ver && ver !== '1' ? `?version=${ver}` : '';
  return `/kcs/sound/kc${graph.api_filename}/${fn}.mp3${vq}`;
}

export function getVoiceUrl(serverHost, shipId, graph, voiceId) {
  return `${serverHost}${getVoicePath(shipId, graph, voiceId)}`;
}

/**
 * Voice slots that KanColle actually uses for limited-time seasonal voice lines.
 */
export const SEASONAL_VOICE_SLOTS = [
  { id: 2, key: 'Sec1', label: '秘书舰1', short: '母港1', primary: true },
  { id: 3, key: 'Sec2', label: '秘书舰2', short: '母港2', primary: true },
  { id: 4, key: 'Sec3', label: '秘书舰3', short: '母港3', primary: true },
  { id: 29, key: 'Idle', label: '放置', short: '放置', requiresIdleFlag: true },
  { id: 27, key: 'Resupply', label: '补给', short: '补给' },
  { id: 28, key: 'SecWed', label: '婚后母港', short: '婚后' },
];

/**
 * Common standard voice slots shown in the detail modal's "More Voices" tab.
 */
export const STANDARD_VOICE_SLOTS = [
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

export const SHIP_TYPE_NAMES = {
  1: { name: '海防舰', short: 'DE', group: 'de' },
  2: { name: '驱逐舰', short: 'DD', group: 'dd' },
  3: { name: '轻巡洋舰', short: 'CL', group: 'cl' },
  4: { name: '重雷装巡洋舰', short: 'CLT', group: 'cl' },
  5: { name: '重巡洋舰', short: 'CA', group: 'ca' },
  6: { name: '航空巡洋舰', short: 'CAV', group: 'ca' },
  7: { name: '轻空母', short: 'CVL', group: 'cv' },
  8: { name: '战舰', short: 'FBB', group: 'bb' },
  9: { name: '战舰', short: 'BB', group: 'bb' },
  10: { name: '航空战舰', short: 'BBV', group: 'bb' },
  11: { name: '正规空母', short: 'CV', group: 'cv' },
  12: { name: '超弩级战舰', short: 'BB', group: 'bb' },
  13: { name: '潜水艇', short: 'SS', group: 'ss' },
  14: { name: '潜水空母', short: 'SSV', group: 'ss' },
  16: { name: '水上机母舰', short: 'AV', group: 'aux' },
  17: { name: '扬陆舰', short: 'LHA', group: 'aux' },
  18: { name: '装甲空母', short: 'CVB', group: 'cv' },
  19: { name: '工作舰', short: 'AR', group: 'aux' },
  20: { name: '潜水母舰', short: 'AS', group: 'aux' },
  21: { name: '练习巡洋舰', short: 'CT', group: 'cl' },
  22: { name: '补给舰', short: 'AO', group: 'aux' },
};

export const SHIP_GROUP_FILTERS = [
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
