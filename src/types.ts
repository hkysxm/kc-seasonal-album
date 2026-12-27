export interface GameServer {
  id: string;
  name: string;
  host: string;
}

export interface ShipGroupFilter {
  id: string;
  label: string;
}

export interface StandardVoiceSlot {
  id: number;
  key: string;
  label: string;
  requiresIdleFlag?: boolean;
}

export interface SeasonalCgInfo {
  liveSize: number;
  baseSize: number;
  baseFile: string;
  baseUrl: string;
  baseDmgFile: string;
  baseDmgUrl: string;
  diffRatio: number;
  maxPatchCount: number;
  dimChanged: boolean;
  lastModified: string;
  lastModifiedDate: string;
  dmgExists: boolean;
  dmgSize: number;
  dmgLastModifiedDate: string;
}

export interface SeasonalVoiceInfo {
  voiceId: number;
  slotKey: string;
  slotLabel: string;
  slotShort: string;
  liveSize: number;
  normalSizes: number[];
  lastModified: string;
  lastModifiedDate: string;
  matched?: boolean;
  isBrandNew?: boolean;
  seasonLabel?: string;
  allSeasons?: string[];
  matchedFile?: string | null;
  ja?: string;
  zh?: string;
  subtitleSource?: string;
  formApiId?: number;
  formName?: string;
}

export interface ShipFormData {
  apiId: number;
  sortNo: number;
  jpName: string;
  zhName: string;
  enName: string;
  wikiId: string;
  stype: number;
  stypeName: string;
  stypeShort: string;
  stypeGroup: string;
  voiceFlag: number;
  graphFilename?: string;
  graphVersion?: string[];
  hasSeasonalCg: boolean;
  seasonalCg: SeasonalCgInfo | null;
  hasSeasonalVoice: boolean;
  seasonalVoices: SeasonalVoiceInfo[];
  baseCgFile: string;
  baseCgUrl: string;
  baseCgDmgFile: string;
  baseCgDmgUrl: string;
}

export interface CharacterData {
  rootId: number;
  sortNo: number;
  jpName: string;
  yomi: string;
  zhName: string;
  enName: string;
  wikiId: string;
  stype: number;
  stypeName: string;
  stypeShort: string;
  stypeGroup: string;
  hasSeasonalCg: boolean;
  hasSeasonalVoice: boolean;
  cgFormCount: number;
  voiceCount: number;
  previewFormApiId: number;
  previewFormName: string;
  latestDate: string;
  latestCgDate: string;
  latestVoiceDate: string;
  seasonTags: string[];
  primaryVoices: SeasonalVoiceInfo[];
  forms: ShipFormData[];
}

export interface ScanStats {
  totalPlayerForms: number;
  totalCharacters: number;
  activeCharacters: number;
  cgCharacters: number;
  cgForms: number;
  voiceCharacters: number;
  uniqueVoices: number;
  bothCharacters: number;
  rejectedCgFalsePositives: number;
  latestWaveDate: string;
}

export interface UpdateWave {
  date: string;
  count: number;
}

export interface ScanResult {
  scannedAt: string;
  durationMs: number;
  serverHost: string;
  stats: ScanStats;
  updateWaves: UpdateWave[];
  characters: CharacterData[];
}

export interface ScanProgress {
  stage: string;
  message: string;
  current: number;
  total: number;
}
