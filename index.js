var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf, __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: !0 });
}, __copyProps = (to, from, except, desc) => {
  if (from && typeof from == "object" || typeof from == "function")
    for (let key of __getOwnPropNames(from))
      !__hasOwnProp.call(to, key) && key !== except && __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: !0 }) : target,
  mod
)), __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: !0 }), mod);

// src/index.jsx
var index_exports = {};
__export(index_exports, {
  pluginDidLoad: () => pluginDidLoad,
  pluginWillUnload: () => pluginWillUnload,
  reactClass: () => reactClass,
  windowMode: () => windowMode,
  windowOptions: () => windowOptions
});
module.exports = __toCommonJS(index_exports);

// src/bgScanner.js
var import_node_crypto2 = __toESM(require("crypto"));

// src/scanner.js
var import_node_crypto = __toESM(require("crypto"));

// src/canvasVerifier.js
var import_node_fs2 = __toESM(require("fs"));

// src/net.js
var import_node_http = __toESM(require("http")), import_node_https = __toESM(require("https")), import_node_zlib = __toESM(require("zlib")), HTTP_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36", httpsAgent = new import_node_https.default.Agent({ keepAlive: !0, maxSockets: 64 }), httpAgent = new import_node_http.default.Agent({ keepAlive: !0, maxSockets: 64 });
function nodeRequest(urlStr, { method = "GET", timeoutMs = 15e3, headers = {}, maxRedirects = 4 } = {}) {
  return new Promise((resolve, reject) => {
    let parsed;
    try {
      parsed = new URL(urlStr);
    } catch (e) {
      return reject(e);
    }
    let isHttps = parsed.protocol === "https:", req = (isHttps ? import_node_https.default : import_node_http.default).request(
      parsed,
      {
        method,
        agent: isHttps ? httpsAgent : httpAgent,
        headers: {
          "User-Agent": HTTP_UA,
          "Accept-Encoding": method === "HEAD" ? "identity" : "gzip, deflate",
          ...headers
        },
        timeout: timeoutMs
      },
      (res) => {
        let status = res.statusCode || 0;
        if (status >= 300 && status < 400 && res.headers.location && maxRedirects > 0) {
          res.resume();
          let nextUrl = new URL(res.headers.location, parsed).toString();
          return resolve(
            nodeRequest(nextUrl, {
              method,
              timeoutMs,
              headers,
              maxRedirects: maxRedirects - 1
            })
          );
        }
        if (method === "HEAD")
          return res.resume(), resolve({
            ok: status >= 200 && status < 300,
            status,
            headers: res.headers,
            body: Buffer.alloc(0)
          });
        let stream = res, enc = (res.headers["content-encoding"] || "").toLowerCase();
        enc === "gzip" ? stream = res.pipe(import_node_zlib.default.createGunzip()) : enc === "deflate" && (stream = res.pipe(import_node_zlib.default.createInflate()));
        let chunks = [];
        stream.on("data", (c) => chunks.push(c)), stream.on("end", () => {
          resolve({
            ok: status >= 200 && status < 300,
            status,
            headers: res.headers,
            body: Buffer.concat(chunks)
          });
        }), stream.on("error", reject);
      }
    );
    req.on("timeout", () => {
      req.destroy(new Error(`Timeout (${timeoutMs}ms) for ${urlStr}`));
    }), req.on("error", reject), req.end();
  });
}
async function requestWithRetry(url, options = {}, retries = 1) {
  let lastErr;
  for (let i = 0; i <= retries; i++)
    try {
      let res = await nodeRequest(url, options);
      if (res.status >= 500 && i < retries) {
        await new Promise((r) => setTimeout(r, 300 * (i + 1)));
        continue;
      }
      return res;
    } catch (err) {
      lastErr = err, i < retries && await new Promise((r) => setTimeout(r, 350 * (i + 1)));
    }
  throw lastErr;
}
async function fetchJson(url, opts = {}) {
  let res = await requestWithRetry(url, { ...opts, method: "GET" }, opts.retries ?? 2);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return JSON.parse(res.body.toString("utf8"));
}
async function fetchText(url, opts = {}) {
  let res = await requestWithRetry(url, { ...opts, method: "GET" }, opts.retries ?? 1);
  return { ok: res.ok, status: res.status, text: res.body.toString("utf8") };
}
async function fetchBuffer(url, opts = {}) {
  let res = await requestWithRetry(url, { ...opts, method: "GET" }, opts.retries ?? 1);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.body;
}
async function mapLimit(items, limit, fn) {
  let results = new Array(items.length), idx = 0;
  async function worker() {
    for (; idx < items.length; ) {
      let i = idx++;
      results[i] = await fn(items[i], i);
    }
  }
  return await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker)), results;
}

// src/sharedResources.js
var import_node_fs = __toESM(require("fs")), import_node_os = __toESM(require("os")), import_node_path = __toESM(require("path")), import_node_url = require("url");

// src/kcCrypto.js
var GAME_SERVERS = [
  { id: "poi", name: "\u8DDF\u968F poi \u5F53\u524D\u670D\u52A1\u5668\uFF08\u81EA\u52A8\uFF09", host: "" },
  { id: "w01y", name: "\u6A2A\u987B\u8D3A\u9547\u5B88\u5E9C (w01y)", host: "https://w01y.kancolle-server.com" },
  { id: "w02k", name: "\u5434\u9547\u5B88\u5E9C (w02k)", host: "https://w02k.kancolle-server.com" },
  { id: "w03s", name: "\u4F50\u4E16\u4FDD\u9547\u5B88\u5E9C (w03s)", host: "https://w03s.kancolle-server.com" },
  { id: "w04m", name: "\u821E\u9E64\u9547\u5B88\u5E9C (w04m)", host: "https://w04m.kancolle-server.com" },
  { id: "w05o", name: "\u5927\u51D1\u8B66\u5907\u5E9C (w05o)", host: "https://w05o.kancolle-server.com" },
  { id: "w06t", name: "\u7279\u9C81\u514B\u6CCA\u5730 (w06t)", host: "https://w06t.kancolle-server.com" }
], DEFAULT_FALLBACK_HOST = "https://w01y.kancolle-server.com", RESOURCE_KEYS = [
  6657,
  5699,
  3371,
  8909,
  7719,
  6229,
  5449,
  8561,
  2987,
  5501,
  3127,
  9319,
  4365,
  9811,
  9927,
  2423,
  3439,
  1865,
  5925,
  4409,
  5509,
  1517,
  9695,
  9255,
  5325,
  3691,
  5519,
  6949,
  5607,
  9539,
  4133,
  7795,
  5465,
  2659,
  6381,
  6875,
  4019,
  9195,
  5645,
  2887,
  1213,
  1815,
  8671,
  3015,
  3147,
  2991,
  7977,
  7045,
  1619,
  7909,
  4451,
  6573,
  4545,
  8251,
  5983,
  2849,
  7249,
  7449,
  9477,
  5963,
  2711,
  9019,
  7375,
  2201,
  5631,
  4893,
  7653,
  3719,
  8819,
  5839,
  1853,
  9843,
  9119,
  7023,
  5681,
  2345,
  9873,
  6349,
  9315,
  3795,
  9737,
  4633,
  4173,
  7549,
  7171,
  6147,
  4723,
  5039,
  2723,
  7815,
  6201,
  5999,
  5339,
  4431,
  2911,
  4435,
  3611,
  4423,
  9517,
  3243
], VC_KEYS = [
  604825,
  607300,
  613847,
  615318,
  624009,
  631856,
  635451,
  637218,
  640529,
  643036,
  652687,
  658008,
  662481,
  669598,
  675545,
  685034,
  687703,
  696444,
  702593,
  703894,
  711191,
  714166,
  720579,
  728970,
  738675,
  740918,
  743009,
  747240,
  750347,
  759846,
  764051,
  770064,
  773457,
  779858,
  786843,
  790526,
  799973,
  803260,
  808441,
  816028,
  825381,
  827516,
  832463,
  837868,
  843091,
  852548,
  858315,
  867580,
  875771,
  879698,
  882759,
  885564,
  888837,
  896168
];
function createCipher(id, seed) {
  let e = 0;
  for (let i = 0; i < seed.length; i++) e += seed.charCodeAt(i);
  let a = seed.length || 1;
  return (17 * (id + 7) * RESOURCE_KEYS[(e + id * a) % 100] % 8973 + 1e3).toString();
}
function getShipImagePathParts(shipId, graphFilename, graphVersion, type = "full", damaged = !1) {
  let ntype = damaged ? `${type}_dmg` : type, cipher = createCipher(shipId, `ship_${ntype}`), padId = String(shipId).padStart(4, "0"), suffix = type === "full" && graphFilename ? `_${graphFilename}` : "", relPath = `/kcs2/resources/ship/${ntype}/${padId}_${cipher}${suffix}.png`, ver = graphVersion == null ? void 0 : graphVersion[0], versionQuery = ver && ver !== "1" ? `?version=${ver}` : "";
  return { relPath, versionQuery };
}
function getVoicePathParts(shipId, graphFilename, graphVersion, voiceId) {
  let fn = voiceId >= 1 && voiceId <= 53 ? (shipId + 7) * 17 * (VC_KEYS[voiceId] - VC_KEYS[voiceId - 1]) % 99173 + 1e5 : voiceId, relPath = `/kcs/sound/kc${graphFilename}/${fn}.mp3`, vIdx = voiceId === 2 || voiceId === 3 ? 2 : 1, ver = graphVersion == null ? void 0 : graphVersion[vIdx], versionQuery = ver && ver !== "1" ? `?version=${ver}` : "";
  return { relPath, versionQuery };
}
var SEASONAL_VOICE_SLOTS = [
  { id: 2, key: "Sec1", label: "\u79D8\u4E66\u82301", short: "\u6BCD\u6E2F1", primary: !0 },
  { id: 3, key: "Sec2", label: "\u79D8\u4E66\u82302", short: "\u6BCD\u6E2F2", primary: !0 },
  { id: 4, key: "Sec3", label: "\u79D8\u4E66\u82303", short: "\u6BCD\u6E2F3", primary: !0 },
  { id: 29, key: "Idle", label: "\u653E\u7F6E", short: "\u653E\u7F6E", requiresIdleFlag: !0 },
  { id: 27, key: "Resupply", label: "\u8865\u7ED9", short: "\u8865\u7ED9" },
  { id: 28, key: "SecWed", label: "\u5A5A\u540E\u6BCD\u6E2F", short: "\u5A5A\u540E" }
], STANDARD_VOICE_SLOTS = [
  { id: 1, key: "Intro", label: "\u5165\u624B / \u4ECB\u7ECD" },
  { id: 2, key: "Sec1", label: "\u79D8\u4E66\u82301" },
  { id: 3, key: "Sec2", label: "\u79D8\u4E66\u82302" },
  { id: 4, key: "Sec3", label: "\u79D8\u4E66\u82303" },
  { id: 28, key: "SecWed", label: "\u5A5A\u540E\u6BCD\u6E2F" },
  { id: 29, key: "Idle", label: "\u653E\u7F6E", requiresIdleFlag: !0 },
  { id: 27, key: "Resupply", label: "\u8865\u7ED9" },
  { id: 24, key: "Proposal", label: "\u7ED3\u5A5A" },
  { id: 25, key: "LibIntro", label: "\u56FE\u9274\u4ECB\u7ECD" },
  { id: 13, key: "FleetOrg", label: "\u7F16\u6210" },
  { id: 14, key: "Sortie", label: "\u51FA\u51FB" },
  { id: 15, key: "Battle", label: "\u6218\u6597\u5F00\u59CB" },
  { id: 16, key: "Atk1", label: "\u653B\u51FB1" },
  { id: 18, key: "NightBattle", label: "\u591C\u6218" },
  { id: 23, key: "MVP", label: "MVP" },
  { id: 7, key: "Return", label: "\u5F52\u6765" },
  { id: 11, key: "DockLightDmg", label: "\u5C0F\u7834\u5165\u6E20" },
  { id: 12, key: "DockMedDmg", label: "\u4E2D\u7834\u5165\u6E20" }
], SHIP_TYPE_NAMES = {
  1: { name: "\u6D77\u9632\u8230", short: "DE", group: "de" },
  2: { name: "\u9A71\u9010\u8230", short: "DD", group: "dd" },
  3: { name: "\u8F7B\u5DE1\u6D0B\u8230", short: "CL", group: "cl" },
  4: { name: "\u91CD\u96F7\u88C5\u5DE1\u6D0B\u8230", short: "CLT", group: "cl" },
  5: { name: "\u91CD\u5DE1\u6D0B\u8230", short: "CA", group: "ca" },
  6: { name: "\u822A\u7A7A\u5DE1\u6D0B\u8230", short: "CAV", group: "ca" },
  7: { name: "\u8F7B\u7A7A\u6BCD", short: "CVL", group: "cv" },
  8: { name: "\u6218\u8230", short: "FBB", group: "bb" },
  9: { name: "\u6218\u8230", short: "BB", group: "bb" },
  10: { name: "\u822A\u7A7A\u6218\u8230", short: "BBV", group: "bb" },
  11: { name: "\u6B63\u89C4\u7A7A\u6BCD", short: "CV", group: "cv" },
  12: { name: "\u8D85\u5F29\u7EA7\u6218\u8230", short: "BB", group: "bb" },
  13: { name: "\u6F5C\u6C34\u8247", short: "SS", group: "ss" },
  14: { name: "\u6F5C\u6C34\u7A7A\u6BCD", short: "SSV", group: "ss" },
  16: { name: "\u6C34\u4E0A\u673A\u6BCD\u8230", short: "AV", group: "aux" },
  17: { name: "\u626C\u9646\u8230", short: "LHA", group: "aux" },
  18: { name: "\u88C5\u7532\u7A7A\u6BCD", short: "CVB", group: "cv" },
  19: { name: "\u5DE5\u4F5C\u8230", short: "AR", group: "aux" },
  20: { name: "\u6F5C\u6C34\u6BCD\u8230", short: "AS", group: "aux" },
  21: { name: "\u7EC3\u4E60\u5DE1\u6D0B\u8230", short: "CT", group: "cl" },
  22: { name: "\u8865\u7ED9\u8230", short: "AO", group: "aux" }
}, SHIP_GROUP_FILTERS = [
  { id: "all", label: "\u5168\u8230\u79CD" },
  { id: "dd", label: "\u9A71\u9010" },
  { id: "cl", label: "\u8F7B\u5DE1/\u96F7\u5DE1" },
  { id: "ca", label: "\u91CD\u5DE1/\u822A\u5DE1" },
  { id: "bb", label: "\u6218\u8230" },
  { id: "cv", label: "\u7A7A\u6BCD" },
  { id: "ss", label: "\u6F5C\u8247" },
  { id: "de", label: "\u6D77\u9632" },
  { id: "aux", label: "\u8F85\u52A9\u8230\u8247" }
];

// src/sharedResources.js
var PLUGIN_DATA_DIR_NAME = "poi-plugin-seasonal-album";
function getWindowSafe() {
  return typeof window < "u" ? window : {};
}
function getAppDataDir() {
  let w = getWindowSafe();
  return w.APPDATA_PATH ? w.APPDATA_PATH : import_node_path.default.join(import_node_os.default.homedir(), ".poi-seasonal-album");
}
function getPluginCacheDir() {
  let dir = import_node_path.default.join(getAppDataDir(), PLUGIN_DATA_DIR_NAME);
  try {
    import_node_fs.default.mkdirSync(dir, { recursive: !0 });
  } catch {
  }
  return dir;
}
function readPluginCache(filename, maxAgeMs = 1 / 0) {
  try {
    let fp = import_node_path.default.join(getPluginCacheDir(), filename), stat = import_node_fs.default.statSync(fp);
    return Date.now() - stat.mtimeMs > maxAgeMs ? null : JSON.parse(import_node_fs.default.readFileSync(fp, "utf8"));
  } catch {
    return null;
  }
}
function writePluginCache(filename, data) {
  try {
    let dir = getPluginCacheDir(), fp = import_node_path.default.join(dir, filename), tmp = `${fp}.${Date.now()}.tmp`;
    import_node_fs.default.writeFileSync(tmp, JSON.stringify(data), "utf8");
    try {
      import_node_fs.default.renameSync(tmp, fp);
    } catch {
      import_node_fs.default.copyFileSync(tmp, fp);
      try {
        import_node_fs.default.unlinkSync(tmp);
      } catch {
      }
    }
  } catch (err) {
    console.warn("[SeasonalAlbum] Failed to write cache:", filename, err.message);
  }
}
function getPoiCacheDir() {
  var _a, _b;
  let w = getWindowSafe(), defaultCache = w.DEFAULT_CACHE_PATH || import_node_path.default.join(getAppDataDir(), "MyCache");
  try {
    let electron = require("electron");
    if ((_a = electron == null ? void 0 : electron.remote) != null && _a.getGlobal) {
      let g = electron.remote.getGlobal("DEFAULT_CACHE_PATH");
      g && (defaultCache = g);
    }
  } catch {
  }
  try {
    if ((_b = w.config) != null && _b.get)
      return w.config.get("poi.misc.cache.path", defaultCache) || defaultCache;
  } catch {
  }
  return defaultCache;
}
var hackFileLookupCache = /* @__PURE__ */ new Map();
function clearSharedFileLookupCache() {
  hackFileLookupCache.clear();
}
function findSharedGameFilePath(relPath) {
  if (!relPath) return null;
  if (hackFileLookupCache.has(relPath)) return hackFileLookupCache.get(relPath);
  let cleanRel = relPath.replace(/^\/+/, ""), originPath = import_node_path.default.join(getPoiCacheDir(), "KanColle", ...cleanRel.split("/")), parts = originPath.split("."), ext = parts.length > 1 ? parts.pop() : "";
  parts.push("hack"), ext && parts.push(ext);
  let hackedPath = parts.join("."), found = null;
  try {
    import_node_fs.default.accessSync(hackedPath, import_node_fs.default.constants.R_OK), found = hackedPath;
  } catch {
    try {
      import_node_fs.default.accessSync(originPath, import_node_fs.default.constants.R_OK), found = originPath;
    } catch {
      found = null;
    }
  }
  return hackFileLookupCache.set(relPath, found), found;
}
function resolveSharedAsset(relPath, versionQuery, serverHost) {
  let localPath = findSharedGameFilePath(relPath);
  return localPath ? {
    url: (0, import_node_url.pathToFileURL)(localPath).href,
    fromPoiCache: !0,
    localPath
  } : {
    url: `${serverHost}${relPath}${versionQuery || ""}`,
    fromPoiCache: !1,
    localPath: null
  };
}
function getSharedServerHost(overrideHost = "") {
  var _a, _b, _c;
  if (overrideHost) return overrideHost;
  let w = getWindowSafe();
  try {
    let state = (_a = w.getStore) == null ? void 0 : _a.call(w), ip = (_c = (_b = state == null ? void 0 : state.info) == null ? void 0 : _b.server) == null ? void 0 : _c.ip;
    if (ip)
      return /^https?:\/\//i.test(ip) ? ip.replace(/\/$/, "") : `${/^\d+\.\d+\.\d+\.\d+$/.test(ip) ? "http" : "https"}://${ip}`;
  } catch {
  }
  return DEFAULT_FALLBACK_HOST;
}
function getPoiVolume() {
  var _a, _b, _c, _d, _e, _f;
  let w = getWindowSafe();
  try {
    let state = (_a = w.getStore) == null ? void 0 : _a.call(w), vol = ((_d = (_c = (_b = state == null ? void 0 : state.config) == null ? void 0 : _b.poi) == null ? void 0 : _c.misc) == null ? void 0 : _d.volume) ?? ((_f = (_e = w.config) == null ? void 0 : _e.get) == null ? void 0 : _f.call(_e, "poi.misc.volume", 0.8));
    if (typeof vol == "number" && vol >= 0 && vol <= 1) return vol;
  } catch {
  }
  return 0.8;
}
async function getSharedMasterData() {
  var _a, _b, _c, _d, _e, _f, _g, _h;
  let w = getWindowSafe();
  try {
    let state = (_a = w.getStore) == null ? void 0 : _a.call(w), shipsObj = (_b = state == null ? void 0 : state.const) == null ? void 0 : _b.$ships, graphsArr = (_c = state == null ? void 0 : state.const) == null ? void 0 : _c.$shipgraph;
    if (shipsObj && Object.keys(shipsObj).length > 100 && Array.isArray(graphsArr) && graphsArr.length > 100)
      return {
        source: "poi-live-store",
        sourceLabel: "poi \u5B9E\u65F6\u6E38\u620F\u4E3B\u6570\u636E (\u96F6\u78C1\u76D8\u5360\u7528)",
        api_mst_ship: Object.values(shipsObj),
        api_mst_shipgraph: graphsArr
      };
  } catch {
  }
  try {
    let navyMasterPath = import_node_path.default.join(getAppDataDir(), "navy-album", "master.json");
    if (import_node_fs.default.existsSync(navyMasterPath)) {
      let parsed = JSON.parse(import_node_fs.default.readFileSync(navyMasterPath, "utf8")), data = (_d = parsed == null ? void 0 : parsed.api_data) != null && _d.api_mst_ship ? parsed.api_data : parsed;
      if (((_e = data == null ? void 0 : data.api_mst_ship) == null ? void 0 : _e.length) > 100 && ((_f = data == null ? void 0 : data.api_mst_shipgraph) == null ? void 0 : _f.length) > 100)
        return {
          source: "navy-album-master",
          sourceLabel: "\u5171\u7528\u6D77\u8272\u76F8\u7C3F master.json (\u96F6\u91CD\u590D\u5B58\u50A8)",
          api_mst_ship: data.api_mst_ship,
          api_mst_shipgraph: data.api_mst_shipgraph
        };
    }
  } catch {
  }
  let sources = [
    "https://raw.githubusercontent.com/Tibowl/api_start2/master/start2.json",
    "https://api.kcwiki.moe/start2"
  ], lastErr;
  for (let url of sources)
    try {
      let raw = await fetchJson(url, { timeoutMs: 25e3 }), data = (_g = raw == null ? void 0 : raw.api_data) != null && _g.api_mst_ship ? raw.api_data : raw;
      if (((_h = data == null ? void 0 : data.api_mst_ship) == null ? void 0 : _h.length) > 100)
        return {
          source: "tibowl-memory",
          sourceLabel: "Tibowl \u5B9E\u65F6 start2 (\u4EC5\u5185\u5B58\u52A0\u8F7D)",
          api_mst_ship: data.api_mst_ship,
          api_mst_shipgraph: data.api_mst_shipgraph
        };
    } catch (err) {
      lastErr = err;
    }
  throw lastErr || new Error("\u65E0\u6CD5\u83B7\u53D6 start2 \u4E3B\u6570\u636E");
}
function getPoiTranslatedShipName(jpName, apiId) {
  var _a, _b, _c, _d, _e, _f, _g, _h, _i;
  let w = getWindowSafe();
  try {
    let t = ((_b = (_a = w.i18next) == null ? void 0 : _a.getFixedT) == null ? void 0 : _b.call(_a, "zh-CN", "resources")) || ((_d = (_c = w.i18n) == null ? void 0 : _c.resources) == null ? void 0 : _d.__);
    if (typeof t == "function") {
      let translated = t(jpName);
      if (translated && translated !== jpName) return translated;
    }
  } catch {
  }
  try {
    let wctfShip = (_h = (_g = (_f = (_e = w.getStore) == null ? void 0 : _e.call(w)) == null ? void 0 : _f.wctf) == null ? void 0 : _g.ships) == null ? void 0 : _h[apiId];
    if ((_i = wctfShip == null ? void 0 : wctfShip.name) != null && _i.zh_cn) {
      let suffix = wctfShip.name.suffix ? wctfShip.name.suffix : "";
      return `${wctfShip.name.zh_cn}${suffix}`;
    }
  } catch {
  }
  return null;
}
var sharedSubsMem = null;
function findSharedSubtitlePaths() {
  let w = getWindowSafe(), appData = getAppDataDir(), pluginPath = w.PLUGIN_PATH || import_node_path.default.join(appData, "plugins"), candidates = [
    {
      label: "poi-plugin-subtitle (\u7528\u6237\u6700\u65B0\u5B57\u5E55\u7F13\u5B58)",
      zh: import_node_path.default.join(appData, "poi-plugin-subtitle", "i18n", "zh-CN.json"),
      jp: import_node_path.default.join(appData, "poi-plugin-subtitle", "i18n", "ja-JP.json")
    },
    {
      label: "poi-plugin-subtitle (\u63D2\u4EF6\u5185\u7F6E\u5B57\u5E55\u5E93)",
      zh: import_node_path.default.join(pluginPath, "node_modules", "poi-plugin-subtitle", "data", "zh-CN.json"),
      jp: import_node_path.default.join(pluginPath, "node_modules", "poi-plugin-subtitle", "data", "ja-JP.json")
    }
  ];
  for (let c of candidates)
    if (import_node_fs.default.existsSync(c.zh) || import_node_fs.default.existsSync(c.jp)) return c;
  return null;
}
async function getSharedSubtitles() {
  if (sharedSubsMem) return sharedSubsMem;
  let local = findSharedSubtitlePaths();
  if (local)
    try {
      let zh = import_node_fs.default.existsSync(local.zh) ? JSON.parse(import_node_fs.default.readFileSync(local.zh, "utf8")) : {}, jp = import_node_fs.default.existsSync(local.jp) ? JSON.parse(import_node_fs.default.readFileSync(local.jp, "utf8")) : {};
      return sharedSubsMem = {
        source: "poi-plugin-subtitle",
        sourceLabel: local.label,
        version: String(zh.version || jp.version || ""),
        zh,
        jp
      }, sharedSubsMem;
    } catch {
    }
  try {
    let [verRes, zh, jp] = await Promise.all([
      fetchJson("https://api.kcwiki.moe/subtitles/version", { timeoutMs: 1e4 }),
      fetchJson("https://api.kcwiki.moe/subtitles/zh-cn", { timeoutMs: 25e3 }),
      fetchJson("https://api.kcwiki.moe/subtitles/jp", { timeoutMs: 25e3 })
    ]);
    return sharedSubsMem = {
      source: "remote-memory",
      sourceLabel: "\u5728\u7EBF\u5B57\u5E55 (\u4EC5\u5185\u5B58\uFF0C\u672A\u5B89\u88C5 poi-plugin-subtitle)",
      version: String((verRes == null ? void 0 : verRes.version) || ""),
      zh: zh || {},
      jp: jp || {}
    }, sharedSubsMem;
  } catch {
    return { source: "none", sourceLabel: "\u65E0\u5B57\u5E55\u6570\u636E", version: "", zh: {}, jp: {} };
  }
}
function isNavyAlbumAvailable() {
  var _a, _b, _c;
  let w = getWindowSafe();
  try {
    return typeof ((_c = (_b = (_a = w.ipc) == null ? void 0 : _a.access) == null ? void 0 : _b.call(_a, "NavyAlbum")) == null ? void 0 : _c.showShip) == "function";
  } catch {
    return !1;
  }
}
function openInNavyAlbum(apiId) {
  var _a, _b;
  let w = getWindowSafe();
  try {
    let svc = (_b = (_a = w.ipc) == null ? void 0 : _a.access) == null ? void 0 : _b.call(_a, "NavyAlbum");
    if (typeof (svc == null ? void 0 : svc.showShip) == "function")
      return svc.showShip(Number(apiId)), !0;
  } catch {
  }
  return !1;
}
function openExternalUrl(url) {
  var _a;
  try {
    let electron = require("electron");
    if ((_a = electron == null ? void 0 : electron.shell) != null && _a.openExternal) {
      electron.shell.openExternal(url);
      return;
    }
  } catch {
  }
  typeof window < "u" && window.open && window.open(url, "_blank", "noreferrer");
}
function getResourceSharingSummary() {
  var _a, _b;
  let w = getWindowSafe(), state = (_a = w.getStore) == null ? void 0 : _a.call(w), hasLiveStore = !!((_b = state == null ? void 0 : state.const) != null && _b.$ships && Object.keys(state.const.$ships).length > 100), navyMasterExists = import_node_fs.default.existsSync(import_node_path.default.join(getAppDataDir(), "navy-album", "master.json")), poiCacheDir = getPoiCacheDir(), kancolleCacheExists = import_node_fs.default.existsSync(import_node_path.default.join(poiCacheDir, "KanColle")), sharedSubs = findSharedSubtitlePaths(), navyIpc = isNavyAlbumAvailable(), ownDiskBytes = 0, ownDir = getPluginCacheDir();
  try {
    for (let f of import_node_fs.default.readdirSync(ownDir)) {
      let st = import_node_fs.default.statSync(import_node_path.default.join(ownDir, f));
      st.isFile() && (ownDiskBytes += st.size);
    }
  } catch {
  }
  return {
    poiCacheDir: import_node_path.default.join(poiCacheDir, "KanColle"),
    kancolleCacheExists,
    masterSource: hasLiveStore ? "poi \u5B9E\u65F6\u6E38\u620F\u4E3B\u6570\u636E (\u5185\u5B58\u96F6\u5360\u7528)" : navyMasterExists ? "\u5171\u7528\u6D77\u8272\u76F8\u7C3F master.json" : "Tibowl \u5B9E\u65F6 start2 (\u4EC5\u5185\u5B58)",
    subtitleSource: sharedSubs ? sharedSubs.label : "\u672A\u68C0\u6D4B\u5230 poi-plugin-subtitle\uFF08\u6309\u9700\u5728\u7EBF\u52A0\u8F7D\uFF09",
    subtitleShared: !!sharedSubs,
    navyAlbumIpc: navyIpc,
    ownCacheDir: ownDir,
    ownDiskKB: Number((ownDiskBytes / 1024).toFixed(1))
  };
}

// src/canvasVerifier.js
var GRID = 64, FP_CACHE_FILE = "base-cg-fingerprints-v2.json", fpCacheMem = null;
function getFpCache() {
  return fpCacheMem || (fpCacheMem = readPluginCache(FP_CACHE_FILE) || {}), fpCacheMem;
}
function flushFpCache() {
  fpCacheMem && writePluginCache(FP_CACHE_FILE, fpCacheMem);
}
async function computePngFingerprint(buf) {
  let blob = new Blob([buf], { type: "image/png" }), source, width, height;
  if (typeof createImageBitmap == "function")
    source = await createImageBitmap(blob), width = source.width, height = source.height;
  else {
    let url = URL.createObjectURL(blob);
    try {
      source = await new Promise((resolve, reject) => {
        let img = new Image();
        img.onload = () => resolve(img), img.onerror = (e) => reject(new Error(`Image decode failed: ${e}`)), img.src = url;
      }), width = source.naturalWidth || source.width, height = source.naturalHeight || source.height;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  let srcCanvas = document.createElement("canvas");
  srcCanvas.width = width, srcCanvas.height = height;
  let srcCtx = srcCanvas.getContext("2d", { willReadFrequently: !0 });
  srcCtx.clearRect(0, 0, width, height), srcCtx.drawImage(source, 0, 0), typeof source.close == "function" && source.close();
  let srcData = srcCtx.getImageData(0, 0, width, height).data, minX = width, minY = height, maxX = -1, maxY = -1;
  for (let y = 0; y < height; y++) {
    let rowOff = y * width * 4;
    for (let x = 0; x < width; x++)
      srcData[rowOff + x * 4 + 3] > 16 && (x < minX && (minX = x), y < minY && (minY = y), x > maxX && (maxX = x), y > maxY && (maxY = y));
  }
  (maxX < minX || maxY < minY) && (minX = 0, minY = 0, maxX = width - 1, maxY = height - 1);
  let bw = Math.max(1, maxX - minX + 1), bh = Math.max(1, maxY - minY + 1), canvas = document.createElement("canvas");
  canvas.width = GRID, canvas.height = GRID;
  let ctx = canvas.getContext("2d", { willReadFrequently: !0 });
  ctx.clearRect(0, 0, GRID, GRID), ctx.drawImage(srcCanvas, minX, minY, bw, bh, 0, 0, GRID, GRID);
  let rgba = ctx.getImageData(0, 0, GRID, GRID).data, out = new Uint8Array(GRID * GRID * 4);
  for (let i = 0; i < GRID * GRID; i++) {
    let o = i * 4, a = rgba[o + 3];
    out[o] = Math.round(rgba[o] * a / 255), out[o + 1] = Math.round(rgba[o + 1] * a / 255), out[o + 2] = Math.round(rgba[o + 2] * a / 255), out[o + 3] = a;
  }
  return {
    v: 2,
    w: width,
    h: height,
    bw,
    bh,
    b64: Buffer.from(out).toString("base64")
  };
}
function compareFingerprints(fpA, fpB) {
  let aspectA = (fpA.bw || fpA.w) / Math.max(1, fpA.bh || fpA.h), aspectB = (fpB.bw || fpB.w) / Math.max(1, fpB.bh || fpB.h), aspectDiff = Math.abs(aspectA - aspectB) / Math.max(aspectA, aspectB), a = Buffer.from(fpA.b64, "base64"), b = Buffer.from(fpB.b64, "base64"), SOFT_THRESH = 24, STRONG_THRESH = 48, active = 0, diff = 0, strongDiff = 0, strongMask = new Uint8Array(GRID * GRID);
  for (let i = 0; i < GRID * GRID; i++) {
    let o = i * 4, aa = a[o + 3], ba = b[o + 3];
    if (aa <= 16 && ba <= 16) continue;
    active++;
    let maxDelta = Math.max(
      Math.abs(a[o] - b[o]),
      Math.abs(a[o + 1] - b[o + 1]),
      Math.abs(a[o + 2] - b[o + 2]),
      Math.abs(aa - ba)
    );
    maxDelta > SOFT_THRESH && diff++, maxDelta > STRONG_THRESH && (strongDiff++, strongMask[i] = 1);
  }
  let diffRatio = active > 0 ? diff / active : 0, strongDiffRatio = active > 0 ? strongDiff / active : 0, maxStrongPatch = 0, PATCH = 8;
  for (let py = 0; py <= GRID - PATCH; py += 4)
    for (let px = 0; px <= GRID - PATCH; px += 4) {
      let c = 0;
      for (let dy = 0; dy < PATCH; dy++) {
        let row = (py + dy) * GRID + px;
        for (let dx = 0; dx < PATCH; dx++) c += strongMask[row + dx];
      }
      c > maxStrongPatch && (maxStrongPatch = c);
    }
  return {
    isDifferent: strongDiffRatio >= 0.035 || maxStrongPatch >= 18 || aspectDiff >= 0.08 && diffRatio >= 0.12,
    diffRatio: Number(diffRatio.toFixed(4)),
    strongDiffRatio: Number(strongDiffRatio.toFixed(4)),
    maxPatchCount: maxStrongPatch,
    dimChanged: !1
  };
}
async function getBaseCgFingerprint(baseCg) {
  let cache = getFpCache(), key = `${baseCg.fname}:${baseCg.size}`;
  if (cache[key]) return cache[key];
  let buf = await fetchBuffer(baseCg.url, { timeoutMs: 2e4 }), fp = await computePngFingerprint(buf);
  return cache[key] = fp, fp;
}
async function verifyLiveCgIsSeasonal(liveUrl, liveRelPath, expectedSize, chainBaseCgs) {
  let liveBuf = null, cachedFile = findSharedGameFilePath(liveRelPath);
  if (cachedFile)
    try {
      let st = import_node_fs2.default.statSync(cachedFile);
      (!expectedSize || st.size === expectedSize) && (liveBuf = import_node_fs2.default.readFileSync(cachedFile));
    } catch {
      liveBuf = null;
    }
  liveBuf || (liveBuf = await fetchBuffer(liveUrl, { timeoutMs: 2e4 }));
  let liveFp = await computePngFingerprint(liveBuf), best = null;
  for (let baseCg of chainBaseCgs)
    try {
      let baseFp = await getBaseCgFingerprint(baseCg), cmp = compareFingerprints(liveFp, baseFp);
      if (!cmp.isDifferent)
        return { isSeasonal: !1, matchedBase: baseCg.fname, cmp };
      (!best || cmp.diffRatio < best.cmp.diffRatio) && (best = { baseCg, cmp });
    } catch {
    }
  return {
    isSeasonal: !0,
    diffRatio: best ? best.cmp.diffRatio : 1,
    maxPatchCount: best ? best.cmp.maxPatchCount : 64,
    dimChanged: best ? best.cmp.dimChanged : !1
  };
}

// src/jpWiki.js
var JPWIKI_CACHE_FILE = "jpwiki-seasonal-voices.json", JPWIKI_TTL = 720 * 60 * 1e3, jpWikiMem = null, lastReqAt = 0, queue = Promise.resolve();
function getCache() {
  return jpWikiMem || (jpWikiMem = readPluginCache(JPWIKI_CACHE_FILE) || {}), jpWikiMem;
}
function flushJpWikiCache() {
  jpWikiMem && writePluginCache(JPWIKI_CACHE_FILE, jpWikiMem);
}
function decodeHtml(str) {
  return str.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}
function normalizeJpWikiShipName(jpName) {
  return jpName ? jpName.replace(
    /(改二?[甲乙丙丁戊特航補襲偵哨護]?(\(.*\))?|改三.*|改|Deux|due|due\s*改|Mod\.\d+|Mk\.II|amélioration|Flight\s*II|zwei|drei|Andere)$/i,
    ""
  ).trim() : "";
}
function expectedJpSeasonKeywords(isoDate) {
  if (!isoDate || isoDate.length < 10) return [];
  let month = Number(isoDate.slice(5, 7)), day = Number(isoDate.slice(8, 10));
  return month === 12 && day >= 25 ? ["\u5E74\u672B", "\u5927\u6383\u9664", "\u5E74\u306E\u702C"] : month === 12 ? ["\u30AF\u30EA\u30B9\u30DE\u30B9", "Xmas", "\u51AC", "\u5E74\u672B"] : month === 1 && day <= 24 ? ["\u65B0\u5E74", "\u65B0\u6625", "\u6674\u7740", "\u6B63\u6708"] : month === 1 && day >= 25 || month === 2 && day <= 10 ? ["\u7BC0\u5206"] : month === 2 ? ["\u30D0\u30EC\u30F3\u30BF\u30A4\u30F3", "\u51AC"] : month === 3 && day <= 19 ? ["\u30DB\u30EF\u30A4\u30C8\u30C7\u30FC", "\u6843\u306E\u7BC0\u53E5", "\u3072\u306A\u796D\u308A", "\u96DB\u796D\u308A"] : month === 3 || month === 4 && day <= 20 ? ["\u6625", "\u82B1\u898B", "\u304A\u82B1\u898B", "\u685C"] : month === 4 && day >= 21 || month === 5 && day <= 15 ? ["\u5468\u5E74"] : month === 5 || month === 6 || month === 7 && day <= 10 ? ["\u6885\u96E8", "\u521D\u590F"] : month === 7 || month === 8 || month === 9 && day <= 10 ? ["\u590F", "\u76DB\u590F", "\u6C34\u7740", "\u6D74\u8863", "\u6669\u590F"] : month === 9 || month === 10 && day <= 20 ? ["\u79CB", "\u521D\u79CB", "\u79CB\u5200\u9B5A", "\u6D74\u8863"] : month === 10 && day >= 21 || month === 11 && day <= 15 ? ["\u30CF\u30ED\u30A6\u30A3\u30F3", "\u79CB\u5200\u9B5A", "\u6669\u79CB", "\u79CB"] : ["\u6669\u79CB", "\u51AC", "\u79CB"];
}
function parseJpWikiHtml(html) {
  let entries = [], rows = html.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) || [], currentSeason = "", SEASON_HEAD_RE = /^(新春|新年|節分|バレンタイン|ホワイトデー|桃の節句|ひな祭り|春|お花見|花見|\d+周年|[一二三四五六七八九十]+周年|梅雨|初夏|夏|盛夏|水着|晩夏|浴衣|秋|初秋|秋刀魚|ハロウィン|晩秋|冬|クリスマス|年末|大掃除|年の瀬|決戦前夜|その他)/;
  for (let row of rows) {
    let cells = [...row.matchAll(/<(th|td)[^>]*>([\s\S]*?)<\/\1>/gi)].map(
      (m) => decodeHtml(
        m[2].replace(/<br\s*\/?>/gi, `
`).replace(/<[^>]+>/g, "").replace(/\r/g, "").trim()
      )
    );
    if (cells.length < 2 || cells[0] === "\u5B63\u7BC0" || cells[0] === "\u30A4\u30D9\u30F3\u30C8" || cells[0] === "\u7121\u5370") continue;
    let seasonCell = "", quoteCell = "", noteCell = "", firstShort = cells[0].length > 0 && cells[0].length <= 24 && !/[。！？!?]/.test(cells[0]), secondShort = cells[1].length > 0 && cells[1].length <= 24 && !/[。！？!?]/.test(cells[1]);
    if (firstShort && secondShort && cells.length >= 3 && cells[2].length > 6)
      seasonCell = cells[1] || cells[0], quoteCell = cells[2], noteCell = cells[cells.length - 1] || "";
    else if (firstShort && cells[1].length > 6)
      seasonCell = cells[0], quoteCell = cells[1], noteCell = cells[cells.length - 1] || "";
    else if (cells[0].length > 12 && /[。！？!?、…]/.test(cells[0]))
      seasonCell = currentSeason, quoteCell = cells[0], noteCell = cells[cells.length - 1] || "";
    else {
      firstShort && SEASON_HEAD_RE.test(cells[0]) && (currentSeason = cells[0]);
      continue;
    }
    seasonCell && (currentSeason = seasonCell);
    let cleanQuote = quoteCell.replace(/\n+/g, " ").replace(/\s+/g, " ").trim();
    !cleanQuote || /^[◯〇○×\-ー—\s]+$/.test(cleanQuote) || entries.push({
      season: (seasonCell || currentSeason || "\u671F\u9593\u9650\u5B9A").replace(/\s+/g, " ").trim(),
      ja: cleanQuote,
      note: noteCell && !/^[◯〇○×\-ー—\s]+$/.test(noteCell) ? noteCell : ""
    });
  }
  return entries;
}
function fetchJpWikiSeasonalVoices(jpName, { force = !1 } = {}) {
  let baseName = normalizeJpWikiShipName(jpName);
  if (!baseName) return Promise.resolve({ baseName: "", entries: [], sourceUrl: "" });
  let cache = getCache(), cached = cache[baseName];
  if (!force && cached && Date.now() - cached.fetchedAt < JPWIKI_TTL)
    return Promise.resolve(cached);
  let pageUrl = `https://wikiwiki.jp/kancolle/${encodeURIComponent(`${baseName}/\u5B63\u7BC0\u30DC\u30A4\u30B9`)}`, task = queue.then(async () => {
    let waitMs = Math.max(0, 1200 - (Date.now() - lastReqAt));
    waitMs > 0 && await new Promise((r) => setTimeout(r, waitMs)), lastReqAt = Date.now();
    try {
      let res = await fetchText(pageUrl, { timeoutMs: 12e3, retries: 1 });
      if (res.status === 429 && (await new Promise((r) => setTimeout(r, 3500)), lastReqAt = Date.now(), res = await fetchText(pageUrl, { timeoutMs: 12e3, retries: 0 })), res.status === 429)
        return { baseName, entries: [], sourceUrl: pageUrl, rateLimited: !0 };
      let entries = res.ok ? parseJpWikiHtml(res.text) : [], rec = { fetchedAt: Date.now(), baseName, entries, sourceUrl: pageUrl };
      return cache[baseName] = rec, rec;
    } catch {
      return { baseName, entries: [], sourceUrl: pageUrl };
    }
  });
  return queue = task.catch(() => {
  }), task;
}
function pickJpWikiQuoteForDate(entries, isoDate, slotIndex = 0) {
  if (!entries || entries.length === 0) return null;
  let keywords = expectedJpSeasonKeywords(isoDate);
  if (keywords.length === 0) return null;
  let matched = entries.filter((e) => keywords.some((kw) => e.season.includes(kw)));
  return matched.length === 0 ? null : matched[Math.min(slotIndex, matched.length - 1)] || matched[matched.length - 1];
}

// src/scanner.js
var SCAN_CACHE_FILE = "last-scan-result.json", YKSK_CACHE_FILE = "yksk-base-index.json", EN_MOD_CACHE_FILE = "en-ship-index-v2.json", ZH_VOICE_CACHE_FILE = "zh-base-voice-sizes.json", KCWIKI_ID_CACHE_FILE = "wiki-id-map.json", SEASONAL_ARCHIVE_FILE = "kcwiki-seasonal-quotes.json", SEASONAL_INDEX_FILE = "kcwiki-seasonal-index.json", WIKI_TTL = 1440 * 60 * 1e3, VOICE_ID3_TOLERANCE = 1024, VOICE_MIN_DATE_MS = Date.parse("2023-06-01T00:00:00Z");
function toIsoDate(lm) {
  if (!lm) return "";
  let d = new Date(lm);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
}
function getCachedScanResult() {
  return readPluginCache(SCAN_CACHE_FILE);
}
async function loadCompactWikiIdMap(force = !1) {
  if (!force) {
    let cached = readPluginCache(KCWIKI_ID_CACHE_FILE, WIKI_TTL);
    if (cached) return cached;
  }
  try {
    let all = await fetchJson("https://kcwikizh.github.io/kcdata/ship/all.json", { timeoutMs: 25e3 }), slim = {};
    for (let s of all || [])
      s.id <= 1500 && (slim[s.id] = [s.wiki_id || "", s.chinese_name || ""]);
    return writePluginCache(KCWIKI_ID_CACHE_FILE, slim), slim;
  } catch {
    return readPluginCache(KCWIKI_ID_CACHE_FILE) || {};
  }
}
async function loadYkskFullIndex(force = !1) {
  var _a, _b;
  if (!force) {
    let cached = readPluginCache(YKSK_CACHE_FILE, WIKI_TTL);
    if (cached) return cached;
  }
  let map = {}, cont = "";
  for (; ; ) {
    let url = "https://yksk.kancollewiki.net/w/api.php?action=query&list=allimages&aiprefix=Ship_Full_&ailimit=500&aiprop=size|url&format=json";
    cont && (url += "&aicontinue=" + encodeURIComponent(cont));
    let data = await fetchJson(url, { timeoutMs: 2e4 });
    for (let img of ((_a = data.query) == null ? void 0 : _a.allimages) || [])
      map[img.name] = { size: img.size, url: img.url };
    if ((_b = data.continue) != null && _b.aicontinue) cont = data.continue.aicontinue;
    else break;
  }
  return writePluginCache(YKSK_CACHE_FILE, map), map;
}
async function loadEnShipIndex(force = !1) {
  var _a, _b;
  if (!force) {
    let cached = readPluginCache(EN_MOD_CACHE_FILE, WIKI_TTL);
    if (cached) return cached;
  }
  let titles = [], apcont = "";
  for (; ; ) {
    let url = "https://en.kancollewiki.net/w/api.php?action=query&list=allpages&apnamespace=828&apprefix=Data/Ship/&aplimit=500&format=json";
    apcont && (url += "&apcontinue=" + encodeURIComponent(apcont));
    let data = await fetchJson(url, { timeoutMs: 2e4 });
    for (let p of ((_a = data.query) == null ? void 0 : _a.allpages) || [])
      !p.title.includes("/doc") && !p.title.includes("(fog)") && !p.title.includes("Mist:") && !p.title.includes("Abyssal") && titles.push(p.title);
    if ((_b = data.continue) != null && _b.apcontinue) apcont = data.continue.apcontinue;
    else break;
  }
  let map = {}, batches = [];
  for (let i = 0; i < titles.length; i += 50) batches.push(titles.slice(i, i + 50));
  return await mapLimit(batches, 5, async (batch) => {
    var _a2, _b2, _c, _d, _e, _f, _g, _h, _i;
    let url = "https://en.kancollewiki.net/w/api.php?action=query&prop=revisions&rvprop=content&rvslots=main&format=json&titles=" + encodeURIComponent(batch.join("|")), data = await fetchJson(url, { timeoutMs: 25e3 });
    for (let page of Object.values(((_a2 = data.query) == null ? void 0 : _a2.pages) || {})) {
      let text = (_e = (_d = (_c = (_b2 = page.revisions) == null ? void 0 : _b2[0]) == null ? void 0 : _c.slots) == null ? void 0 : _d.main) == null ? void 0 : _e["*"];
      if (!text) continue;
      let modShipName = page.title.replace(/^Module:Data\/Ship\//, "");
      if (modShipName.includes(":")) continue;
      let re = /\["([^"]*)"\]\s*=\s*\{([\s\S]*?)(?=\n\s*\["[^"]*"\]\s*=\s*\{|\n\s*seasonals\s*=|\n\})/g, m;
      for (; (m = re.exec(text)) !== null; ) {
        let key = m[1];
        if (key.includes("*") || /\b(Vita|Arcade|Mist|Fog)\b/i.test(key)) continue;
        let body = m[2];
        if (/_non_player\s*=\s*true/i.test(body)) continue;
        let apiIdM = body.match(/_api_id\s*=\s*(\d+)/);
        if (!apiIdM) continue;
        let apiId = Number(apiIdM[1]), name = ((_f = body.match(/_name\s*=\s*"([^"]+)"/)) == null ? void 0 : _f[1]) || modShipName, suffix = ((_g = body.match(/_suffix\s*=\s*"([^"]+)"/)) == null ? void 0 : _g[1]) || key || "", cgRef = ((_h = body.match(/_cg_reference\s*=\s*"([^"]+)"/)) == null ? void 0 : _h[1]) || null, cgDmgRef = ((_i = body.match(/_cg_damaged_reference\s*=\s*"([^"]+)"/)) == null ? void 0 : _i[1]) || null;
        map[apiId] = {
          name,
          fullName: suffix ? `${name} ${suffix}` : name,
          modShipName,
          cgRef,
          cgDmgRef
        };
      }
    }
  }), writePluginCache(EN_MOD_CACHE_FILE, map), map;
}
async function loadZhBaseVoiceSizes(wikiIds, onProgress) {
  let cached = readPluginCache(ZH_VOICE_CACHE_FILE) || { fetched: {}, sizes: {} }, missing = [...new Set(wikiIds.filter((w) => w && !cached.fetched[w]))];
  if (missing.length > 0) {
    let titles = [];
    for (let wid of missing)
      for (let slot of SEASONAL_VOICE_SLOTS) titles.push(`File:${wid}-${slot.key}.mp3`);
    let batches = [];
    for (let i = 0; i < titles.length; i += 50) batches.push(titles.slice(i, i + 50));
    let done = 0;
    await mapLimit(batches, 8, async (batch) => {
      var _a, _b, _c;
      let url = "https://zh.kcwiki.cn/api.php?action=query&prop=imageinfo&iiprop=size&format=json&titles=" + encodeURIComponent(batch.join("|"));
      try {
        let data = await fetchJson(url, { timeoutMs: 2e4 });
        for (let p of Object.values(((_a = data.query) == null ? void 0 : _a.pages) || {}))
          (_c = (_b = p.imageinfo) == null ? void 0 : _b[0]) != null && _c.size && (cached.sizes[p.title.replace(/^File:/, "").replace(/\.mp3$/i, "")] = p.imageinfo[0].size);
      } catch {
      }
      done++, (done % 5 === 0 || done === batches.length) && (onProgress == null || onProgress({
        stage: "metadata-voices",
        message: `\u6784\u5EFA\u5E38\u9A7B\u8BED\u97F3\u4F53\u79EF\u57FA\u51C6 (${done}/${batches.length} \u6279\uFF0C\u4EC5\u9996\u6B21\u9700\u8017\u65F6)...`,
        current: done,
        total: batches.length
      }));
    });
    for (let wid of missing) cached.fetched[wid] = Date.now();
    writePluginCache(ZH_VOICE_CACHE_FILE, cached);
  }
  return cached.sizes;
}
function buildCharacterGroups(playerShips, wikiIdMap, enMap, graphMap, ykskFull) {
  var _a, _b;
  let byId = new Map(playerShips.map((s) => [s.api_id, s])), adj = /* @__PURE__ */ new Map(), inDeg = /* @__PURE__ */ new Map(), prevMap = /* @__PURE__ */ new Map();
  for (let s of playerShips)
    adj.set(s.api_id, /* @__PURE__ */ new Set()), inDeg.set(s.api_id, 0);
  for (let s of playerShips) {
    let afterId = Number(s.api_aftershipid);
    afterId > 0 && byId.has(afterId) && (adj.get(s.api_id).add(afterId), adj.get(afterId).add(s.api_id), inDeg.set(afterId, (inDeg.get(afterId) || 0) + 1), prevMap.has(afterId) || prevMap.set(afterId, s.api_id));
  }
  function resolveBaseCg(shipId, damaged = !1) {
    let dmgSuffix = damaged ? "_Damaged" : "", candidateNamesFor = (en) => {
      let names = [], ref = damaged && en.cgDmgRef || en.cgRef;
      return ref && names.push(ref.startsWith("/") ? `${en.modShipName} ${ref.slice(1)}` : ref), names.push(en.fullName), /\bKai Mod\./i.test(en.fullName) && names.push(en.fullName.replace(/\bKai Mod\./i, "Mod.")), en.fullName.includes("(ASU)") && names.push(en.fullName.replace("(ASU)", "(AGS)")), names;
    }, cur = shipId, seen = /* @__PURE__ */ new Set(), fallbackBaseName = null;
    for (; cur && !seen.has(cur); ) {
      seen.add(cur);
      let en = enMap[cur];
      if (en) {
        fallbackBaseName || (fallbackBaseName = en.name);
        for (let cand of candidateNamesFor(en)) {
          let fn = `Ship_Full_${cand.replace(/ /g, "_")}${dmgSuffix}.png`;
          if (ykskFull[fn]) return { fname: fn, ...ykskFull[fn] };
        }
      }
      cur = prevMap.get(cur);
    }
    if (fallbackBaseName) {
      let bfn = `Ship_Full_${fallbackBaseName.replace(/ /g, "_")}${dmgSuffix}.png`;
      if (ykskFull[bfn]) return { fname: bfn, ...ykskFull[bfn] };
    }
    return null;
  }
  let visited = /* @__PURE__ */ new Set(), groups = [];
  for (let s of playerShips) {
    if (visited.has(s.api_id)) continue;
    let comp = [], q = [s.api_id];
    for (visited.add(s.api_id); q.length; ) {
      let cur2 = q.shift();
      comp.push(cur2);
      for (let nxt of adj.get(cur2) || [])
        visited.has(nxt) || (visited.add(nxt), q.push(nxt));
    }
    let roots = comp.filter((id) => (inDeg.get(id) || 0) === 0), cands = roots.length ? roots : comp;
    cands.sort((a, b) => (byId.get(a).api_sortno || 99999) - (byId.get(b).api_sortno || 99999) || a - b);
    let rootId = cands[0], ordered = [], seenO = /* @__PURE__ */ new Set(), cur = rootId;
    for (; cur && byId.has(cur) && !seenO.has(cur); ) {
      ordered.push(cur), seenO.add(cur);
      let nxt = Number(byId.get(cur).api_aftershipid);
      cur = nxt > 0 && byId.has(nxt) ? nxt : 0;
    }
    ordered.push(
      ...comp.filter((id) => !seenO.has(id)).sort((a, b) => (byId.get(a).api_sortno || 99999) - (byId.get(b).api_sortno || 99999))
    );
    let rootShip = byId.get(rootId), rootJp = (rootShip == null ? void 0 : rootShip.api_name) || "", rootZh = getPoiTranslatedShipName(rootJp, rootId) || ((_a = wikiIdMap[rootId]) == null ? void 0 : _a[1]) || rootJp, deriveZh = (ship) => {
      var _a2;
      let poiZh = getPoiTranslatedShipName(ship.api_name, ship.api_id);
      return poiZh || ((_a2 = wikiIdMap[ship.api_id]) != null && _a2[1] ? wikiIdMap[ship.api_id][1] : rootJp && ship.api_name.startsWith(rootJp) ? rootZh + ship.api_name.slice(rootJp.length).replace(/補/g, "\u8865").replace(/襲/g, "\u88AD").replace(/偵/g, "\u4FA6").replace(/護/g, "\u62A4") : ship.api_name);
    }, chainBaseCgMap = /* @__PURE__ */ new Map(), forms = ordered.map((id) => {
      var _a2;
      let ship = byId.get(id), graph = graphMap.get(id), en = enMap[id], baseCg = resolveBaseCg(id, !1), baseCgDmg = resolveBaseCg(id, !0);
      baseCg && chainBaseCgMap.set(baseCg.fname, baseCg);
      let stypeInfo = SHIP_TYPE_NAMES[ship.api_stype] || { name: "\u8230\u8239", short: "SHIP", group: "aux" }, wikiId = ((_a2 = wikiIdMap[id]) == null ? void 0 : _a2[0]) || (ship.api_sortno > 0 && ship.api_sortno < 1e3 ? String(ship.api_sortno).padStart(3, "0") : "");
      return {
        apiId: id,
        sortNo: ship.api_sortno,
        jpName: ship.api_name,
        yomi: ship.api_yomi || "",
        zhName: deriveZh(ship),
        enName: (en == null ? void 0 : en.fullName) || ship.api_name,
        wikiId,
        stype: ship.api_stype,
        stypeName: stypeInfo.name,
        stypeShort: stypeInfo.short,
        stypeGroup: stypeInfo.group,
        voiceFlag: ship.api_voicef || 0,
        graphFilename: (graph == null ? void 0 : graph.api_filename) || "",
        graphVersion: (graph == null ? void 0 : graph.api_version) || [],
        baseCg,
        baseCgDmg
      };
    }), rootForm = forms[0];
    groups.push({
      rootId,
      sortNo: rootForm.sortNo,
      jpName: rootForm.jpName,
      yomi: rootForm.yomi,
      zhName: rootForm.zhName,
      enName: ((_b = enMap[rootId]) == null ? void 0 : _b.name) || rootForm.enName,
      wikiId: rootForm.wikiId,
      stype: rootForm.stype,
      stypeName: rootForm.stypeName,
      stypeShort: rootForm.stypeShort,
      stypeGroup: rootForm.stypeGroup,
      chainWikiIds: [...new Set(forms.map((f) => f.wikiId).filter(Boolean))],
      chainBaseCgs: [...chainBaseCgMap.values()],
      forms
    });
  }
  return groups.sort((a, b) => a.sortNo - b.sortNo), groups;
}
var seasonalIndexSet = null;
async function getSeasonalIndexSet() {
  if (seasonalIndexSet) return seasonalIndexSet;
  let cached = readPluginCache(SEASONAL_INDEX_FILE, WIKI_TTL);
  if (cached != null && cached.wids)
    return seasonalIndexSet = new Set(cached.wids), seasonalIndexSet;
  try {
    let res = await fetchText("https://bot.kcwiki.moe/seasonal/index.html", { timeoutMs: 12e3 });
    if (res.ok) {
      let wids = [], re = /href="([0-9a-zA-Z]+)\.json"/g, m;
      for (; (m = re.exec(res.text)) !== null; ) wids.push(m[1]);
      if (wids.length)
        return seasonalIndexSet = new Set(wids), writePluginCache(SEASONAL_INDEX_FILE, { wids }), seasonalIndexSet;
    }
  } catch {
  }
  return null;
}
function parseSeasonFromStem(stem, wikiId) {
  let suffix = stem.replace(new RegExp(`^${wikiId}-`, "i"), "").replace(/^(Sec1|Sec2|Sec3|Idle|Resupply|SecWed|Intro|Return|Sortie|Battle|MVP|Equip[123]|Dock[A-Za-z]+)/i, "");
  if (!suffix) return "";
  let rules = [
    [/Nenmatsu(\d{4})?/i, (_, y) => `${y ? `${y}\u5E74` : ""}\u5E74\u672B`],
    [/Shinnen(\d{4})?/i, (_, y) => `${y ? `${y}\u5E74` : ""}\u65B0\u5E74`],
    [/Christmas(\d{4})?/i, (_, y) => `${y ? `${y}\u5E74` : ""}\u5723\u8BDE\u8282`],
    [/Halloween(\d{4})?/i, (_, y) => `${y ? `${y}\u5E74` : ""}\u4E07\u5723\u8282`],
    [/Sanma(\d{4})?/i, (_, y) => `${y ? `${y}\u5E74` : ""}\u79CB\u5200\u9C7C\u796D\u5178`],
    [/Setubunn?(\d{4})?/i, (_, y) => `${y ? `${y}\u5E74` : ""}\u8282\u5206`],
    [/Valentine(\d{4})?/i, (_, y) => `${y ? `${y}\u5E74` : ""}\u60C5\u4EBA\u8282`],
    [/WhiteDay(\d{4})?/i, (_, y) => `${y ? `${y}\u5E74` : ""}\u767D\u8272\u60C5\u4EBA\u8282`],
    [/Hinamaturi(\d{4})?/i, (_, y) => `${y ? `${y}\u5E74` : ""}\u5973\u513F\u8282`],
    [/Tsuyu(\d{4})?/i, (_, y) => `${y ? `${y}\u5E74` : ""}\u6885\u96E8`],
    [/Shoka(\d{4})?/i, (_, y) => `${y ? `${y}\u5E74` : ""}\u521D\u590F`],
    [/Manatsu(\d{4})?|Summer(\d{4})?/i, (_, y1, y2) => `${y1 || y2 ? `${y1 || y2}\u5E74` : ""}\u76DB\u590F`],
    [/Shoshuu(\d{4})?/i, (_, y) => `${y ? `${y}\u5E74` : ""}\u521D\u79CB`],
    [/Autumn(\d{4})?/i, (_, y) => `${y ? `${y}\u5E74` : ""}\u79CB\u5B63`],
    [/Spring(\d{4})?|Haru(\d{4})?/i, (_, y1, y2) => `${y1 || y2 ? `${y1 || y2}\u5E74` : ""}\u6625\u5B63`],
    [/Winter(\d{4})?/i, (_, y) => `${y ? `${y}\u5E74` : ""}\u51AC\u5B63`],
    [/Anniv/i, () => `\u5468\u5E74\u7EAA\u5FF5 (${suffix})`]
  ];
  for (let [re, fn] of rules) {
    let m = suffix.match(re);
    if (m) return fn(...m);
  }
  return suffix;
}
async function runFullScan({ serverHostOverride = "", forceWiki = !1, onProgress } = {}) {
  var _a;
  let startedAt = Date.now();
  clearSharedFileLookupCache();
  let serverHost = getSharedServerHost(serverHostOverride), emit = (p) => {
    try {
      onProgress == null || onProgress(p);
    } catch {
    }
  };
  emit({ stage: "metadata", message: "\u6B63\u5728\u8BFB\u53D6 poi \u5171\u4EAB\u4E3B\u6570\u636E\u4E0E\u5E38\u9A7B\u57FA\u51C6\u5E93...", current: 0, total: 4 });
  let [master, wikiIdMap, ykskFull, enMap] = await Promise.all([
    getSharedMasterData(),
    loadCompactWikiIdMap(forceWiki),
    loadYkskFullIndex(forceWiki),
    loadEnShipIndex(forceWiki)
  ]), playerShips = (master.api_mst_ship || []).filter((s) => s.api_id <= 1500 && s.api_sortno > 0), graphMap = new Map((master.api_mst_shipgraph || []).map((g) => [g.api_id, g])), groups = buildCharacterGroups(playerShips, wikiIdMap, enMap, graphMap, ykskFull), formMap = new Map(groups.flatMap((g) => g.forms.map((f) => [f.apiId, { form: f, group: g }]))), allWikiIds = groups.flatMap((g) => g.chainWikiIds), zhVoiceSizes = await loadZhBaseVoiceSizes(allWikiIds, emit), allForms = groups.flatMap((g) => g.forms.map((f) => ({ form: f, group: g })));
  emit({
    stage: "cg-head",
    message: `\u6B63\u5728\u68C0\u6D4B\u5168\u8230\u961F\u5B9E\u65F6\u7ACB\u7ED8\u72B6\u6001 (0/${allForms.length})...`,
    current: 0,
    total: allForms.length
  });
  let cgDone = 0, cgCandidates = [];
  await mapLimit(allForms, 40, async ({ form, group }) => {
    if (!form.graphFilename) {
      cgDone++;
      return;
    }
    let baseSizes = new Set(group.chainBaseCgs.map((b) => b.size)), { relPath, versionQuery } = getShipImagePathParts(
      form.apiId,
      form.graphFilename,
      form.graphVersion,
      "full",
      !1
    ), liveUrl = `${serverHost}${relPath}${versionQuery}`;
    try {
      let res = await requestWithRetry(liveUrl, { method: "HEAD", timeoutMs: 12e3 }, 1);
      if (res.ok) {
        let liveSize = Number(res.headers["content-length"] || 0), lm = res.headers["last-modified"] || "";
        liveSize > 0 && !baseSizes.has(liveSize) && cgCandidates.push({
          form,
          group,
          liveUrl,
          relPath,
          liveSize,
          lastModified: lm,
          lastModifiedDate: toIsoDate(lm)
        });
      }
    } catch {
    }
    cgDone++, (cgDone % 30 === 0 || cgDone === allForms.length) && emit({
      stage: "cg-head",
      message: `\u6B63\u5728\u68C0\u6D4B\u5168\u8230\u961F\u5B9E\u65F6\u7ACB\u7ED8\u72B6\u6001 (${cgDone}/${allForms.length})...`,
      current: cgDone,
      total: allForms.length
    });
  }), emit({
    stage: "cg-pixel",
    message: `\u53D1\u73B0 ${cgCandidates.length} \u4E2A\u7ACB\u7ED8\u4F53\u79EF\u5DEE\u5F02\uFF0C\u6B63\u5728\u6267\u884C Canvas \u50CF\u7D20\u7EA7\u7CBE\u51C6\u53BB\u91CD...`,
    current: 0,
    total: cgCandidates.length
  });
  let pixelDone = 0, rejected = 0, confirmedCgByForm = /* @__PURE__ */ new Map();
  await mapLimit(cgCandidates, 10, async (cand) => {
    var _a2, _b, _c;
    try {
      if (!cand.group.chainBaseCgs.length) {
        let { relPath: cRel, versionQuery: cVq } = getShipImagePathParts(
          cand.form.apiId,
          cand.form.graphFilename,
          cand.form.graphVersion,
          "card",
          !1
        ), cr = await requestWithRetry(`${serverHost}${cRel}${cVq}`, { method: "HEAD", timeoutMs: 1e4 }, 1), fullMs = cand.lastModified ? Date.parse(cand.lastModified) : 0, cardMs = cr.ok && cr.headers["last-modified"] ? Date.parse(cr.headers["last-modified"]) : 0;
        if (!(fullMs > 0 && cardMs > 0 && fullMs - cardMs > 48 * 3600 * 1e3)) {
          rejected++, pixelDone++;
          return;
        }
      }
      let verify = await verifyLiveCgIsSeasonal(
        cand.liveUrl,
        cand.relPath,
        cand.liveSize,
        cand.group.chainBaseCgs
      );
      if (verify.isSeasonal) {
        let { relPath: dRel, versionQuery: dVq } = getShipImagePathParts(
          cand.form.apiId,
          cand.form.graphFilename,
          cand.form.graphVersion,
          "full",
          !0
        ), dmgExists = !0;
        try {
          dmgExists = (await requestWithRetry(`${serverHost}${dRel}${dVq}`, { method: "HEAD", timeoutMs: 1e4 }, 1)).ok;
        } catch {
          dmgExists = !1;
        }
        confirmedCgByForm.set(cand.form.apiId, {
          liveSize: cand.liveSize,
          baseSize: ((_a2 = cand.form.baseCg) == null ? void 0 : _a2.size) || 0,
          baseUrl: ((_b = cand.form.baseCg) == null ? void 0 : _b.url) || "",
          baseDmgUrl: ((_c = cand.form.baseCgDmg) == null ? void 0 : _c.url) || "",
          diffRatio: verify.diffRatio,
          maxPatchCount: verify.maxPatchCount,
          dimChanged: verify.dimChanged,
          lastModifiedDate: cand.lastModifiedDate,
          dmgExists
        });
      } else
        rejected++;
    } catch {
    }
    pixelDone++, (pixelDone % 5 === 0 || pixelDone === cgCandidates.length) && emit({
      stage: "cg-pixel",
      message: `\u50CF\u7D20\u7EA7\u6821\u9A8C (${pixelDone}/${cgCandidates.length}) \xB7 \u5DF2\u786E\u8BA4 ${confirmedCgByForm.size} \u4E2A\u9650\u5B9A\u7ACB\u7ED8\uFF0C\u5254\u9664 ${rejected} \u4E2A\u8BEF\u62A5`,
      current: pixelDone,
      total: cgCandidates.length
    });
  }), flushFpCache();
  let voiceTasks = [];
  for (let g of groups) {
    let repIds = /* @__PURE__ */ new Set([g.forms[0].apiId, g.forms[g.forms.length - 1].apiId]);
    for (let form of g.forms)
      if (form.graphFilename)
        for (let slot of SEASONAL_VOICE_SLOTS) {
          if (!slot.primary && !repIds.has(form.apiId) || slot.requiresIdleFlag && (form.voiceFlag & 1) === 0) continue;
          let knownNormal = [];
          for (let wid of g.chainWikiIds) {
            let sz = zhVoiceSizes[`${wid}-${slot.key}`];
            sz && knownNormal.push(sz);
          }
          !slot.primary && knownNormal.length === 0 || voiceTasks.push({ form, group: g, slot, knownNormal });
        }
  }
  emit({
    stage: "voice-head",
    message: `\u6B63\u5728\u626B\u63CF\u5168\u8230\u961F\u5B9E\u65F6\u8BED\u97F3\u69FD\u4F4D (0/${voiceTasks.length})...`,
    current: 0,
    total: voiceTasks.length
  });
  let voiceDone = 0, activeVoicesByForm = /* @__PURE__ */ new Map(), introLmCache = /* @__PURE__ */ new Map();
  async function getIntroMs(form) {
    if (introLmCache.has(form.apiId)) return introLmCache.get(form.apiId);
    let ts = 0;
    try {
      let { relPath, versionQuery } = getVoicePathParts(form.apiId, form.graphFilename, form.graphVersion, 1), r = await requestWithRetry(`${serverHost}${relPath}${versionQuery}`, { method: "HEAD", timeoutMs: 1e4 }, 1);
      r.ok && r.headers["last-modified"] && (ts = Date.parse(r.headers["last-modified"]));
    } catch {
      ts = 0;
    }
    return introLmCache.set(form.apiId, ts), ts;
  }
  await mapLimit(voiceTasks, 65, async ({ form, slot, knownNormal }) => {
    let { relPath, versionQuery } = getVoicePathParts(form.apiId, form.graphFilename, form.graphVersion, slot.id);
    try {
      let res = await requestWithRetry(`${serverHost}${relPath}${versionQuery}`, { method: "HEAD", timeoutMs: 12e3 }, 1);
      if (res.ok) {
        let liveSize = Number(res.headers["content-length"] || 0), lm = res.headers["last-modified"] || "", lmMs = lm ? Date.parse(lm) : 0, isSeasonal = !1;
        if (liveSize > 0 && lmMs >= VOICE_MIN_DATE_MS) {
          if (knownNormal.length > 0)
            Math.min(...knownNormal.map((n) => Math.abs(liveSize - n))) > VOICE_ID3_TOLERANCE && (isSeasonal = !0);
          else if (slot.primary) {
            let introMs = await getIntroMs(form);
            introMs > 0 && lmMs - introMs > 24 * 3600 * 1e3 && (isSeasonal = !0);
          }
        }
        isSeasonal && (activeVoicesByForm.has(form.apiId) || activeVoicesByForm.set(form.apiId, []), activeVoicesByForm.get(form.apiId).push({
          voiceId: slot.id,
          slotKey: slot.key,
          slotLabel: slot.label,
          slotShort: slot.short,
          liveSize,
          lastModifiedDate: toIsoDate(lm),
          lastModifiedMs: lmMs
        }));
      }
    } catch {
    }
    voiceDone++, (voiceDone % 150 === 0 || voiceDone === voiceTasks.length) && emit({
      stage: "voice-head",
      message: `\u6B63\u5728\u626B\u63CF\u5168\u8230\u961F\u5B9E\u65F6\u8BED\u97F3\u69FD\u4F4D (${voiceDone}/${voiceTasks.length})...`,
      current: voiceDone,
      total: voiceTasks.length
    });
  });
  let latestVoiceMs = Math.max(0, ...[...activeVoicesByForm.values()].flat().map((v) => v.lastModifiedMs || 0)), checkCardForms = [];
  for (let [apiId, list] of activeVoicesByForm.entries())
    list.some((v) => latestVoiceMs - (v.lastModifiedMs || 0) > 1080 * 3600 * 1e3) && checkCardForms.push(apiId);
  if (checkCardForms.length > 0) {
    let cardLm = /* @__PURE__ */ new Map();
    await mapLimit(checkCardForms, 25, async (apiId) => {
      var _a2;
      let f = (_a2 = formMap.get(apiId)) == null ? void 0 : _a2.form;
      if (f != null && f.graphFilename)
        try {
          let { relPath, versionQuery } = getShipImagePathParts(apiId, f.graphFilename, f.graphVersion, "card", !1), r = await requestWithRetry(`${serverHost}${relPath}${versionQuery}`, { method: "HEAD", timeoutMs: 1e4 }, 1);
          r.ok && r.headers["last-modified"] && cardLm.set(apiId, Date.parse(r.headers["last-modified"]));
        } catch {
        }
    });
    for (let [apiId, list] of activeVoicesByForm.entries()) {
      let cMs = cardLm.get(apiId);
      if (!cMs) continue;
      let kept = list.filter((v) => !(latestVoiceMs - (v.lastModifiedMs || 0) > 3888e6 && Math.abs((v.lastModifiedMs || 0) - cMs) < 72 * 3600 * 1e3));
      kept.length ? activeVoicesByForm.set(apiId, kept) : activeVoicesByForm.delete(apiId);
    }
  }
  let activeGroups = groups.filter(
    (g) => g.forms.some((f) => confirmedCgByForm.has(f.apiId) || activeVoicesByForm.has(f.apiId))
  );
  emit({
    stage: "enrich-quotes",
    message: `\u6B63\u5728\u5339\u914D ${activeGroups.length} \u4F4D\u9650\u5B9A\u8230\u5A18\u7684\u5B63\u8282\u53F0\u8BCD (KCWiki + \u65E5Wiki)...`,
    current: 0,
    total: activeGroups.length
  });
  let archiveCache = readPluginCache(SEASONAL_ARCHIVE_FILE) || {}, idxSet = await getSeasonalIndexSet(), sharedSubs = await getSharedSubtitles(), subVerDate = sharedSubs.version ? sharedSubs.version.slice(0, 8) : "";
  async function getWikiArchive(wid) {
    var _a2, _b;
    let ex = archiveCache[wid];
    if (ex && Date.now() - ex.fetchedAt < WIKI_TTL) return ex;
    let hasJson = !idxSet || idxSet.has(wid), [sJson, imgData] = await Promise.all([
      hasJson ? fetchJson(`https://bot.kcwiki.moe/seasonal/${wid}.json`, { timeoutMs: 12e3 }).catch(() => ({})) : Promise.resolve({}),
      fetchJson(
        `https://zh.kcwiki.cn/api.php?action=query&list=allimages&aiprefix=${encodeURIComponent(`${wid}-`)}&ailimit=500&aiprop=size&format=json`,
        { timeoutMs: 15e3 }
      ).catch(() => ({ query: { allimages: [] } }))
    ]), sizes = {};
    for (let img of ((_a2 = imgData == null ? void 0 : imgData.query) == null ? void 0 : _a2.allimages) || [])
      (_b = img.name) != null && _b.toLowerCase().endsWith(".mp3") && (sizes[img.name.replace(/\.mp3$/i, "")] = img.size);
    let quotes = {};
    for (let [seasonTitle, entries] of Object.entries(sJson || {})) {
      let clean = seasonTitle.replace(/^季节性\//, "");
      for (let [stem, info] of Object.entries(entries || {}))
        quotes[stem] ? (quotes[stem].seasons.push(clean), !quotes[stem].ja && info.ja && (quotes[stem].ja = info.ja), !quotes[stem].zh && info.zh && (quotes[stem].zh = info.zh)) : quotes[stem] = { stem, seasons: [clean], ja: info.ja || "", zh: info.zh || "", size: sizes[stem] || null };
    }
    for (let [stem, size] of Object.entries(sizes))
      quotes[stem] || (quotes[stem] = { stem, seasons: [], ja: "", zh: "", size });
    let rec = { fetchedAt: Date.now(), wikiId: wid, quotes };
    return archiveCache[wid] = rec, rec;
  }
  let slotOrder = new Map(SEASONAL_VOICE_SLOTS.map((s, i) => [s.id, i])), enrichDone = 0, characters = [];
  await mapLimit(activeGroups, 6, async (g) => {
    var _a2, _b, _c, _d, _e, _f, _g;
    let archives = g.forms.some((f) => activeVoicesByForm.has(f.apiId)) ? (await mapLimit(g.chainWikiIds, 3, getWikiArchive)).filter(Boolean) : [], jpWikiRec = null, ensureJpWiki = async () => (jpWikiRec !== null || (jpWikiRec = await fetchJpWikiSeasonalVoices(g.jpName)), jpWikiRec), formsOut = [];
    for (let f of g.forms) {
      let seasonalCg = confirmedCgByForm.get(f.apiId) || null, rawVoices = (activeVoicesByForm.get(f.apiId) || []).sort(
        (a, b) => (slotOrder.get(a.voiceId) ?? 99) - (slotOrder.get(b.voiceId) ?? 99)
      ), enrichedVoices = [];
      for (let i = 0; i < rawVoices.length; i++) {
        let v = rawVoices[i], best = null, bestDist = 1 / 0;
        for (let pass of [1, 2]) {
          for (let arch of archives)
            for (let entry of Object.values(arch.quotes || {})) {
              if (!entry.size) continue;
              let noWid = entry.stem.replace(new RegExp(`^${arch.wikiId}-`, "i"), "");
              if (noWid.toLowerCase() === v.slotKey.toLowerCase() || /^\d{4}$/.test(noWid) || pass === 1 && !noWid.toLowerCase().startsWith(v.slotKey.toLowerCase())) continue;
              let dist = Math.abs(entry.size - v.liveSize);
              dist <= 256 && dist < bestDist && (best = { entry, wikiId: arch.wikiId }, bestDist = dist);
            }
          if (best) break;
        }
        if (best) {
          let { entry, wikiId } = best, stemTag = parseSeasonFromStem(entry.stem, wikiId), label = stemTag || "\u671F\u95F4\u9650\u5B9A";
          if ((_a2 = entry.seasons) != null && _a2.length) {
            let kw = stemTag.replace(/^\d{4}年/, "");
            label = kw && entry.seasons.find((s) => s.includes(kw)) || (stemTag.includes("\u5E74\u672B") ? stemTag : entry.seasons[0]);
          }
          let ja = entry.ja || "", zh = entry.zh || "", subtitleSource = "kcwiki-seasonal";
          if (!ja && !zh) {
            let jpw = await ensureJpWiki(), picked = pickJpWikiQuoteForDate(jpw == null ? void 0 : jpw.entries, v.lastModifiedDate, i);
            picked != null && picked.ja && (ja = picked.ja, subtitleSource = "jpwiki");
          }
          enrichedVoices.push({
            ...v,
            isBrandNew: !1,
            seasonLabel: label,
            allSeasons: entry.seasons || [],
            ja,
            zh,
            subtitleSource
          });
        } else {
          let ja = "", zh = "", subtitleSource = "none", seasonLabel = v.lastModifiedDate ? `${v.lastModifiedDate} \u65B0\u5B9E\u88C5` : "\u65B0\u5B9E\u88C5\u9650\u5B9A", jpw = await ensureJpWiki(), picked = pickJpWikiQuoteForDate(jpw == null ? void 0 : jpw.entries, v.lastModifiedDate, i);
          picked != null && picked.ja && (ja = picked.ja, subtitleSource = "jpwiki", picked.season && (seasonLabel = `${picked.season} (${v.lastModifiedDate || "\u65B0\u5B9E\u88C5"})`));
          let vc = v.lastModifiedDate ? v.lastModifiedDate.replace(/-/g, "") : "";
          if (subVerDate && vc && subVerDate >= vc) {
            let rz = ((_c = (_b = sharedSubs.zh) == null ? void 0 : _b[String(f.apiId)]) == null ? void 0 : _c[String(v.voiceId)]) || "", rj = ((_e = (_d = sharedSubs.jp) == null ? void 0 : _d[String(f.apiId)]) == null ? void 0 : _e[String(v.voiceId)]) || "";
            rz && !rz.includes("\u672C\u5B57\u5E55\u6682\u65F6\u6CA1\u6709\u7FFB\u8BD1") && (zh = rz), !ja && rj && !rj.includes("\u672C\u5B57\u5E55\u6682\u65F6\u6CA1\u6709\u7FFB\u8BD1") && (ja = rj, subtitleSource = "poi-subtitle");
          }
          enrichedVoices.push({
            ...v,
            isBrandNew: !0,
            seasonLabel,
            allSeasons: [],
            ja,
            zh,
            subtitleSource
          });
        }
      }
      formsOut.push({
        apiId: f.apiId,
        sortNo: f.sortNo,
        jpName: f.jpName,
        zhName: f.zhName,
        enName: f.enName,
        wikiId: f.wikiId,
        stypeName: f.stypeName,
        stypeShort: f.stypeShort,
        stypeGroup: f.stypeGroup,
        voiceFlag: f.voiceFlag,
        graphFilename: f.graphFilename,
        graphVersion: f.graphVersion,
        hasSeasonalCg: !!seasonalCg,
        seasonalCg,
        hasSeasonalVoice: enrichedVoices.length > 0,
        seasonalVoices: enrichedVoices,
        baseCgUrl: ((_f = f.baseCg) == null ? void 0 : _f.url) || "",
        baseCgDmgUrl: ((_g = f.baseCgDmg) == null ? void 0 : _g.url) || ""
      });
    }
    let cgForms = formsOut.filter((f) => f.hasSeasonalCg), voiceForms = formsOut.filter((f) => f.hasSeasonalVoice), seenSig = /* @__PURE__ */ new Set(), primaryVoices = [];
    for (let f of formsOut)
      for (let v of f.seasonalVoices) {
        let sig = `${v.voiceId}:${v.liveSize}`;
        seenSig.has(sig) || (seenSig.add(sig), primaryVoices.push({ ...v, formApiId: f.apiId, formName: f.zhName }));
      }
    let previewForm = cgForms[cgForms.length - 1] || voiceForms[voiceForms.length - 1] || formsOut[formsOut.length - 1], allDates = [
      ...cgForms.map((f) => f.seasonalCg.lastModifiedDate),
      ...primaryVoices.map((v) => v.lastModifiedDate)
    ].filter(Boolean).sort().reverse(), cgDates = cgForms.map((f) => f.seasonalCg.lastModifiedDate).filter(Boolean).sort().reverse(), voiceDates = primaryVoices.map((v) => v.lastModifiedDate).filter(Boolean).sort().reverse();
    characters.push({
      rootId: g.rootId,
      sortNo: g.sortNo,
      jpName: g.jpName,
      yomi: g.yomi,
      zhName: g.zhName,
      enName: g.enName,
      stypeName: g.stypeName,
      stypeShort: g.stypeShort,
      stypeGroup: g.stypeGroup,
      hasSeasonalCg: cgForms.length > 0,
      hasSeasonalVoice: voiceForms.length > 0,
      cgFormCount: cgForms.length,
      voiceCount: primaryVoices.length,
      previewFormApiId: previewForm.apiId,
      latestDate: allDates[0] || "",
      latestCgDate: cgDates[0] || "",
      latestVoiceDate: voiceDates[0] || "",
      seasonTags: [...new Set(primaryVoices.map((v) => v.seasonLabel).filter(Boolean))],
      primaryVoices,
      forms: formsOut
    }), enrichDone++, (enrichDone % 15 === 0 || enrichDone === activeGroups.length) && emit({
      stage: "enrich-quotes",
      message: `\u6B63\u5728\u5339\u914D\u5B63\u8282\u53F0\u8BCD (${enrichDone}/${activeGroups.length})...`,
      current: enrichDone,
      total: activeGroups.length
    });
  }), writePluginCache(SEASONAL_ARCHIVE_FILE, archiveCache), flushJpWikiCache(), characters.sort((a, b) => {
    if (a.latestDate !== b.latestDate) return b.latestDate.localeCompare(a.latestDate);
    let sA = (a.hasSeasonalCg ? 2 : 0) + (a.hasSeasonalVoice ? 1 : 0);
    return (b.hasSeasonalCg ? 2 : 0) + (b.hasSeasonalVoice ? 1 : 0) - sA || a.sortNo - b.sortNo;
  });
  let waveCounts = {};
  for (let c of characters)
    for (let d of new Set([c.latestCgDate, c.latestVoiceDate].filter(Boolean)))
      waveCounts[d] = (waveCounts[d] || 0) + 1;
  let updateWaves = Object.entries(waveCounts).map(([date, count]) => ({ date, count })).sort((a, b) => b.date.localeCompare(a.date)), cgChars = characters.filter((c) => c.hasSeasonalCg), voiceChars = characters.filter((c) => c.hasSeasonalVoice), bothChars = characters.filter((c) => c.hasSeasonalCg && c.hasSeasonalVoice), hashObj = import_node_crypto.default.createHash("sha1");
  for (let g of [...master.api_mst_shipgraph || []].filter((x) => x && x.api_id <= 1500).sort((a, b) => a.api_id - b.api_id))
    hashObj.update(`${g.api_id}:${g.api_filename || ""}:${(g.api_version || []).join(",")};`);
  let start2Hash = hashObj.digest("hex").slice(0, 16), result = {
    algoVersion: 2,
    scannedAt: (/* @__PURE__ */ new Date()).toISOString(),
    durationMs: Date.now() - startedAt,
    serverHost,
    masterSource: master.sourceLabel,
    start2Hash,
    stats: {
      totalPlayerForms: allForms.length,
      activeCharacters: characters.length,
      cgCharacters: cgChars.length,
      cgForms: cgChars.reduce((s, c) => s + c.cgFormCount, 0),
      voiceCharacters: voiceChars.length,
      uniqueVoices: voiceChars.reduce((s, c) => s + c.voiceCount, 0),
      bothCharacters: bothChars.length,
      rejectedCgFalsePositives: rejected,
      latestWaveDate: ((_a = updateWaves[0]) == null ? void 0 : _a.date) || ""
    },
    updateWaves,
    characters
  };
  return writePluginCache(SCAN_CACHE_FILE, result), emit({
    stage: "done",
    message: `\u626B\u63CF\u5B8C\u6210\uFF01${cgChars.length} \u4F4D\u9650\u5B9A\u7ACB\u7ED8\u3001${voiceChars.length} \u4F4D\u9650\u5B9A\u8BED\u97F3\uFF08\u8017\u65F6 ${(result.durationMs / 1e3).toFixed(1)}s\uFF09`,
    current: 1,
    total: 1
  }), result;
}

// src/bgScanner.js
var AUTO_SCAN_CONFIG_KEY = "plugin.poi-plugin-seasonal-album.autoScan", STALE_AFTER_MS = 360 * 60 * 1e3, START2_MIN_GAP_MS = 10800 * 1e3, STARTUP_DELAY_MS = 6e3, PERIODIC_CHECK_MS = 1800 * 1e3;
function computeStart2Hash(graphs) {
  if (!Array.isArray(graphs) || graphs.length === 0) return "";
  let playerGraphs = graphs.filter((g) => g && g.api_id <= 1500).sort((a, b) => a.api_id - b.api_id), h = import_node_crypto2.default.createHash("sha1");
  for (let g of playerGraphs)
    h.update(`${g.api_id}:${g.api_filename || ""}:${(g.api_version || []).join(",")};`);
  return h.digest("hex").slice(0, 16);
}
function getLivePoiStart2Hash() {
  var _a, _b, _c;
  try {
    let graphs = typeof window < "u" ? (_c = (_b = (_a = window.getStore) == null ? void 0 : _a.call(window)) == null ? void 0 : _b.const) == null ? void 0 : _c.$shipgraph : null;
    return computeStart2Hash(graphs);
  } catch {
    return "";
  }
}
function getAutoScanEnabled() {
  var _a;
  try {
    if (typeof window < "u" && ((_a = window.config) != null && _a.get))
      return window.config.get(AUTO_SCAN_CONFIG_KEY, !0) !== !1;
  } catch {
  }
  return !0;
}
function setAutoScanEnabled(enabled) {
  var _a;
  try {
    typeof window < "u" && ((_a = window.config) != null && _a.set) && window.config.set(AUTO_SCAN_CONFIG_KEY, !!enabled);
  } catch {
  }
  bgState.autoScan = !!enabled, notifyListeners();
}
var listeners = /* @__PURE__ */ new Set(), activePromise = null, startupTimer = null, periodicTimer = null, start2Timer = null, bgState = {
  data: null,
  scanning: !1,
  progress: null,
  error: "",
  reason: "",
  autoScan: !0,
  initialized: !1
};
function ensureInit() {
  bgState.initialized || (bgState.initialized = !0, bgState.autoScan = getAutoScanEnabled(), bgState.data = getCachedScanResult());
}
function notifyListeners() {
  let snapshot = getBgState();
  for (let fn of listeners)
    try {
      fn(snapshot);
    } catch {
    }
}
function getBgState() {
  return ensureInit(), {
    data: bgState.data,
    scanning: bgState.scanning,
    progress: bgState.progress,
    error: bgState.error,
    reason: bgState.reason,
    autoScan: bgState.autoScan
  };
}
function subscribeBgState(listener) {
  return ensureInit(), listeners.add(listener), () => listeners.delete(listener);
}
function clearBgError() {
  bgState.error = "", notifyListeners();
}
function shouldAutoScan({ fromStart2Event = !1 } = {}) {
  if (ensureInit(), !bgState.autoScan) return { needed: !1, reason: "" };
  let cached = bgState.data || getCachedScanResult();
  if (!cached || cached.algoVersion !== 2)
    return {
      needed: !0,
      reason: cached ? "\u7ACB\u7ED8\u7CBE\u51C6\u6821\u9A8C\u7B97\u6CD5\u5347\u7EA7\uFF0C\u540E\u53F0\u81EA\u52A8\u5237\u65B0" : "\u9996\u6B21\u521D\u59CB\u5316\u540E\u53F0\u81EA\u52A8\u626B\u63CF"
    };
  let liveHash = getLivePoiStart2Hash();
  if (liveHash && cached.start2Hash && liveHash !== cached.start2Hash)
    return { needed: !0, reason: "\u68C0\u6D4B\u5230\u6E38\u620F\u7EF4\u62A4\u66F4\u65B0 (api_start2 \u53D8\u5316)" };
  let ageMs = cached.scannedAt ? Date.now() - Date.parse(cached.scannedAt) : 1 / 0, threshold = fromStart2Event ? START2_MIN_GAP_MS : STALE_AFTER_MS;
  return !Number.isFinite(ageMs) || ageMs > threshold ? {
    needed: !0,
    reason: fromStart2Event ? "\u767B\u5F55\u6E38\u620F\u4F8B\u884C\u540C\u6B65" : "\u5B9A\u65F6\u540E\u53F0\u66F4\u65B0 (\u8D85\u8FC7 6 \u5C0F\u65F6)"
  } : { needed: !1, reason: "" };
}
function triggerScan({
  serverHostOverride = "",
  forceWiki = !1,
  reason = "\u624B\u52A8\u540C\u6B65"
} = {}) {
  return ensureInit(), activePromise || (bgState.scanning = !0, bgState.error = "", bgState.reason = reason, bgState.progress = {
    stage: "metadata",
    message: `${reason}\uFF1A\u6B63\u5728\u8BFB\u53D6\u5171\u4EAB\u4E3B\u6570\u636E\u4E0E\u5E38\u9A7B\u57FA\u51C6\u5E93...`,
    current: 0,
    total: 1
  }, notifyListeners(), activePromise = runFullScan({
    serverHostOverride,
    forceWiki,
    onProgress: (p) => {
      bgState.progress = p, notifyListeners();
    }
  }).then((result) => (bgState.data = result, bgState.error = "", result)).catch((err) => {
    throw bgState.error = `\u626B\u63CF\u5931\u8D25\uFF1A${(err == null ? void 0 : err.message) || String(err)}`, err;
  }).finally(() => {
    bgState.scanning = !1, bgState.progress = null, bgState.reason = "", activePromise = null, notifyListeners();
  }), activePromise);
}
function maybeAutoScan(opts = {}) {
  if (activePromise) return activePromise;
  let check = shouldAutoScan(opts);
  return check.needed ? triggerScan({
    forceWiki: check.reason.includes("api_start2"),
    reason: check.reason
  }).catch((err) => {
    console.warn("[SeasonalAlbum] Background auto-scan warning:", (err == null ? void 0 : err.message) || err);
  }) : null;
}
function notifyStart2Updated() {
  clearSharedFileLookupCache(), start2Timer && clearTimeout(start2Timer), start2Timer = setTimeout(() => {
    start2Timer = null, maybeAutoScan({ fromStart2Event: !0 });
  }, 3e3);
}
function startBackgroundScheduler() {
  ensureInit(), stopBackgroundScheduler(), startupTimer = setTimeout(() => {
    startupTimer = null, maybeAutoScan({ fromStart2Event: !1 });
  }, STARTUP_DELAY_MS), periodicTimer = setInterval(() => {
    maybeAutoScan({ fromStart2Event: !1 });
  }, PERIODIC_CHECK_MS);
}
function stopBackgroundScheduler() {
  startupTimer && (clearTimeout(startupTimer), startupTimer = null), periodicTimer && (clearInterval(periodicTimer), periodicTimer = null), start2Timer && (clearTimeout(start2Timer), start2Timer = null);
}

// src/SeasonalAlbumView.jsx
var import_react = __toESM(require("react"));

// src/styles.js
var SCOPED_CSS = `
.kcsa-root {
  box-sizing: border-box;
  height: 100%;
  width: 100%;
  overflow-y: auto;
  background: radial-gradient(ellipse 80% 50% at 50% -15%, rgba(56, 189, 248, 0.13), transparent),
              #080f1d;
  color: #e2e8f0;
  font-family: "PingFang SC", "Microsoft YaHei", "Hiragino Kaku Gothic ProN", "Yu Gothic", system-ui, sans-serif;
  font-size: 13px;
  line-height: 1.5;
  position: relative;
}
.kcsa-root *, .kcsa-root *::before, .kcsa-root *::after {
  box-sizing: border-box;
}
.kcsa-header {
  position: sticky;
  top: 0;
  z-index: 20;
  background: rgba(8, 15, 29, 0.9);
  backdrop-filter: blur(12px);
  border-bottom: 1px solid rgba(51, 65, 85, 0.7);
  padding: 10px 16px;
}
.kcsa-header-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.kcsa-brand {
  display: flex;
  align-items: center;
  gap: 10px;
}
.kcsa-logo {
  width: 36px;
  height: 36px;
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, rgba(56, 189, 248, 0.25), rgba(245, 158, 11, 0.18));
  border: 1px solid rgba(56, 189, 248, 0.4);
  font-size: 18px;
}
.kcsa-title {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: #f8fafc;
}
.kcsa-subtitle {
  margin: 0;
  font-size: 11px;
  color: #94a3b8;
}
.kcsa-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.kcsa-select, .kcsa-input {
  background: rgba(15, 23, 42, 0.88);
  color: #e2e8f0;
  border: 1px solid rgba(51, 65, 85, 0.9);
  border-radius: 9px;
  padding: 6px 10px;
  font-size: 12px;
  outline: none;
}
.kcsa-select:focus, .kcsa-input:focus {
  border-color: rgba(56, 189, 248, 0.7);
}
.kcsa-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  border-radius: 9px;
  border: 1px solid rgba(51, 65, 85, 0.9);
  background: rgba(30, 41, 59, 0.75);
  color: #cbd5e1;
  padding: 6px 11px;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.15s ease;
  text-decoration: none;
}
.kcsa-btn:hover {
  background: rgba(51, 65, 85, 0.9);
  color: #fff;
}
.kcsa-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.kcsa-btn-primary {
  border: none;
  background: linear-gradient(90deg, #0ea5e9, #06b6d4);
  color: #082f49;
  font-weight: 700;
}
.kcsa-btn-primary:hover {
  filter: brightness(1.1);
  color: #082f49;
}
.kcsa-btn-amber {
  border-color: rgba(245, 158, 11, 0.45);
  background: rgba(245, 158, 11, 0.14);
  color: #fcd34d;
}
.kcsa-btn-amber:hover {
  background: rgba(245, 158, 11, 0.25);
  color: #fef3c7;
}
.kcsa-btn-emerald {
  border-color: rgba(16, 185, 129, 0.4);
  background: rgba(16, 185, 129, 0.13);
  color: #6ee7b7;
}
.kcsa-btn-active {
  border-color: rgba(56, 189, 248, 0.65);
  background: rgba(14, 165, 233, 0.22);
  color: #bae6fd;
}
.kcsa-progress-wrap {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid rgba(56, 189, 248, 0.2);
}
.kcsa-progress-head {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  color: #7dd3fc;
  margin-bottom: 5px;
}
.kcsa-progress-track {
  height: 5px;
  border-radius: 99px;
  background: rgba(30, 41, 59, 0.95);
  overflow: hidden;
}
.kcsa-progress-fill {
  height: 100%;
  background: linear-gradient(90deg, #38bdf8, #22d3ee, #fbbf24);
  transition: width 0.25s ease;
}
.kcsa-main {
  max-width: 1280px;
  margin: 0 auto;
  padding: 14px 16px 76px;
}
.kcsa-banner {
  margin-bottom: 12px;
  padding: 9px 12px;
  border-radius: 10px;
  font-size: 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.kcsa-banner-info {
  background: rgba(14, 165, 233, 0.14);
  border: 1px solid rgba(56, 189, 248, 0.35);
  color: #bae6fd;
}
.kcsa-banner-err {
  background: rgba(244, 63, 94, 0.14);
  border: 1px solid rgba(244, 63, 94, 0.4);
  color: #fecdd3;
}
.kcsa-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  margin-bottom: 12px;
}
@media (max-width: 720px) {
  .kcsa-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
.kcsa-stat-card {
  background: rgba(15, 23, 42, 0.72);
  border: 1px solid rgba(51, 65, 85, 0.75);
  border-radius: 12px;
  padding: 11px 14px;
  text-align: left;
  cursor: pointer;
  transition: all 0.15s ease;
  color: inherit;
}
.kcsa-stat-card:hover { border-color: rgba(100, 116, 139, 0.9); }
.kcsa-stat-card.active {
  border-color: rgba(56, 189, 248, 0.65);
  background: rgba(12, 74, 110, 0.32);
}
.kcsa-stat-card.active-amber {
  border-color: rgba(245, 158, 11, 0.65);
  background: rgba(120, 53, 15, 0.25);
}
.kcsa-stat-label { font-size: 11px; color: #94a3b8; }
.kcsa-stat-num { font-size: 21px; font-weight: 700; margin-top: 2px; color: #f8fafc; }
.kcsa-stat-sub { font-size: 11px; font-weight: 400; color: #94a3b8; margin-left: 4px; }
.kcsa-toolbar {
  background: rgba(15, 23, 42, 0.65);
  border: 1px solid rgba(51, 65, 85, 0.75);
  border-radius: 12px;
  padding: 10px 12px;
  margin-bottom: 14px;
  display: flex;
  flex-direction: column;
  gap: 9px;
}
.kcsa-toolbar-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.kcsa-search {
  flex: 1;
  min-width: 190px;
}
.kcsa-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.kcsa-pill {
  border: 1px solid rgba(51, 65, 85, 0.7);
  background: rgba(30, 41, 59, 0.6);
  color: #94a3b8;
  border-radius: 7px;
  padding: 3px 9px;
  font-size: 11px;
  cursor: pointer;
}
.kcsa-pill.active {
  background: rgba(14, 165, 233, 0.22);
  border-color: rgba(56, 189, 248, 0.55);
  color: #bae6fd;
}
.kcsa-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(185px, 1fr));
  gap: 12px;
}
.kcsa-compact-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(310px, 1fr));
  gap: 8px;
}
.kcsa-card {
  background: rgba(15, 23, 42, 0.75);
  border: 1px solid rgba(51, 65, 85, 0.75);
  border-radius: 13px;
  overflow: hidden;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  transition: transform 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease;
}
.kcsa-card:hover {
  transform: translateY(-2px);
  border-color: rgba(56, 189, 248, 0.55);
  box-shadow: 0 12px 28px rgba(2, 12, 27, 0.65);
}
.kcsa-portrait {
  position: relative;
  height: 205px;
  background-color: #0b1426;
  background-image:
    linear-gradient(rgba(56, 189, 248, 0.04) 1px, transparent 1px),
    linear-gradient(90deg, rgba(56, 189, 248, 0.04) 1px, transparent 1px);
  background-size: 22px 22px;
  border-bottom: 1px solid rgba(51, 65, 85, 0.6);
  overflow: hidden;
}
.kcsa-portrait img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  padding: 6px;
  display: block;
}
.kcsa-badge-tl {
  position: absolute;
  top: 7px;
  left: 7px;
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.kcsa-badge-tr {
  position: absolute;
  top: 7px;
  right: 7px;
  display: flex;
  gap: 4px;
}
.kcsa-tag {
  display: inline-block;
  padding: 2px 6px;
  border-radius: 5px;
  font-size: 10px;
  font-weight: 700;
}
.kcsa-tag-cg { background: rgba(245, 158, 11, 0.92); color: #0f172a; }
.kcsa-tag-voice { background: rgba(56, 189, 248, 0.88); color: #082f49; }
.kcsa-tag-new { background: rgba(244, 63, 94, 0.92); color: #fff; }
.kcsa-tag-stype { background: rgba(15, 23, 42, 0.85); color: #cbd5e1; border: 1px solid rgba(71, 85, 105, 0.8); }
.kcsa-tag-soft { background: rgba(30, 41, 59, 0.9); color: #cbd5e1; font-weight: 500; }
.kcsa-tag-season { background: rgba(245, 158, 11, 0.14); color: #fcd34d; font-weight: 500; }
.kcsa-play-fab {
  position: absolute;
  right: 8px;
  bottom: 8px;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: 1px solid rgba(56, 189, 248, 0.5);
  background: rgba(8, 15, 29, 0.85);
  color: #7dd3fc;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
}
.kcsa-play-fab:hover, .kcsa-play-fab.playing {
  background: #38bdf8;
  color: #082f49;
}
.kcsa-card-body {
  padding: 9px 11px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.kcsa-card-name-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px;
}
.kcsa-card-name {
  font-weight: 700;
  font-size: 14px;
  color: #f8fafc;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.kcsa-card-date {
  font-size: 10px;
  color: #64748b;
  flex-shrink: 0;
}
.kcsa-compact-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 7px 10px;
  border-radius: 10px;
  border: 1px solid rgba(51, 65, 85, 0.75);
  background: rgba(15, 23, 42, 0.72);
  cursor: pointer;
}
.kcsa-compact-row:hover { border-color: rgba(56, 189, 248, 0.55); }
.kcsa-compact-thumb {
  width: 42px;
  height: 42px;
  border-radius: 7px;
  object-fit: cover;
  object-position: top;
  background: #020617;
  border: 1px solid rgba(51, 65, 85, 0.8);
}
.kcsa-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 50;
  background: rgba(2, 6, 23, 0.82);
  backdrop-filter: blur(6px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 14px;
}
.kcsa-modal {
  width: 100%;
  max-width: 1060px;
  height: min(90vh, 760px);
  max-height: calc(100vh - 28px);
  background: #0b1324;
  border: 1px solid rgba(71, 85, 105, 0.8);
  border-radius: 15px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.75);
}
.kcsa-modal.kcsa-modal-sm {
  height: auto;
  max-height: calc(100vh - 32px);
}
.kcsa-modal-head {
  flex-shrink: 0;
  padding: 11px 16px;
  background: rgba(15, 23, 42, 0.9);
  border-bottom: 1px solid rgba(51, 65, 85, 0.75);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.kcsa-remodel-bar {
  flex-shrink: 0;
  padding: 7px 16px;
  background: rgba(2, 6, 23, 0.65);
  border-bottom: 1px solid rgba(51, 65, 85, 0.7);
  display: flex;
  align-items: center;
  gap: 6px;
  overflow-x: auto;
}
.kcsa-modal-body {
  display: grid;
  grid-template-columns: 7fr 5fr;
  grid-template-rows: minmax(0, 1fr);
  flex: 1;
  min-height: 0;
  overflow: hidden;
}
.kcsa-cg-pane {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  border-right: 1px solid rgba(51, 65, 85, 0.7);
}
.kcsa-cg-bar {
  flex-shrink: 0;
  padding: 8px 12px;
  background: rgba(15, 23, 42, 0.65);
  border-bottom: 1px solid rgba(51, 65, 85, 0.7);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.kcsa-cg-canvas {
  flex: 1;
  min-height: 0;
  overflow: auto;
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 12px;
}
.kcsa-cg-footer {
  flex-shrink: 0;
  position: relative;
  z-index: 2;
  padding: 7px 12px;
  border-top: 1px solid rgba(51, 65, 85, 0.75);
  background: #070e1c;
  font-size: 11px;
  color: #94a3b8;
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px;
}
.kcsa-bg-naval {
  background-color: #0b1426;
  background-image:
    linear-gradient(rgba(56, 189, 248, 0.04) 1px, transparent 1px),
    linear-gradient(90deg, rgba(56, 189, 248, 0.04) 1px, transparent 1px);
  background-size: 24px 24px;
}
.kcsa-bg-checker {
  background-color: #131c2e;
  background-image:
    linear-gradient(45deg, #1b2740 25%, transparent 25%),
    linear-gradient(-45deg, #1b2740 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, #1b2740 75%),
    linear-gradient(-45deg, transparent 75%, #1b2740 75%);
  background-size: 18px 18px;
  background-position: 0 0, 0 9px, 9px -9px, -9px 0;
}
.kcsa-bg-light { background: #e2e8f0; }
.kcsa-compare-side {
  display: grid;
  grid-template-columns: 1fr 1fr;
  grid-template-rows: minmax(0, 1fr);
  gap: 12px;
  width: 100%;
  height: 100%;
  min-height: 0;
  align-items: center;
}
.kcsa-compare-box {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  min-height: 0;
  overflow: hidden;
}
.kcsa-compare-box img {
  max-height: 100%;
  max-width: 100%;
  object-fit: contain;
}
.kcsa-voice-pane {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  background: rgba(15, 23, 42, 0.4);
}
.kcsa-voice-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
@media (max-width: 860px) {
  .kcsa-modal-body {
    display: flex;
    flex-direction: column;
    overflow-y: auto;
  }
  .kcsa-cg-pane {
    height: auto;
    flex-shrink: 0;
    border-right: none;
    border-bottom: 1px solid rgba(51, 65, 85, 0.7);
  }
  .kcsa-cg-canvas {
    height: 320px;
    flex: none;
  }
  .kcsa-voice-pane {
    height: auto;
    flex-shrink: 0;
    overflow: visible;
  }
  .kcsa-voice-list {
    overflow: visible;
  }
}
.kcsa-voice-card {
  border: 1px solid rgba(51, 65, 85, 0.85);
  background: rgba(15, 23, 42, 0.78);
  border-radius: 10px;
  padding: 10px 12px;
}
.kcsa-voice-card.playing {
  border-color: rgba(56, 189, 248, 0.65);
  background: rgba(12, 74, 110, 0.3);
}
.kcsa-quote-box {
  margin-top: 8px;
  padding: 8px 10px;
  border-radius: 7px;
  background: rgba(2, 6, 23, 0.55);
  font-size: 12px;
  line-height: 1.55;
}
.kcsa-mini-player {
  position: fixed;
  right: 16px;
  bottom: 14px;
  z-index: 60;
  display: flex;
  align-items: center;
  gap: 10px;
  background: rgba(2, 6, 23, 0.94);
  border: 1px solid rgba(56, 189, 248, 0.45);
  border-radius: 13px;
  padding: 8px 12px;
  box-shadow: 0 10px 32px rgba(0, 0, 0, 0.7);
}
.kcsa-dot-cg {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #fbbf24;
  display: inline-block;
}
.kcsa-dot-voice {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #38bdf8;
  display: inline-block;
}
`;

// src/SeasonalAlbumView.jsx
function resolveServerHostChoice(serverId) {
  let found = GAME_SERVERS.find((s) => s.id === serverId);
  return found && found.host ? found.host : getSharedServerHost("");
}
function getFormCgAsset(form, type, damaged, serverId) {
  let { relPath, versionQuery } = getShipImagePathParts(
    form.apiId,
    form.graphFilename,
    form.graphVersion,
    type,
    damaged
  );
  return resolveSharedAsset(relPath, versionQuery, resolveServerHostChoice(serverId));
}
function getFormVoiceAsset(form, voiceId, serverId) {
  let { relPath, versionQuery } = getVoicePathParts(
    form.apiId,
    form.graphFilename,
    form.graphVersion,
    voiceId
  );
  return resolveSharedAsset(relPath, versionQuery, resolveServerHostChoice(serverId));
}
function ShipDetailModal({
  character,
  serverId,
  audioState,
  onTogglePlay,
  onClose,
  onPrev,
  onNext
}) {
  var _a;
  let [selectedFormId, setSelectedFormId] = (0, import_react.useState)(character.previewFormApiId), [cgMode, setCgMode] = (0, import_react.useState)("live"), [compareStyle, setCompareStyle] = (0, import_react.useState)("side"), [splitPos, setSplitPos] = (0, import_react.useState)(50), [bgStyle, setBgStyle] = (0, import_react.useState)("naval"), [zoom, setZoom] = (0, import_react.useState)(1), [voiceTab, setVoiceTab] = (0, import_react.useState)("seasonal"), [stdSubs, setStdSubs] = (0, import_react.useState)(null), [jpWikiEntries, setJpWikiEntries] = (0, import_react.useState)(null), [loadingJpWiki, setLoadingJpWiki] = (0, import_react.useState)(!1), hasNavyAlbumIpc = (0, import_react.useMemo)(() => isNavyAlbumAvailable(), []);
  (0, import_react.useEffect)(() => {
    setSelectedFormId(character.previewFormApiId), setCgMode("live"), setZoom(1), setJpWikiEntries(null);
  }, [character.rootId, character.previewFormApiId]), (0, import_react.useEffect)(() => {
    let onKey = (e) => {
      e.key === "Escape" ? onClose() : e.key === "ArrowLeft" && onPrev ? onPrev() : e.key === "ArrowRight" && onNext && onNext();
    };
    return window.addEventListener("keydown", onKey), () => window.removeEventListener("keydown", onKey);
  }, [onClose, onPrev, onNext]);
  let form = character.forms.find((f) => f.apiId === selectedFormId) || character.forms[0];
  (0, import_react.useEffect)(() => {
    if (voiceTab !== "all") return;
    let cancelled = !1;
    return getSharedSubtitles().then((subs) => {
      var _a2, _b;
      cancelled || setStdSubs({
        zh: ((_a2 = subs.zh) == null ? void 0 : _a2[String(form.apiId)]) || {},
        jp: ((_b = subs.jp) == null ? void 0 : _b[String(form.apiId)]) || {},
        sourceLabel: subs.sourceLabel
      });
    }), () => {
      cancelled = !0;
    };
  }, [voiceTab, form.apiId]);
  let liveFull = getFormCgAsset(form, "full", !1, serverId), liveDmg = getFormCgAsset(form, "full", !0, serverId), baseFullUrl = form.baseCgUrl || "", baseDmgUrl = form.baseCgDmgUrl || baseFullUrl, isCompare = cgMode === "compare" || cgMode === "compare_dmg", singleAsset = cgMode === "live" ? liveFull : cgMode === "live_dmg" ? liveDmg : { url: baseFullUrl || liveFull.url, fromPoiCache: !1 }, seasonalByVoiceId = new Map(form.seasonalVoices.map((v) => [v.voiceId, v])), jpWikiShipUrl = `https://wikiwiki.jp/kancolle/${encodeURIComponent(character.jpName)}`, jpWikiVoiceUrl = `https://wikiwiki.jp/kancolle/${encodeURIComponent(`${character.jpName}/\u5B63\u7BC0\u30DC\u30A4\u30B9`)}`, kcwikiUrl = `https://zh.kcwiki.cn/wiki/${encodeURIComponent(character.zhName)}`, handleFetchJpWiki = async () => {
    setLoadingJpWiki(!0);
    try {
      let rec = await fetchJpWikiSeasonalVoices(character.jpName, { force: !0 });
      flushJpWikiCache(), setJpWikiEntries(rec.entries || []);
    } finally {
      setLoadingJpWiki(!1);
    }
  };
  return /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-modal-backdrop", onClick: onClose }, /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-modal", onClick: (e) => e.stopPropagation() }, /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-modal-head" }, /* @__PURE__ */ import_react.default.createElement("div", { style: { display: "flex", alignItems: "center", gap: 10 } }, /* @__PURE__ */ import_react.default.createElement("span", { className: "kcsa-tag kcsa-tag-voice" }, form.stypeName), /* @__PURE__ */ import_react.default.createElement("div", null, /* @__PURE__ */ import_react.default.createElement("div", { style: { display: "flex", alignItems: "baseline", gap: 8 } }, /* @__PURE__ */ import_react.default.createElement("strong", { style: { fontSize: 16, color: "#fff" } }, character.zhName), character.jpName !== character.zhName && /* @__PURE__ */ import_react.default.createElement("span", { style: { fontSize: 12, color: "#94a3b8" } }, character.jpName), /* @__PURE__ */ import_react.default.createElement("span", { style: { fontSize: 11, color: "#64748b" } }, "ID #", form.apiId)), /* @__PURE__ */ import_react.default.createElement("div", { style: { fontSize: 11, color: "#94a3b8" } }, character.hasSeasonalCg && `\u9650\u5B9A\u7ACB\u7ED8 (${character.cgFormCount}\u5F62\u6001) `, character.hasSeasonalVoice && `\u9650\u5B9A\u8BED\u97F3 (${character.voiceCount}\u6761)`))), /* @__PURE__ */ import_react.default.createElement("div", { style: { display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" } }, hasNavyAlbumIpc && /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      className: "kcsa-btn kcsa-btn-emerald",
      onClick: () => openInNavyAlbum(form.apiId),
      title: "\u901A\u8FC7 poi IPC \u76F4\u63A5\u5728\u6D77\u8272\u76F8\u7C3F\u4E2D\u6253\u5F00\u6B64\u8230\u5A18"
    },
    "\u5728\u6D77\u8272\u76F8\u7C3F\u4E2D\u67E5\u770B"
  ), /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      className: "kcsa-btn kcsa-btn-amber",
      onClick: () => openExternalUrl(jpWikiShipUrl)
    },
    "\u65E5Wiki \u2197"
  ), /* @__PURE__ */ import_react.default.createElement("button", { className: "kcsa-btn", onClick: () => openExternalUrl(kcwikiUrl) }, "KCWiki \u2197"), onPrev && /* @__PURE__ */ import_react.default.createElement("button", { className: "kcsa-btn", onClick: onPrev, title: "\u4E0A\u4E00\u4F4D (\u2190)" }, "\u25C0"), onNext && /* @__PURE__ */ import_react.default.createElement("button", { className: "kcsa-btn", onClick: onNext, title: "\u4E0B\u4E00\u4F4D (\u2192)" }, "\u25B6"), /* @__PURE__ */ import_react.default.createElement("button", { className: "kcsa-btn", onClick: onClose, title: "\u5173\u95ED (ESC)" }, "\u2715"))), /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-remodel-bar" }, /* @__PURE__ */ import_react.default.createElement("span", { style: { fontSize: 11, color: "#64748b", flexShrink: 0 } }, "\u6539\u9020\u5F62\u6001\uFF1A"), character.forms.map((f) => /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      key: f.apiId,
      className: `kcsa-btn ${f.apiId === form.apiId ? "kcsa-btn-active" : ""}`,
      style: { padding: "4px 10px", flexShrink: 0 },
      onClick: () => {
        setSelectedFormId(f.apiId), setCgMode("live"), setZoom(1);
      }
    },
    /* @__PURE__ */ import_react.default.createElement("span", null, f.zhName),
    f.hasSeasonalCg && /* @__PURE__ */ import_react.default.createElement("span", { className: "kcsa-dot-cg", title: "\u6709\u671F\u95F4\u9650\u5B9A\u7ACB\u7ED8" }),
    f.hasSeasonalVoice && /* @__PURE__ */ import_react.default.createElement("span", { className: "kcsa-dot-voice", title: "\u6709\u671F\u95F4\u9650\u5B9A\u8BED\u97F3" })
  ))), /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-modal-body" }, /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-cg-pane" }, /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-cg-bar" }, /* @__PURE__ */ import_react.default.createElement("div", { style: { display: "flex", flexWrap: "wrap", gap: 5 } }, /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      className: `kcsa-btn ${cgMode === "live" ? "kcsa-btn-amber" : ""}`,
      style: { padding: "4px 8px" },
      onClick: () => setCgMode("live")
    },
    form.hasSeasonalCg ? "\u9650\u5B9A\u901A\u5E38" : "\u5F53\u524D\u901A\u5E38"
  ), /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      className: `kcsa-btn ${cgMode === "live_dmg" ? "kcsa-btn-amber" : ""}`,
      style: { padding: "4px 8px" },
      onClick: () => setCgMode("live_dmg")
    },
    form.hasSeasonalCg ? "\u9650\u5B9A\u4E2D\u7834" : "\u5F53\u524D\u4E2D\u7834"
  ), form.hasSeasonalCg && baseFullUrl && /* @__PURE__ */ import_react.default.createElement(import_react.default.Fragment, null, /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      className: `kcsa-btn ${cgMode === "compare" ? "kcsa-btn-active" : ""}`,
      style: { padding: "4px 8px" },
      onClick: () => setCgMode("compare")
    },
    "\u5BF9\u6BD4\u5E38\u9A7B"
  ), /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      className: `kcsa-btn ${cgMode === "compare_dmg" ? "kcsa-btn-active" : ""}`,
      style: { padding: "4px 8px" },
      onClick: () => setCgMode("compare_dmg")
    },
    "\u4E2D\u7834\u5BF9\u6BD4"
  ), /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      className: `kcsa-btn ${cgMode === "base" ? "kcsa-btn-active" : ""}`,
      style: { padding: "4px 8px" },
      onClick: () => setCgMode("base")
    },
    "\u5E38\u9A7B\u539F\u56FE"
  ))), /* @__PURE__ */ import_react.default.createElement("div", { style: { display: "flex", alignItems: "center", gap: 5 } }, isCompare && /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      className: "kcsa-btn",
      style: { padding: "4px 8px" },
      onClick: () => setCompareStyle((s) => s === "side" ? "slider" : "side")
    },
    compareStyle === "side" ? "\u5207\u81F3\u6ED1\u5757" : "\u5207\u81F3\u5E76\u6392"
  ), ["naval", "checker", "light"].map((b) => /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      key: b,
      className: `kcsa-btn ${bgStyle === b ? "kcsa-btn-active" : ""}`,
      style: { padding: "3px 7px", fontSize: 11 },
      onClick: () => setBgStyle(b)
    },
    b === "naval" ? "\u6DF1" : b === "checker" ? "\u683C" : "\u6D45"
  )), !isCompare && /* @__PURE__ */ import_react.default.createElement(import_react.default.Fragment, null, /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      className: "kcsa-btn",
      style: { padding: "3px 7px" },
      onClick: () => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))
    },
    "\u2212"
  ), /* @__PURE__ */ import_react.default.createElement("span", { style: { fontSize: 11, minWidth: 34, textAlign: "center", color: "#cbd5e1" } }, Math.round(zoom * 100), "%"), /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      className: "kcsa-btn",
      style: { padding: "3px 7px" },
      onClick: () => setZoom((z) => Math.min(2.25, Number((z + 0.25).toFixed(2))))
    },
    "+"
  )))), /* @__PURE__ */ import_react.default.createElement("div", { className: `kcsa-cg-canvas kcsa-bg-${bgStyle}` }, singleAsset.fromPoiCache && !isCompare && /* @__PURE__ */ import_react.default.createElement(
    "span",
    {
      className: "kcsa-tag",
      style: {
        position: "absolute",
        top: 10,
        left: 10,
        background: "rgba(16, 185, 129, 0.2)",
        color: "#6ee7b7",
        border: "1px solid rgba(16, 185, 129, 0.4)"
      }
    },
    "\u5DF2\u590D\u7528 poi/\u6D77\u8272\u76F8\u7C3F\u672C\u5730\u7F13\u5B58"
  ), isCompare && baseFullUrl ? compareStyle === "side" ? /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-compare-side" }, /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-compare-box" }, /* @__PURE__ */ import_react.default.createElement(
    "span",
    {
      className: "kcsa-tag kcsa-tag-cg",
      style: { position: "absolute", top: 4, left: 4 }
    },
    "\u5F53\u524D\u9650\u5B9A"
  ), /* @__PURE__ */ import_react.default.createElement(
    "img",
    {
      src: cgMode === "compare_dmg" ? liveDmg.url : liveFull.url,
      alt: "\u9650\u5B9A\u7ACB\u7ED8"
    }
  )), /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-compare-box" }, /* @__PURE__ */ import_react.default.createElement(
    "span",
    {
      className: "kcsa-tag kcsa-tag-stype",
      style: { position: "absolute", top: 4, right: 4 }
    },
    "\u5E38\u9A7B\u57FA\u51C6"
  ), /* @__PURE__ */ import_react.default.createElement(
    "img",
    {
      src: cgMode === "compare_dmg" ? baseDmgUrl : baseFullUrl,
      alt: "\u5E38\u9A7B\u7ACB\u7ED8"
    }
  ))) : /* @__PURE__ */ import_react.default.createElement("div", { style: { width: "100%", height: "100%", minHeight: 0, display: "flex", flexDirection: "column", alignItems: "center" } }, /* @__PURE__ */ import_react.default.createElement("div", { style: { position: "relative", maxWidth: 460, width: "100%", flex: 1, minHeight: 0 } }, /* @__PURE__ */ import_react.default.createElement(
    "img",
    {
      src: cgMode === "compare_dmg" ? baseDmgUrl : baseFullUrl,
      alt: "\u5E38\u9A7B\u7ACB\u7ED8",
      style: { width: "100%", height: "100%", objectFit: "contain" }
    }
  ), /* @__PURE__ */ import_react.default.createElement(
    "div",
    {
      style: {
        position: "absolute",
        inset: 0,
        overflow: "hidden",
        clipPath: `inset(0 ${100 - splitPos}% 0 0)`
      }
    },
    /* @__PURE__ */ import_react.default.createElement(
      "img",
      {
        src: cgMode === "compare_dmg" ? liveDmg.url : liveFull.url,
        alt: "\u9650\u5B9A\u7ACB\u7ED8",
        style: { width: "100%", height: "100%", objectFit: "contain" }
      }
    )
  ), /* @__PURE__ */ import_react.default.createElement(
    "div",
    {
      style: {
        position: "absolute",
        top: 0,
        bottom: 0,
        left: `${splitPos}%`,
        width: 2,
        background: "#fbbf24"
      }
    }
  )), /* @__PURE__ */ import_react.default.createElement(
    "input",
    {
      type: "range",
      min: 0,
      max: 100,
      value: splitPos,
      onChange: (e) => setSplitPos(Number(e.target.value)),
      style: { width: 280, marginTop: 8, flexShrink: 0 }
    }
  )) : /* @__PURE__ */ import_react.default.createElement(
    "img",
    {
      src: singleAsset.url,
      alt: form.zhName,
      style: {
        maxHeight: "100%",
        maxWidth: "100%",
        objectFit: "contain",
        transform: `scale(${zoom})`,
        transition: "transform 0.12s ease"
      }
    }
  )), /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-cg-footer" }, /* @__PURE__ */ import_react.default.createElement("span", null, form.seasonalCg ? `\u66F4\u65B0\uFF1A${form.seasonalCg.lastModifiedDate || "\u672A\u77E5"} \xB7 \u89C6\u89C9\u5DEE\u5F02\uFF1A${form.seasonalCg.dimChanged ? "\u753B\u5E03\u5C3A\u5BF8\u53D8\u5316" : `${(form.seasonalCg.diffRatio * 100).toFixed(1)}%`}` : "\u8BE5\u5F62\u6001\u5F53\u524D\u4E3A\u5E38\u9A7B\u7ACB\u7ED8"), /* @__PURE__ */ import_react.default.createElement("span", null, (_a = form.seasonalCg) != null && _a.liveSize ? `\u4F53\u79EF\uFF1A${(form.seasonalCg.liveSize / 1024).toFixed(1)} KB` : `ID #${form.apiId}`))), /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-voice-pane" }, /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-cg-bar" }, /* @__PURE__ */ import_react.default.createElement("div", { style: { display: "flex", gap: 6 } }, /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      className: `kcsa-btn ${voiceTab === "seasonal" ? "kcsa-btn-active" : ""}`,
      style: { padding: "4px 9px" },
      onClick: () => setVoiceTab("seasonal")
    },
    "\u671F\u95F4\u9650\u5B9A\u8BED\u97F3 (",
    form.seasonalVoices.length,
    ")"
  ), /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      className: `kcsa-btn ${voiceTab === "all" ? "kcsa-btn-active" : ""}`,
      style: { padding: "4px 9px" },
      onClick: () => setVoiceTab("all")
    },
    "\u5168\u90E8\u5E38\u9A7B\u8BED\u97F3"
  )), /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      className: "kcsa-btn kcsa-btn-amber",
      style: { padding: "3px 8px", fontSize: 11 },
      onClick: () => openExternalUrl(jpWikiVoiceUrl)
    },
    "\u65E5Wiki \u5B63\u7BC0\u30DC\u30A4\u30B9 \u2197"
  )), /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-voice-list" }, voiceTab === "seasonal" ? form.seasonalVoices.length > 0 ? /* @__PURE__ */ import_react.default.createElement(import_react.default.Fragment, null, form.seasonalVoices.map((v) => {
    let key = `${form.apiId}:${v.voiceId}`, isThis = (audioState == null ? void 0 : audioState.key) === key, isPlaying = !!(isThis && audioState.isPlaying), vAsset = getFormVoiceAsset(form, v.voiceId, serverId);
    return /* @__PURE__ */ import_react.default.createElement("div", { key, className: `kcsa-voice-card ${isThis ? "playing" : ""}` }, /* @__PURE__ */ import_react.default.createElement("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 } }, /* @__PURE__ */ import_react.default.createElement("div", { style: { display: "flex", alignItems: "center", gap: 8 } }, /* @__PURE__ */ import_react.default.createElement(
      "button",
      {
        className: `kcsa-btn ${isPlaying ? "kcsa-btn-primary" : "kcsa-btn-active"}`,
        style: { borderRadius: "50%", width: 32, height: 32, justifyContent: "center", padding: 0 },
        onClick: () => onTogglePlay(form, v.voiceId, `${form.zhName} \xB7 ${v.slotLabel}`)
      },
      isPlaying ? "\u275A\u275A" : "\u25B6"
    ), /* @__PURE__ */ import_react.default.createElement("div", null, /* @__PURE__ */ import_react.default.createElement("div", { style: { display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" } }, /* @__PURE__ */ import_react.default.createElement("strong", { style: { color: "#fff", fontSize: 13 } }, v.slotLabel), /* @__PURE__ */ import_react.default.createElement("span", { className: `kcsa-tag ${v.isBrandNew ? "kcsa-tag-new" : "kcsa-tag-season"}` }, v.seasonLabel || "\u671F\u95F4\u9650\u5B9A"), vAsset.fromPoiCache && /* @__PURE__ */ import_react.default.createElement("span", { className: "kcsa-tag kcsa-tag-soft", style: { color: "#6ee7b7" } }, "\u672C\u5730\u7F13\u5B58")), /* @__PURE__ */ import_react.default.createElement("div", { style: { fontSize: 11, color: "#94a3b8" } }, "\u66F4\u65B0\uFF1A", v.lastModifiedDate || "\u672A\u77E5", " \xB7 ", (v.liveSize / 1024).toFixed(1), " KB")))), /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-quote-box" }, v.ja || v.zh ? /* @__PURE__ */ import_react.default.createElement(import_react.default.Fragment, null, v.ja && /* @__PURE__ */ import_react.default.createElement("div", { style: { color: "#e2e8f0" } }, v.ja, v.subtitleSource === "jpwiki" && /* @__PURE__ */ import_react.default.createElement("span", { className: "kcsa-tag kcsa-tag-season", style: { marginLeft: 6 } }, "\u65E5Wiki")), v.zh && /* @__PURE__ */ import_react.default.createElement("div", { style: { color: "#bae6fd", marginTop: 4 } }, v.zh)) : /* @__PURE__ */ import_react.default.createElement("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" } }, /* @__PURE__ */ import_react.default.createElement("span", { style: { color: "#94a3b8", fontStyle: "italic" } }, "\u6700\u65B0\u5B9E\u88C5\u539F\u58F0\uFF0C\u6682\u672A\u5339\u914D\u5230\u53F0\u8BCD\uFF0C\u53EF\u76F4\u63A5\u70B9\u51FB\u64AD\u653E\u8BD5\u542C\u3002"), /* @__PURE__ */ import_react.default.createElement(
      "button",
      {
        className: "kcsa-btn kcsa-btn-amber",
        style: { padding: "3px 8px", fontSize: 11 },
        disabled: loadingJpWiki,
        onClick: handleFetchJpWiki
      },
      loadingJpWiki ? "\u62C9\u53D6\u4E2D..." : "\u4ECE\u65E5Wiki\u62C9\u53D6\u53F0\u8BCD"
    ))));
  }), jpWikiEntries && /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-voice-card", style: { borderColor: "rgba(245,158,11,0.4)" } }, /* @__PURE__ */ import_react.default.createElement("div", { style: { fontSize: 12, fontWeight: 700, color: "#fcd34d", marginBottom: 6 } }, "\u65E5Wiki (wikiwiki.jp) \u6700\u65B0\u5B63\u8282\u53F0\u8BCD (", jpWikiEntries.length, " \u6761)"), jpWikiEntries.length === 0 ? /* @__PURE__ */ import_react.default.createElement("div", { style: { fontSize: 11, color: "#94a3b8" } }, "\u65E5Wiki \u6682\u672A\u6536\u5F55\u53F0\u8BCD\u6761\u76EE\u3002") : jpWikiEntries.slice(-8).reverse().map((e, i) => /* @__PURE__ */ import_react.default.createElement("div", { key: i, className: "kcsa-quote-box", style: { marginTop: 5 } }, /* @__PURE__ */ import_react.default.createElement("span", { className: "kcsa-tag kcsa-tag-season", style: { marginRight: 6 } }, e.season), /* @__PURE__ */ import_react.default.createElement("span", null, e.ja))))) : /* @__PURE__ */ import_react.default.createElement("div", { style: { textAlign: "center", padding: "32px 12px", color: "#94a3b8" } }, /* @__PURE__ */ import_react.default.createElement("div", { style: { fontWeight: 600, color: "#cbd5e1" } }, "\u300C", form.zhName, "\u300D\u5F53\u524D\u65E0\u671F\u95F4\u9650\u5B9A\u8BED\u97F3"), /* @__PURE__ */ import_react.default.createElement("div", { style: { fontSize: 11, marginTop: 4 } }, "\u8BE5\u5F62\u6001\u76EE\u524D\u4EC5\u5B9E\u88C5\u671F\u95F4\u9650\u5B9A\u7ACB\u7ED8\u3002")) : /* @__PURE__ */ import_react.default.createElement(import_react.default.Fragment, null, (stdSubs == null ? void 0 : stdSubs.sourceLabel) && /* @__PURE__ */ import_react.default.createElement("div", { style: { fontSize: 11, color: "#6ee7b7" } }, "\u5B57\u5E55\u6765\u6E90\uFF1A", stdSubs.sourceLabel), STANDARD_VOICE_SLOTS.filter((s) => !s.requiresIdleFlag || (form.voiceFlag & 1) !== 0).map((slot) => {
    var _a2, _b;
    let key = `${form.apiId}:${slot.id}`, isThis = (audioState == null ? void 0 : audioState.key) === key, isPlaying = !!(isThis && audioState.isPlaying), active = seasonalByVoiceId.get(slot.id), ja = (active == null ? void 0 : active.ja) || ((_a2 = stdSubs == null ? void 0 : stdSubs.jp) == null ? void 0 : _a2[String(slot.id)]) || "", zh = (active == null ? void 0 : active.zh) || ((_b = stdSubs == null ? void 0 : stdSubs.zh) == null ? void 0 : _b[String(slot.id)]) || "";
    return /* @__PURE__ */ import_react.default.createElement("div", { key: slot.id, className: `kcsa-voice-card ${isThis ? "playing" : ""}`, style: { padding: "7px 10px" } }, /* @__PURE__ */ import_react.default.createElement("div", { style: { display: "flex", alignItems: "center", gap: 8 } }, /* @__PURE__ */ import_react.default.createElement(
      "button",
      {
        className: `kcsa-btn ${isPlaying ? "kcsa-btn-primary" : ""}`,
        style: { borderRadius: "50%", width: 26, height: 26, justifyContent: "center", padding: 0, fontSize: 11 },
        onClick: () => onTogglePlay(form, slot.id, `${form.zhName} \xB7 ${slot.label}`)
      },
      isPlaying ? "\u275A\u275A" : "\u25B6"
    ), /* @__PURE__ */ import_react.default.createElement("strong", { style: { fontSize: 12, color: "#e2e8f0" } }, slot.label), active && /* @__PURE__ */ import_react.default.createElement("span", { className: "kcsa-tag kcsa-tag-cg" }, "\u9650\u5B9A\u4E2D \xB7 ", active.seasonLabel)), (ja || zh) && /* @__PURE__ */ import_react.default.createElement("div", { style: { marginTop: 5, paddingLeft: 34, fontSize: 11, color: "#cbd5e1" } }, ja && /* @__PURE__ */ import_react.default.createElement("div", null, ja), zh && /* @__PURE__ */ import_react.default.createElement("div", { style: { color: "#94a3b8" } }, zh)));
  })))))));
}
function SeasonalAlbumView() {
  let [serverId, setServerId] = (0, import_react.useState)("poi"), [bg, setBg] = (0, import_react.useState)(() => getBgState()), [showShareModal, setShowShareModal] = (0, import_react.useState)(!1), [shareInfo, setShareInfo] = (0, import_react.useState)(() => getResourceSharingSummary()), scanData = bg.data, scanning = bg.scanning, progress = bg.progress, error = bg.error, autoScan = bg.autoScan, [contentFilter, setContentFilter] = (0, import_react.useState)("all"), [shipGroup, setShipGroup] = (0, import_react.useState)("all"), [waveDate, setWaveDate] = (0, import_react.useState)("all"), [query, setQuery] = (0, import_react.useState)(""), [sortMode, setSortMode] = (0, import_react.useState)("latest"), [layout, setLayout] = (0, import_react.useState)("grid"), [selectedRootId, setSelectedRootId] = (0, import_react.useState)(null), audioRef = (0, import_react.useRef)(null), [audioState, setAudioState] = (0, import_react.useState)(null), [audioLabel, setAudioLabel] = (0, import_react.useState)("");
  (0, import_react.useEffect)(() => {
    let audio = new Audio();
    audioRef.current = audio;
    let onUpdate = () => {
      setAudioState(
        (prev) => prev ? {
          ...prev,
          progress: audio.duration ? audio.currentTime / audio.duration : 0
        } : null
      );
    }, onPause = () => setAudioState((p) => p ? { ...p, isPlaying: !1 } : null), onPlay = () => setAudioState((p) => p ? { ...p, isPlaying: !0 } : null), onEnded = () => setAudioState((p) => p ? { ...p, isPlaying: !1, progress: 1 } : null);
    return audio.addEventListener("timeupdate", onUpdate), audio.addEventListener("pause", onPause), audio.addEventListener("play", onPlay), audio.addEventListener("ended", onEnded), () => {
      audio.pause(), audio.removeEventListener("timeupdate", onUpdate), audio.removeEventListener("pause", onPause), audio.removeEventListener("play", onPlay), audio.removeEventListener("ended", onEnded);
    };
  }, []), (0, import_react.useEffect)(() => {
    setBg(getBgState());
    let unsub = subscribeBgState((next) => {
      setBg(next), !next.scanning && next.data && setShareInfo(getResourceSharingSummary());
    });
    return maybeAutoScan({ fromStart2Event: !1 }), unsub;
  }, []);
  let handleTogglePlay = (0, import_react.useCallback)(
    (form, voiceId, label) => {
      let audio = audioRef.current;
      if (!audio) return;
      let key = `${form.apiId}:${voiceId}`;
      if ((audioState == null ? void 0 : audioState.key) === key) {
        audio.paused ? (audio.volume = getPoiVolume(), audio.play().catch(() => {
        })) : audio.pause();
        return;
      }
      let asset = getFormVoiceAsset(form, voiceId, serverId);
      audio.src = asset.url, audio.volume = getPoiVolume(), setAudioLabel(`${label}${asset.fromPoiCache ? " (\u672C\u5730\u7F13\u5B58)" : ""}`), setAudioState({ key, isPlaying: !0, progress: 0 }), audio.play().catch(() => {
        setAudioState((p) => p ? { ...p, isPlaying: !1 } : null);
      });
    },
    [audioState == null ? void 0 : audioState.key, serverId]
  ), handleScan = (0, import_react.useCallback)(
    (forceWiki = !1) => {
      var _a;
      scanning || triggerScan({
        serverHostOverride: ((_a = GAME_SERVERS.find((s) => s.id === serverId)) == null ? void 0 : _a.host) || "",
        forceWiki,
        reason: "\u624B\u52A8\u540C\u6B65"
      }).then(() => {
        setWaveDate("all"), setShareInfo(getResourceSharingSummary());
      }).catch(() => {
      });
    },
    [scanning, serverId]
  ), filtered = (0, import_react.useMemo)(() => {
    if (!scanData) return [];
    let q = query.trim().toLowerCase(), sorted = [...scanData.characters.filter((c) => {
      if (contentFilter === "cg" && !c.hasSeasonalCg || contentFilter === "voice" && !c.hasSeasonalVoice || contentFilter === "both" && !(c.hasSeasonalCg && c.hasSeasonalVoice) || shipGroup !== "all" && c.stypeGroup !== shipGroup) return !1;
      if (waveDate !== "all") {
        let mCg = c.forms.some((f) => {
          var _a;
          return ((_a = f.seasonalCg) == null ? void 0 : _a.lastModifiedDate) === waveDate;
        }), mV = c.primaryVoices.some((v) => v.lastModifiedDate === waveDate);
        if (contentFilter === "cg" && !mCg) return !1;
        if (contentFilter === "voice" && !mV) return !1;
        if (!mCg && !mV) return !1;
      }
      return !(q && ![
        c.zhName,
        c.jpName,
        c.yomi,
        c.enName,
        c.stypeName,
        ...c.forms.map((f) => `${f.zhName} ${f.jpName} ${f.apiId}`),
        ...c.seasonTags
      ].join(" ").toLowerCase().includes(q));
    })];
    return sortMode === "sortno" ? sorted.sort((a, b) => a.sortNo - b.sortNo) : sortMode === "voices" ? sorted.sort((a, b) => b.voiceCount - a.voiceCount || a.sortNo - b.sortNo) : sorted.sort((a, b) => {
      let dA = contentFilter === "cg" ? a.latestCgDate : contentFilter === "voice" ? a.latestVoiceDate : a.latestDate, dB = contentFilter === "cg" ? b.latestCgDate : contentFilter === "voice" ? b.latestVoiceDate : b.latestDate;
      return dA !== dB ? dB.localeCompare(dA) : (b.hasSeasonalCg ? 2 : 0) + (b.hasSeasonalVoice ? 1 : 0) - ((a.hasSeasonalCg ? 2 : 0) + (a.hasSeasonalVoice ? 1 : 0)) || a.sortNo - b.sortNo;
    }), sorted;
  }, [scanData, contentFilter, shipGroup, waveDate, query, sortMode]), selectedIndex = selectedRootId == null ? -1 : filtered.findIndex((c) => c.rootId === selectedRootId), selectedChar = selectedIndex >= 0 ? filtered[selectedIndex] : (scanData == null ? void 0 : scanData.characters.find((c) => c.rootId === selectedRootId)) || null, progressPct = (0, import_react.useMemo)(() => {
    if (!progress) return 0;
    let weights = {
      metadata: [0, 15],
      "metadata-voices": [10, 25],
      "cg-head": [25, 50],
      "cg-pixel": [50, 68],
      "voice-head": [68, 90],
      "enrich-quotes": [90, 99],
      done: [100, 100]
    }, [s, e] = weights[progress.stage] || [10, 90], frac = progress.total > 0 ? Math.min(1, progress.current / progress.total) : 0;
    return Math.round(s + (e - s) * frac);
  }, [progress]);
  return /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-root" }, /* @__PURE__ */ import_react.default.createElement("style", { id: "poi-plugin-seasonal-album-style" }, SCOPED_CSS), /* @__PURE__ */ import_react.default.createElement("header", { className: "kcsa-header" }, /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-header-row" }, /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-brand" }, /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-logo" }, "\u2693"), /* @__PURE__ */ import_react.default.createElement("div", null, /* @__PURE__ */ import_react.default.createElement("h1", { className: "kcsa-title" }, "\u6D77\u8272\u9650\u5B9A\u56FE\u9274 (poi \u63D2\u4EF6\u7248)"), /* @__PURE__ */ import_react.default.createElement("p", { className: "kcsa-subtitle" }, "\u81EA\u52A8\u5254\u9664\u5DF2\u4E0B\u7EBF\u7ACB\u7ED8 \xB7 \u4E0E poi / \u6D77\u8272\u76F8\u7C3F\u5171\u4EAB\u672C\u5730\u7F13\u5B58 \xB7 \u81EA\u8EAB\u4EC5\u5360 ", shareInfo.ownDiskKB, " KB"))), /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-actions" }, /* @__PURE__ */ import_react.default.createElement(
    "select",
    {
      className: "kcsa-select",
      value: serverId,
      disabled: scanning,
      onChange: (e) => setServerId(e.target.value)
    },
    GAME_SERVERS.map((s) => /* @__PURE__ */ import_react.default.createElement("option", { key: s.id, value: s.id }, s.name))
  ), /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      className: `kcsa-btn ${autoScan ? "kcsa-btn-active" : ""}`,
      onClick: () => setAutoScanEnabled(!autoScan),
      title: "\u5F00\u542F\u540E\uFF1Apoi \u542F\u52A8\u3001\u6E38\u620F\u7EF4\u62A4\u66F4\u65B0(api_start2)\u6216\u8D85\u8FC76\u5C0F\u65F6\u5C06\u81EA\u52A8\u5728\u540E\u53F0\u9759\u9ED8\u626B\u63CF\uFF0C\u6253\u5F00\u7A97\u53E3\u5373\u7528"
    },
    "\u540E\u53F0\u81EA\u52A8\uFF1A",
    autoScan ? "\u5F00" : "\u5173"
  ), /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      className: "kcsa-btn kcsa-btn-emerald",
      onClick: () => {
        setShareInfo(getResourceSharingSummary()), setShowShareModal(!0);
      }
    },
    "\u5171\u4EAB\u72B6\u6001 (",
    shareInfo.ownDiskKB,
    " KB)"
  ), /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      className: "kcsa-btn kcsa-btn-primary",
      disabled: scanning,
      onClick: () => handleScan(!0)
    },
    scanning ? "\u540E\u53F0\u626B\u63CF\u4E2D..." : "\u7ACB\u5373\u540C\u6B65"
  ))), scanning && progress && /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-progress-wrap" }, /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-progress-head" }, /* @__PURE__ */ import_react.default.createElement("span", null, progress.message), /* @__PURE__ */ import_react.default.createElement("span", null, progressPct, "%")), /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-progress-track" }, /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-progress-fill", style: { width: `${progressPct}%` } })))), /* @__PURE__ */ import_react.default.createElement("main", { className: "kcsa-main" }, error && /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-banner kcsa-banner-err" }, /* @__PURE__ */ import_react.default.createElement("span", null, error), /* @__PURE__ */ import_react.default.createElement("button", { className: "kcsa-btn", onClick: () => clearBgError() }, "\u2715")), !scanData && scanning && /* @__PURE__ */ import_react.default.createElement("div", { style: { textAlign: "center", padding: "56px 20px", maxWidth: 520, margin: "0 auto" } }, /* @__PURE__ */ import_react.default.createElement("h2", { style: { color: "#fff", fontSize: 17, marginBottom: 8 } }, "\u6B63\u5728\u540E\u53F0\u81EA\u52A8\u6784\u5EFA\u9996\u6B21\u9650\u5B9A\u56FE\u9274..."), /* @__PURE__ */ import_react.default.createElement("p", { style: { color: "#94a3b8", fontSize: 13 } }, (progress == null ? void 0 : progress.message) || "\u6B63\u5728\u8FDE\u63A5\u8230C\u8D44\u6E90\u670D\u4E0E\u5E38\u9A7B\u57FA\u51C6\u5E93..."), /* @__PURE__ */ import_react.default.createElement("p", { style: { color: "#64748b", fontSize: 11, marginTop: 10 } }, "\u4F60\u53EF\u4EE5\u5148\u5173\u95ED\u672C\u7A97\u53E3\u53BB\u73A9\u6E38\u620F\uFF0C\u626B\u63CF\u4F1A\u5728 poi \u540E\u53F0\u7EE7\u7EED\u9759\u9ED8\u5B8C\u6210\uFF0C\u4E4B\u540E\u968F\u65F6\u6253\u5F00\u5373\u7528\uFF01")), !scanData && !scanning && /* @__PURE__ */ import_react.default.createElement("div", { style: { textAlign: "center", padding: "56px 20px", maxWidth: 520, margin: "0 auto" } }, /* @__PURE__ */ import_react.default.createElement("h2", { style: { color: "#fff", fontSize: 18, marginBottom: 8 } }, "\u6B22\u8FCE\u4F7F\u7528\u6D77\u8272\u9650\u5B9A\u56FE\u9274 poi \u63D2\u4EF6\u7248"), /* @__PURE__ */ import_react.default.createElement("p", { style: { color: "#94a3b8", fontSize: 13, marginBottom: 18 } }, "\u5F53\u524D\u5DF2\u5173\u95ED\u201C\u540E\u53F0\u81EA\u52A8\u626B\u63CF\u201D\u3002\u70B9\u51FB\u4E0B\u65B9\u53EF\u7ACB\u5373\u624B\u52A8\u626B\u63CF\uFF0C\u6216\u70B9\u53F3\u4E0A\u89D2\u91CD\u65B0\u5F00\u542F\u300C\u540E\u53F0\u81EA\u52A8\u300D\u5B9E\u73B0\u6253\u5F00\u5373\u7528\uFF1A"), /* @__PURE__ */ import_react.default.createElement("button", { className: "kcsa-btn kcsa-btn-primary", style: { padding: "9px 22px", fontSize: 13 }, onClick: () => handleScan(!1) }, "\u7ACB\u5373\u626B\u63CF\u5F53\u524D\u671F\u95F4\u9650\u5B9A\u5B9E\u88C5")), scanData && /* @__PURE__ */ import_react.default.createElement(import_react.default.Fragment, null, /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-stats" }, /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      className: `kcsa-stat-card ${contentFilter === "all" ? "active" : ""}`,
      onClick: () => setContentFilter("all")
    },
    /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-stat-label" }, "\u5F53\u524D\u671F\u95F4\u9650\u5B9A\u8230\u5A18"),
    /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-stat-num" }, scanData.stats.activeCharacters, /* @__PURE__ */ import_react.default.createElement("span", { className: "kcsa-stat-sub" }, "\u4F4D"))
  ), /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      className: `kcsa-stat-card ${contentFilter === "cg" ? "active-amber" : ""}`,
      onClick: () => setContentFilter("cg")
    },
    /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-stat-label" }, "\u5B9E\u88C5\u671F\u95F4\u9650\u5B9A\u7ACB\u7ED8"),
    /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-stat-num", style: { color: "#fcd34d" } }, scanData.stats.cgCharacters, /* @__PURE__ */ import_react.default.createElement("span", { className: "kcsa-stat-sub" }, "\u4F4D (", scanData.stats.cgForms, "\u5F62\u6001)"))
  ), /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      className: `kcsa-stat-card ${contentFilter === "voice" ? "active" : ""}`,
      onClick: () => setContentFilter("voice")
    },
    /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-stat-label" }, "\u5B9E\u88C5\u671F\u95F4\u9650\u5B9A\u8BED\u97F3"),
    /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-stat-num", style: { color: "#7dd3fc" } }, scanData.stats.voiceCharacters, /* @__PURE__ */ import_react.default.createElement("span", { className: "kcsa-stat-sub" }, "\u4F4D (", scanData.stats.uniqueVoices, "\u6761)"))
  ), /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      className: `kcsa-stat-card ${contentFilter === "both" ? "active" : ""}`,
      onClick: () => setContentFilter("both")
    },
    /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-stat-label" }, "\u7ACB\u7ED8 + \u8BED\u97F3\u53CC\u9650\u5B9A"),
    /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-stat-num", style: { color: "#fda4af" } }, scanData.stats.bothCharacters, /* @__PURE__ */ import_react.default.createElement("span", { className: "kcsa-stat-sub" }, "\u4F4D"))
  )), /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-toolbar" }, /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-toolbar-row" }, /* @__PURE__ */ import_react.default.createElement(
    "input",
    {
      className: "kcsa-input kcsa-search",
      type: "text",
      value: query,
      onChange: (e) => setQuery(e.target.value),
      placeholder: "\u641C\u7D22\u8230\u540D\uFF08\u4E2D/\u65E5/\u5047\u540D/\u82F1\u6587\uFF09\u3001\u5B63\u8282\u6807\u7B7E\u6216 ID..."
    }
  ), /* @__PURE__ */ import_react.default.createElement("select", { className: "kcsa-select", value: waveDate, onChange: (e) => setWaveDate(e.target.value) }, /* @__PURE__ */ import_react.default.createElement("option", { value: "all" }, "\u5168\u90E8\u4E0A\u7EBF\u6CE2\u6B21 (", scanData.stats.activeCharacters, "\u4F4D)"), scanData.updateWaves.slice(0, 12).map((w, i) => /* @__PURE__ */ import_react.default.createElement("option", { key: w.date, value: w.date }, w.date, " ", i === 0 ? "\xB7 \u6700\u65B0 " : "", "(", w.count, "\u4F4D)"))), /* @__PURE__ */ import_react.default.createElement("select", { className: "kcsa-select", value: sortMode, onChange: (e) => setSortMode(e.target.value) }, /* @__PURE__ */ import_react.default.createElement("option", { value: "latest" }, "\u6309\u6700\u8FD1\u5B9E\u88C5\u6392\u5E8F"), /* @__PURE__ */ import_react.default.createElement("option", { value: "sortno" }, "\u6309\u56FE\u9274\u7F16\u53F7\u6392\u5E8F"), /* @__PURE__ */ import_react.default.createElement("option", { value: "voices" }, "\u6309\u9650\u5B9A\u8BED\u97F3\u6570\u6392\u5E8F")), /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      className: `kcsa-btn ${layout === "grid" ? "kcsa-btn-active" : ""}`,
      onClick: () => setLayout("grid")
    },
    "\u76F8\u7C3F"
  ), /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      className: `kcsa-btn ${layout === "compact" ? "kcsa-btn-active" : ""}`,
      onClick: () => setLayout("compact")
    },
    "\u5217\u8868"
  )), /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-toolbar-row", style: { justifyContent: "space-between" } }, /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-pills" }, SHIP_GROUP_FILTERS.map((gf) => /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      key: gf.id,
      className: `kcsa-pill ${shipGroup === gf.id ? "active" : ""}`,
      onClick: () => setShipGroup(gf.id)
    },
    gf.label
  ))), /* @__PURE__ */ import_react.default.createElement("span", { style: { fontSize: 11, color: "#64748b" } }, "\u663E\u793A ", filtered.length, " \u4F4D \xB7 \u4E3B\u6570\u636E\uFF1A", scanData.masterSource || "\u5DF2\u540C\u6B65"))), layout === "grid" ? /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-grid" }, filtered.map((c) => {
    let previewForm = c.forms.find((f) => f.apiId === c.previewFormApiId) || c.forms[0], cgAsset = getFormCgAsset(previewForm, "full", !1, serverId), firstVoice = c.primaryVoices[0], firstVoiceForm = firstVoice && c.forms.find((f) => f.apiId === firstVoice.formApiId) || previewForm, fvKey = firstVoice ? `${firstVoiceForm.apiId}:${firstVoice.voiceId}` : "", isPlaying = !!(firstVoice && (audioState == null ? void 0 : audioState.key) === fvKey && audioState.isPlaying), isLatest = !!(scanData.stats.latestWaveDate && c.latestDate === scanData.stats.latestWaveDate);
    return /* @__PURE__ */ import_react.default.createElement("div", { key: c.rootId, className: "kcsa-card", onClick: () => setSelectedRootId(c.rootId) }, /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-portrait" }, /* @__PURE__ */ import_react.default.createElement("img", { src: cgAsset.url, alt: c.zhName, loading: "lazy" }), /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-badge-tl" }, c.hasSeasonalCg && /* @__PURE__ */ import_react.default.createElement("span", { className: "kcsa-tag kcsa-tag-cg" }, "\u9650\u5B9A\u7ACB\u7ED8", c.cgFormCount > 1 ? `\xD7${c.cgFormCount}` : ""), c.hasSeasonalVoice && /* @__PURE__ */ import_react.default.createElement("span", { className: "kcsa-tag kcsa-tag-voice" }, "\u8BED\u97F3\xD7", c.voiceCount)), /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-badge-tr" }, isLatest && /* @__PURE__ */ import_react.default.createElement("span", { className: "kcsa-tag kcsa-tag-new" }, "\u6700\u65B0"), /* @__PURE__ */ import_react.default.createElement("span", { className: "kcsa-tag kcsa-tag-stype" }, c.stypeShort)), firstVoice && /* @__PURE__ */ import_react.default.createElement(
      "button",
      {
        className: `kcsa-play-fab ${isPlaying ? "playing" : ""}`,
        onClick: (e) => {
          e.stopPropagation(), handleTogglePlay(firstVoiceForm, firstVoice.voiceId, `${c.zhName} \xB7 ${firstVoice.slotLabel}`);
        },
        title: `\u5FEB\u901F\u8BD5\u542C\uFF1A${firstVoice.slotLabel}`
      },
      isPlaying ? "\u275A\u275A" : "\u25B6"
    )), /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-card-body" }, /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-card-name-row" }, /* @__PURE__ */ import_react.default.createElement("span", { className: "kcsa-card-name" }, c.zhName), /* @__PURE__ */ import_react.default.createElement("span", { className: "kcsa-card-date" }, c.latestDate)), /* @__PURE__ */ import_react.default.createElement("div", { style: { fontSize: 11, color: "#94a3b8" } }, c.jpName !== c.zhName ? `${c.jpName} \xB7 ` : "", c.stypeName, c.forms.length > 1 ? ` \xB7 ${c.forms.length}\u5F62\u6001` : ""), /* @__PURE__ */ import_react.default.createElement("div", { style: { display: "flex", flexWrap: "wrap", gap: 4, marginTop: 2 } }, c.primaryVoices.slice(0, 3).map((v) => /* @__PURE__ */ import_react.default.createElement("span", { key: `${v.voiceId}-${v.liveSize}`, className: "kcsa-tag kcsa-tag-soft" }, v.slotShort)), c.seasonTags[0] && /* @__PURE__ */ import_react.default.createElement("span", { className: "kcsa-tag kcsa-tag-season" }, c.seasonTags[0]))));
  })) : /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-compact-grid" }, filtered.map((c) => {
    let previewForm = c.forms.find((f) => f.apiId === c.previewFormApiId) || c.forms[0], thumb = getFormCgAsset(previewForm, c.hasSeasonalCg ? "full" : "card", !1, serverId);
    return /* @__PURE__ */ import_react.default.createElement("div", { key: c.rootId, className: "kcsa-compact-row", onClick: () => setSelectedRootId(c.rootId) }, /* @__PURE__ */ import_react.default.createElement("div", { style: { display: "flex", alignItems: "center", gap: 9, minWidth: 0 } }, /* @__PURE__ */ import_react.default.createElement("img", { className: "kcsa-compact-thumb", src: thumb.url, alt: c.zhName, loading: "lazy" }), /* @__PURE__ */ import_react.default.createElement("div", { style: { minWidth: 0 } }, /* @__PURE__ */ import_react.default.createElement("div", { style: { fontWeight: 700, color: "#fff" } }, c.zhName, " ", /* @__PURE__ */ import_react.default.createElement("span", { style: { fontSize: 11, color: "#64748b" } }, c.stypeShort)), /* @__PURE__ */ import_react.default.createElement("div", { style: { fontSize: 11, color: "#94a3b8" } }, c.seasonTags[0] || c.latestDate))), /* @__PURE__ */ import_react.default.createElement("div", { style: { display: "flex", gap: 4, flexShrink: 0 } }, c.hasSeasonalCg && /* @__PURE__ */ import_react.default.createElement("span", { className: "kcsa-tag kcsa-tag-cg" }, "\u7ACB\u7ED8"), c.hasSeasonalVoice && /* @__PURE__ */ import_react.default.createElement("span", { className: "kcsa-tag kcsa-tag-voice" }, "\u8BED\u97F3\xD7", c.voiceCount)));
  })))), audioState && /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-mini-player" }, /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      className: "kcsa-btn kcsa-btn-primary",
      style: { borderRadius: "50%", width: 30, height: 30, justifyContent: "center", padding: 0 },
      onClick: () => {
        let a = audioRef.current;
        a && (a.paused ? a.play().catch(() => {
        }) : a.pause());
      }
    },
    audioState.isPlaying ? "\u275A\u275A" : "\u25B6"
  ), /* @__PURE__ */ import_react.default.createElement("div", { style: { minWidth: 140, maxWidth: 230 } }, /* @__PURE__ */ import_react.default.createElement("div", { style: { fontSize: 12, color: "#fff", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } }, audioLabel), /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-progress-track", style: { marginTop: 4 } }, /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-progress-fill", style: { width: `${Math.round(audioState.progress * 100)}%` } }))), /* @__PURE__ */ import_react.default.createElement(
    "button",
    {
      className: "kcsa-btn",
      style: { padding: "2px 7px" },
      onClick: () => {
        var _a;
        (_a = audioRef.current) == null || _a.pause(), setAudioState(null);
      }
    },
    "\u2715"
  )), selectedChar && /* @__PURE__ */ import_react.default.createElement(
    ShipDetailModal,
    {
      character: selectedChar,
      serverId,
      audioState,
      onTogglePlay: handleTogglePlay,
      onClose: () => setSelectedRootId(null),
      onPrev: selectedIndex > 0 ? () => setSelectedRootId(filtered[selectedIndex - 1].rootId) : void 0,
      onNext: selectedIndex >= 0 && selectedIndex < filtered.length - 1 ? () => setSelectedRootId(filtered[selectedIndex + 1].rootId) : void 0
    }
  ), showShareModal && /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-modal-backdrop", onClick: () => setShowShareModal(!1) }, /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-modal kcsa-modal-sm", style: { maxWidth: 560 }, onClick: (e) => e.stopPropagation() }, /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-modal-head" }, /* @__PURE__ */ import_react.default.createElement("strong", { style: { color: "#fff" } }, "\u4E0E poi / \u6D77\u8272\u76F8\u7C3F\u8D44\u6E90\u5171\u4EAB\u72B6\u6001\uFF08\u96F6\u91CD\u590D\u5360\u7528\uFF09"), /* @__PURE__ */ import_react.default.createElement("button", { className: "kcsa-btn", onClick: () => setShowShareModal(!1) }, "\u2715")), /* @__PURE__ */ import_react.default.createElement("div", { style: { padding: 16, display: "flex", flexDirection: "column", gap: 10, fontSize: 12 } }, /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-voice-card" }, /* @__PURE__ */ import_react.default.createElement("strong", { style: { color: "#6ee7b7" } }, "1. \u6E38\u620F\u7ACB\u7ED8\u4E0E\u8BED\u97F3\u7F13\u5B58\uFF08\u4E0E\u6D77\u8272\u76F8\u7C3F 100% \u5171\u7528\uFF09"), /* @__PURE__ */ import_react.default.createElement("div", { style: { color: "#cbd5e1", marginTop: 4 } }, "\u8DEF\u5F84\uFF1A", /* @__PURE__ */ import_react.default.createElement("code", null, shareInfo.poiCacheDir)), /* @__PURE__ */ import_react.default.createElement("div", { style: { color: "#94a3b8", marginTop: 2 } }, "\u72B6\u6001\uFF1A", shareInfo.kancolleCacheExists ? "\u2705 \u5DF2\u68C0\u6D4B\u5230\u7F13\u5B58\u76EE\u5F55\uFF0C\u4F18\u5148\u76F4\u8BFB\u672C\u5730 file:// \u53CA .hack \u9B54\u6539\u6587\u4EF6\uFF0C\u4E0D\u91CD\u590D\u4E0B\u8F7D" : "\u23F3 \u672A\u53D1\u73B0\u672C\u5730\u7F13\u5B58\u6587\u4EF6\uFF0C\u5C06\u6309\u9700\u76F4\u8FDE\u6E38\u620F\u670D\u52A1\u5668\uFF0C\u7EDD\u4E0D\u91CD\u590D\u5199\u76D8")), /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-voice-card" }, /* @__PURE__ */ import_react.default.createElement("strong", { style: { color: "#7dd3fc" } }, "2. \u6E38\u620F\u4E3B\u6570\u636E (start2)"), /* @__PURE__ */ import_react.default.createElement("div", { style: { color: "#cbd5e1", marginTop: 4 } }, "\u5F53\u524D\u6765\u6E90\uFF1A", shareInfo.masterSource)), /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-voice-card" }, /* @__PURE__ */ import_react.default.createElement("strong", { style: { color: "#fcd34d" } }, "3. \u5B57\u5E55\u5E93\u4E0E\u6D77\u8272\u76F8\u7C3F\u8054\u52A8"), /* @__PURE__ */ import_react.default.createElement("div", { style: { color: "#cbd5e1", marginTop: 4 } }, "\u5B57\u5E55\u5E93\uFF1A", shareInfo.subtitleShared ? "\u2705 " : "\u2139 ", shareInfo.subtitleSource), /* @__PURE__ */ import_react.default.createElement("div", { style: { color: "#cbd5e1", marginTop: 4 } }, "\u6D77\u8272\u76F8\u7C3F IPC\uFF1A", shareInfo.navyAlbumIpc ? "\u2705 \u5DF2\u68C0\u6D4B\u5230\u6D77\u8272\u76F8\u7C3F\uFF0C\u8BE6\u60C5\u9875\u652F\u6301\u4E00\u952E\u8DF3\u8F6C" : "\u672A\u68C0\u6D4B\u5230\u6D77\u8272\u76F8\u7C3F\u8FD0\u884C\uFF08\u72EC\u7ACB\u53EF\u7528\uFF09")), /* @__PURE__ */ import_react.default.createElement("div", { className: "kcsa-voice-card" }, /* @__PURE__ */ import_react.default.createElement("strong", { style: { color: "#e2e8f0" } }, "4. \u672C\u63D2\u4EF6\u81EA\u8EAB\u8F7B\u91CF\u7F13\u5B58\u5360\u7528"), /* @__PURE__ */ import_react.default.createElement("div", { style: { color: "#94a3b8", marginTop: 4 } }, "\u4EC5\u4FDD\u5B58\u7D27\u51D1 JSON \u6307\u7EB9\u7D22\u5F15\uFF08\u65E0\u4EFB\u4F55 PNG/MP3 \u526F\u672C\uFF09\uFF1A", /* @__PURE__ */ import_react.default.createElement("strong", { style: { color: "#6ee7b7" } }, shareInfo.ownDiskKB, " KB"), /* @__PURE__ */ import_react.default.createElement("br", null), "\u76EE\u5F55\uFF1A", /* @__PURE__ */ import_react.default.createElement("code", null, shareInfo.ownCacheDir)))))));
}

// src/index.jsx
var reactClass = SeasonalAlbumView, windowMode = !0, windowOptions = {
  width: 1120,
  height: 760,
  minWidth: 760,
  minHeight: 540
};
function handleGameResponse(e) {
  var _a;
  ((_a = e == null ? void 0 : e.detail) == null ? void 0 : _a.path) === "/kcsapi/api_start2/getData" && notifyStart2Updated();
}
function pluginDidLoad() {
  typeof window < "u" && window.addEventListener && window.addEventListener("game.response", handleGameResponse), startBackgroundScheduler();
}
function pluginWillUnload() {
  stopBackgroundScheduler(), typeof window < "u" && window.removeEventListener && window.removeEventListener("game.response", handleGameResponse);
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  pluginDidLoad,
  pluginWillUnload,
  reactClass,
  windowMode,
  windowOptions
});
