// 网易云音乐 播放音源聚合替换（只用「网易云 wy」音源，来源：lx-music-source 的 17 个音源脚本）
// 已实现并实测可用的 5 个逻辑音源（插件设置里可逐个开关）：
//   ① helloworld  nianxinxz 网易云直链（8 档全）+ 103.79（320k 兜底）
//   ② kxwa        yy.kxwa.top（8 档全，超清母带是真母带文件；原 Fish/XingHai 同后端，合并为 1 个音源只发 1 次请求）
//   ③ hyw         23.254.145.153（最高 320k，返回 actualQuality 可判真实档位）
//   ④ qingliang   metings.qjqq.cn（最高 320k，POST，返回 data.level 可判真实档位）
//   ⑤ official    网易云官方 player/url 接口（xinglan / jiexiang 的兜底，仅免费歌，最高 320k）
// 其余 11 个音源脚本的接口实测已失效（404/522/超时/无 url），未纳入。
// 逻辑：
//   - 读取插件 [Argument]：quality（音质档位）、src_helloworld/src_fish/src_xinghai（合并为 kxwa 开关）/src_hyw/src_qingliang/src_official（音源开关）、notify（解析结果通知）
//   - 档位优先：从选定档位开始，在所有已启用音源里找同档；同档全失败逐级降档直到标准；全失败保留原响应
//   - 同档内按动态响应排位 + 对冲：第一源超过 900ms 未回且下一源健康时并行发出下一源，谁先回有效结果用谁（正常 ~0.4s 不会触发对冲）
//   - 每个请求超时都会被「单首歌 8s 总预算」截断；云盘歌/5 分钟内解析过的结果 0 请求直接返回
//   - 同档内按动态响应排位尝试：每个音源累计成功耗时 EWMA 与连续网络故障次数，分数低的先试；统计存 $persistentStore("ncm_src_stat")
//   - 音源只回了更低档位（如向 hyw 要无损只回 320k mp3）时不算当前档位成功，缓存起来等降档到该档再用
var AES_KEY = "e82ckenh8dichen8";

// 8 个音质档位（rank 越大越好）
var TIERS = [
  { name: "超清母带", key: "jymaster", rank: 8, level: "jymaster", br: 3000000, nian: "jymaster", kxwa: "master", hyw: "flac", metings: "lossless", official: 999000 },
  { name: "沉浸环绕声", key: "sky", rank: 7, level: "sky", br: 2500000, nian: "sky", kxwa: "sky", hyw: "flac", metings: "lossless", official: 999000 },
  { name: "臻音全景声", key: "vivid", rank: 6, level: "vivid", br: 2500000, nian: "vivid", kxwa: "vivid", hyw: "flac", metings: "lossless", official: 999000 },
  { name: "高清臻音", key: "jyeffect", rank: 5, level: "jyeffect", br: 2000000, nian: "jyeffect", kxwa: "jyeffect", hyw: "flac", metings: "lossless", official: 999000 },
  { name: "高解析度无损", key: "hires", rank: 4, level: "hires", br: 1500000, nian: "hires", kxwa: "hires", hyw: "flac", metings: "lossless", official: 999000 },
  { name: "无损", key: "flac", rank: 3, level: "lossless", br: 999000, nian: "lossless", kxwa: "flac", hyw: "flac", metings: "lossless", official: 999000 },
  { name: "极高", key: "320k", rank: 2, level: "exhigh", br: 320000, nian: "exhigh", kxwa: "320k", hyw: "320k", metings: "exhigh", official: 320000 },
  { name: "标准", key: "128k", rank: 1, level: "standard", br: 128000, nian: "standard", kxwa: "128k", hyw: "128k", metings: "standard", official: 128000 }
];
var TIER_ALIAS = {
  "超清母带": 8, "沉浸环绕声": 7, "臻音全景声": 6, "高清臻音": 5, "高解析度无损": 4, "无损": 3, "极高": 2, "标准": 1,
  "jymaster": 8, "sky": 7, "vivid": 6, "jyeffect": 5, "hires": 4, "flac": 3, "320k": 2, "128k": 1,
  "母带": 8, "环绕音": 7, "臻音": 4
};
var DEFAULT_RANK = 3;

var SOURCES = [
  { key: "helloworld", name: "HelloWorld", arg: "src_helloworld", init: 500, maxRank: 8 },
  { key: "kxwa", name: "Kxwa", arg: "src_kxwa", init: 650, maxRank: 8 },
  { key: "hyw", name: "HYW", arg: "src_hyw", init: 800, maxRank: 2 },
  { key: "qingliang", name: "QingLiang", arg: "src_qingliang", init: 700, maxRank: 2 },
  { key: "official", name: "官方接口", arg: "src_official", init: 350, maxRank: 2 }
];
var SRC_DEF = {};
var SRC_KEYS = [];
for (var si = 0; si < SOURCES.length; si++) {
  SRC_DEF[SOURCES[si].key] = { name: SOURCES[si].name, init: SOURCES[si].init, maxRank: SOURCES[si].maxRank };
  SRC_KEYS.push(SOURCES[si].key);
}

// ---------------- 插件参数（对象 / JSON 字符串两种形态都兼容） ----------------
var ARG = {};
(function readArg() {
  try {
    var a = (typeof $argument !== "undefined") ? $argument : null;
    if (a && typeof a === "object") ARG = a;
    else if (typeof a === "string" && a) {
      var s = a.trim();
      try { var o = JSON.parse(s); if (o && typeof o === "object") ARG = o; } catch (e) {}
    }
  } catch (e) { ARG = {}; }
})();

function argBool(key, def) {
  var v = ARG ? ARG[key] : undefined;
  if (v === undefined || v === null) return def;
  if (typeof v === "boolean") return v;
  if (typeof v === "number") return v !== 0;
  var s = String(v).trim().toLowerCase();
  if (s === "false" || s === "0" || s === "off" || s === "no" || s === "") return false;
  if (s === "true" || s === "1" || s === "on" || s === "yes") return true;
  return def;
}

// 原 Fish / XingHai 两个开关：同一后端（yy.kxwa.top），合并为逻辑音源 kxwa，任一开启即启用
var KXWA_FISH = argBool("src_fish", true);
var KXWA_XINGHAI = argBool("src_xinghai", true);
var ENABLED = {};
for (var ei = 0; ei < SOURCES.length; ei++) {
  var sk = SOURCES[ei].key;
  // 兼容旧版参数名 src_nian → helloworld
  if (sk === "helloworld") ENABLED[sk] = argBool("src_helloworld", argBool("src_nian", true));
  else if (sk === "kxwa") ENABLED[sk] = KXWA_FISH || KXWA_XINGHAI;
  else ENABLED[sk] = argBool(SOURCES[ei].arg, true);
}
var NOTIFY = argBool("notify", false);

function tierByRank(r) {
  for (var i = 0; i < TIERS.length; i++) if (TIERS[i].rank === r) return TIERS[i];
  return TIERS[5];
}

function selectedRank() {
  var q = (ARG && ARG.quality) ? String(ARG.quality).trim() : "";
  if (q) {
    if (TIER_ALIAS[q]) return TIER_ALIAS[q];
    var ql = q.toLowerCase();
    if (TIER_ALIAS[ql]) return TIER_ALIAS[ql];
  }
  return DEFAULT_RANK;
}

// ---------------- 基础工具 ----------------
function strToBytes(s) { var a = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i) & 0xff; return a; }
function keyBytes() { var a = new Uint8Array(16); for (var i = 0; i < 16; i++) a[i] = AES_KEY.charCodeAt(i) & 0xff; return a; }

function utf8Decode(bytes) {
  var out = "", i = 0, n = bytes.length;
  while (i < n) {
    var c = bytes[i++];
    if (c < 128) out += String.fromCharCode(c);
    else if (c < 224) out += String.fromCharCode(((c & 31) << 6) | (bytes[i++] & 63));
    else if (c < 240) out += String.fromCharCode(((c & 15) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63));
    else {
      var cp = ((c & 7) << 18) | ((bytes[i++] & 63) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63);
      cp -= 0x10000;
      out += String.fromCharCode(0xD800 + (cp >> 10), 0xDC00 + (cp & 1023));
    }
  }
  return out;
}

function utf8Encode(str) {
  var out = [];
  for (var i = 0; i < str.length; i++) {
    var c = str.charCodeAt(i);
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xC0 | (c >> 6), 0x80 | (c & 63));
    else if (c >= 0xD800 && c <= 0xDBFF && i + 1 < str.length) {
      var c2 = str.charCodeAt(i + 1);
      var cp = 0x10000 + ((c - 0xD800) << 10) + (c2 - 0xDC00);
      out.push(0xF0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
      i++;
    } else out.push(0xE0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return new Uint8Array(out);
}

function fakeMd5(s) {
  var h1 = 0x811c9dc5, h2 = 0x12345678;
  for (var i = 0; i < s.length; i++) { h1 ^= s.charCodeAt(i); h1 = (h1 * 0x01000193) >>> 0; h2 = ((h2 << 5) - h2 + s.charCodeAt(i)) >>> 0; }
  var a = (h1 >>> 0).toString(16), b = (h2 >>> 0).toString(16);
  while (a.length < 8) a = "0" + a; while (b.length < 8) b = "0" + b;
  return (a + b + a + b).slice(0, 32);
}

function storeGet(k) {
  try {
    var raw = $persistentStore.read(k);
    if (!raw) return null;
    var o = JSON.parse(raw);
    if (!o || typeof o !== "object" || !("v" in o)) return null;
    if (o.e && o.e < Date.now()) return null;
    return o.v;
  } catch (e) { return null; }
}
function storeSet(k, v, ttl) {
  try { $persistentStore.write(JSON.stringify({ v: v, e: ttl ? Date.now() + ttl : 0 }), k); } catch (e) {}
}

// 解析结果短缓存（5 分钟，最多 40 条）：同一首歌+档位重播/重试时直接复用链接，不再重复请求音源
var URL_CACHE_KEY = "ncm_url_cache";
var URL_CACHE_TTL = 5 * 60 * 1000;
function urlCacheGet(id, rank) {
  try {
    var m = storeGet(URL_CACHE_KEY);
    if (!m || typeof m !== "object") return null;
    var e = m[id + "_" + rank];
    if (!e || !e.u || !isPlayableUrl(e.u)) return null;
    if (!e.ts || Date.now() - e.ts > URL_CACHE_TTL) return null;
    return e;
  } catch (e) { return null; }
}
function urlCachePut(id, rank, res) {
  try {
    var m = storeGet(URL_CACHE_KEY) || {};
    var now = Date.now(), out = {}, n = 0;
    for (var k in m) {
      var e = m[k];
      if (e && e.ts && now - e.ts <= URL_CACHE_TTL && n < 40) { out[k] = e; n++; }
    }
    out[id + "_" + rank] = { u: res.url, r: res.tier.rank, s: res.source, ts: now };
    storeSet(URL_CACHE_KEY, out, 0);
  } catch (e) {}
}

// 单首歌 8s 总预算：每个请求的实际超时 = min(该源超时, 剩余预算)，最低 300ms，保证总耗时不会超过 ~8.2s
function tmo(state, ms) {
  if (!state || !state.dl) return ms;
  var rem = state.dl - Date.now();
  if (rem < 300) rem = 300;
  return rem < ms ? rem : ms;
}

function httpReq(method, url, headers, body, timeout, cb) {
  var settled = false;
  var timer = setTimeout(function () { if (!settled) { settled = true; cb(new Error("timeout"), null); } }, timeout || 4000);
  function onResp(err, resp, data) {
    if (settled) return; settled = true;
    try { clearTimeout(timer); } catch (e) {}
    if (err) return cb(err instanceof Error ? err : new Error(String(err)), null);
    var out = data;
    if (typeof out !== "string") {
      if (out && out.length !== undefined) out = utf8Decode(out);
      else out = String(out === undefined || out === null ? "" : out);
    }
    cb(null, out, resp);
  }
  try {
    var opts = { url: url, headers: headers || {}, timeout: timeout || 4000 };
    if (method === "POST") {
      opts.body = body || "";
      $httpClient.post(opts, onResp);
    } else {
      $httpClient.get(opts, onResp);
    }
  } catch (e) { if (!settled) { settled = true; cb(e, null); } }
}
function httpGet(url, headers, timeout, cb) { httpReq("GET", url, headers, null, timeout, cb); }
function httpPost(url, headers, body, timeout, cb) { httpReq("POST", url, headers, body, timeout, cb); }

function isNetErr(err) {
  var m = String(err && err.message ? err.message : err).toLowerCase();
  return /timeout|timed out|network|connect|resolve|refused|reset|offline|ssl|tls|dns|host|abort/.test(m);
}

// 某音源网络不可用时，本轮后续档位不再重复等待
var DOWN = {};

// ---------------- 动态响应统计 & 排位 ----------------
var STATS = null;

function loadStats() {
  if (STATS) return STATS;
  var s = storeGet("ncm_src_stat");
  STATS = (s && typeof s === "object") ? s : {};
  return STATS;
}
function statOf(src) {
  var st = loadStats();
  var o = st[src];
  if (!o || typeof o !== "object") { o = { ok: 0, fail: 0, miss: 0, avg: 0, last: 0 }; st[src] = o; }
  return o;
}
// ok=true 记录成功耗时；netErr=true 记连续故障（降权）；单纯没命中只计 miss 不惩罚
function record(src, ok, ms, netErr) {
  var o = statOf(src);
  var m = Math.round(ms || 0);
  if (ok) {
    o.ok = (o.ok || 0) + 1;
    o.avg = o.avg ? Math.round(o.avg * 0.7 + m * 0.3) : m;
    o.last = m;
    o.fail = 0;
  } else if (netErr) {
    o.fail = (o.fail || 0) + 1;
    o.last = m;
  } else {
    o.miss = (o.miss || 0) + 1;
  }
  o.ts = Date.now();
  return o;
}
function saveStats() {
  try { storeSet("ncm_src_stat", loadStats(), 0); } catch (e) {}
}
function srcScore(src) {
  var o = statOf(src);
  var base = o.avg || SRC_DEF[src].init;
  // 从未成功过的源只有默认估时，加 25% 折扣：避免一次偶发慢响应（如 helloworld 一次 860ms）就把没实测过的源排到前面
  if (!o.ok) base = Math.round(base * 1.25);
  var fail = Math.min(o.fail || 0, 6);
  return base * (1 + 0.5 * fail) + 400 * fail;
}
function srcOrder() {
  var arr = [];
  for (var i = 0; i < SRC_KEYS.length; i++) if (ENABLED[SRC_KEYS[i]]) arr.push(SRC_KEYS[i]);
  arr.sort(function (a, b) { return srcScore(a) - srcScore(b); });
  return arr;
}

// ---------------- 歌曲信息（xinghai 需要歌名/歌手/专辑/时长；时长补齐也用它） ----------------
function getMeta(id, cb, timeout) {
  var c = storeGet("ncm_meta_" + id);
  if (c && (c.name || c.cloud)) return cb(c);
  httpGet("https://music.163.com/api/song/detail/?ids=%5B" + encodeURIComponent(id) + "%5D", { "User-Agent": "Mozilla/5.0", "Referer": "https://music.163.com/" }, timeout || 3000, function (err, data) {
    if (err) return cb(null);
    try {
      var s = JSON.parse(String(data || "")).songs[0];
      if (!s) return cb(null);
      var dur = parseInt(s.duration || 0, 10) || 0;
      var sec = Math.round(dur / 1000);
      var mm = Math.floor(sec / 60), ss = sec % 60;
      var artists = (s.artists || []).map(function (a) { return String(a.name || ""); }).filter(function (x) { return !!x; });
      // 云盘上传 / 曲库里不存在的歌：详情接口返回 name=null、专辑 id=0、无歌手，第三方 wy 音源查不到，标记 cloud 直接跳过解析
      var isCloud = !s.name || !(s.album && s.album.id);
      var meta = {
        name: String(s.name || ""),
        artists: artists,
        album: String((s.album && s.album.name) || ""),
        duration: dur,
        interval: (mm < 10 ? "0" : "") + mm + ":" + (ss < 10 ? "0" : "") + ss,
        cloud: !!isCloud
      };
      storeSet("ncm_meta_" + id, meta, 30 * 86400000);
      cb(meta);
    } catch (e) { cb(null); }
  });
}

// 返回的链接不是 flac 时，按 320k 处理（用于向无损档请求却回了 mp3 的情况）
function actualFromUrl(tier, url) {
  if (tier.rank >= 3 && !/\.flac(\?|$)/i.test(url)) return tierByRank(2);
  return tier;
}
// 只接受常见音频后缀（flac/mp3/m4a/aac），像 kxwa 偶尔回的 .mp4 视频流直接丢弃
function isPlayableUrl(url) {
  return /\.(flac|mp3|m4a|aac)(\?|$)/i.test(String(url || ""));
}

// ---------------- 音源① HelloWorld：nianxinxz（全 8 档）→ 103.79（320k 兜底） ----------------
function nianApi(id, tier, timeout, cb) {
  var url = "https://mcp.nianxinxz.com/share/ceshi/wy.php?id=" + encodeURIComponent(id) + "&level=" + tier.nian;
  httpGet(url, { "User-Agent": "lx-music-mobile/2.0.0" }, timeout, function (err, data) {
    if (err) return cb(null, isNetErr(err));
    try {
      var j = JSON.parse(String(data || "").trim());
      if (j && j.code === 200 && typeof j.url === "string" && /^https?:\/\//.test(j.url)) {
        return cb({ url: j.url, tier: actualFromUrl(tier, j.url), source: "helloworld" }, false);
      }
    } catch (e) {}
    cb(null, false);
  });
}
function api103(id, tier, timeout, cb) {
  if (tier.rank > 2) return cb(null, false);
  var q = tier.rank <= 1 ? "128k" : "320k";
  var url = "http://103.79.184.97/api/music/url?platform=wy&songId=" + encodeURIComponent(id) + "&quality=" + q + "&key=6C1F-53W0-GRKI-EVFG";
  httpGet(url, { "User-Agent": "lx-music-mobile/2.0.0", "X-Card-Key": "6C1F-53W0-GRKI-EVFG" }, timeout, function (err, data) {
    if (err) return cb(null, isNetErr(err));
    try {
      var j = JSON.parse(String(data || "").trim());
      var u = j && j.data && j.data.url;
      if (j && j.code === 200 && typeof u === "string" && /^https?:\/\//.test(u)) {
        var aq = String(j.actualQuality || "").toLowerCase();
        var actual = tierByRank(aq === "128k" ? 1 : 2);
        if (actual.rank > tier.rank) actual = tier;
        return cb({ url: u, tier: actual, source: "helloworld" }, false);
      }
    } catch (e) {}
    cb(null, false);
  });
}
function srcHelloworld(id, tier, state, cb) {
  // nian 本轮已确认网络故障：无损及以上直接放弃；320k/128k 还能试 103.79 兜底
  if (DOWN.helloworld) {
    if (DOWN.helloworld_103 || tier.rank > 2) return cb(null, false);
    return api103(id, tier, tmo(state, 3500), function (r2, ne2) {
      if (!r2 && ne2) DOWN.helloworld_103 = true;
      cb(r2 || null, false);
    });
  }
  nianApi(id, tier, tmo(state, 4000), function (r, ne) {
    if (r) return cb(r, ne);
    if (DOWN.helloworld_103 || tier.rank > 2) return cb(null, ne);
    api103(id, tier, tmo(state, 3500), function (r2, ne2) {
      if (!r2 && ne2) DOWN.helloworld_103 = true;
      // nian 本身网络故障才把 helloworld 标记为本轮不可用（103 故障单独记）
      cb(r2 || null, r2 ? false : !!ne);
    });
  });
}

// ---------------- 音源② Kxwa：yy.kxwa.top（全 8 档，master 为真母带） ----------------
// 原 Fish（不带歌名参数）/ XingHai（带歌名/歌手/专辑/时长）是同一个后端，合并为一个逻辑音源：
// 每次只发 1 个请求。已有歌曲信息且 XingHai 开关打开 → 用带参数的变体（匹配更准）；否则用 Fish 变体；
// Fish 变体明确未命中（不是网络故障）且 XingHai 可用时，再补 1 次带参数的请求。
function kxwaApi(id, tier, meta, timeout, cb) {
  var url = "https://yy.kxwa.top/lx/api/?source=wy&songmid=" + encodeURIComponent(id) + "&quality=" + tier.kxwa;
  if (meta && meta.name) {
    url += "&name=" + encodeURIComponent(meta.name)
      + "&singer=" + encodeURIComponent((meta.artists || []).join("/"))
      + "&interval=" + encodeURIComponent(meta.interval || "")
      + "&albumName=" + encodeURIComponent(meta.album || "");
  }
  httpGet(url, { "User-Agent": "lx-music-mobile/2.0.0" }, timeout, function (err, data) {
    if (err) return cb(null, isNetErr(err));
    try {
      var j = JSON.parse(String(data || "").trim());
      if (j && j.code === 200 && typeof j.url === "string" && /^https?:\/\//.test(j.url)) {
        return cb({ url: j.url, tier: actualFromUrl(tier, j.url), source: "kxwa" }, false);
      }
    } catch (e) {}
    cb(null, false);
  });
}
function srcKxwa(id, tier, state, cb) {
  var cached = storeGet("ncm_meta_" + id);
  if (KXWA_XINGHAI && cached && cached.name) {
    return kxwaApi(id, tier, cached, tmo(state, 4000), cb);
  }
  if (KXWA_FISH) {
    return kxwaApi(id, tier, null, tmo(state, 4000), function (res, ne) {
      // 有效结果或网络故障（同后端，重试没意义）直接结束
      if (res || ne || !KXWA_XINGHAI) return cb(res, ne);
      // 明确未命中：补一次带歌名参数的变体（meta 通常已缓存，命中时 0 网络）
      getMeta(id, function (meta) {
        if (!meta || !meta.name) return cb(null, false);
        kxwaApi(id, tier, meta, tmo(state, 4000), cb);
      }, tmo(state, 3000));
    });
  }
  // 只开了 XingHai：先取 meta（一般已缓存）再请求
  getMeta(id, function (meta) {
    kxwaApi(id, tier, meta, tmo(state, 4000), cb);
  }, tmo(state, 3000));
}

// ---------------- 音源③ HYW：23.254.145.153（最高 320k，actualQuality 判档） ----------------
function srcHyw(id, tier, state, cb) {
  var url = "https://23.254.145.153/api/music/url?songId=" + encodeURIComponent(id)
    + "&platform=wy&source=wy&quality=" + tier.hyw + "&key=6C1F-53W0-GRKI-EVFG";
  httpGet(url, { "User-Agent": "lx-music-mobile/2.0.0" }, tmo(state, 4000), function (err, data) {
    if (err) return cb(null, isNetErr(err));
    try {
      var j = JSON.parse(String(data || "").trim());
      var u = j && j.data && j.data.url;
      if (j && j.code === 200 && typeof u === "string" && /^https?:\/\//.test(u)) {
        var aq = String(j.actualQuality || "").toLowerCase();
        var rank = aq === "flac" ? 3 : (aq === "128k" ? 1 : 2);
        var actual = tierByRank(rank);
        if (actual.rank > tier.rank) actual = tier;
        return cb({ url: u, tier: actual, source: "hyw" }, false);
      }
    } catch (e) {}
    cb(null, false);
  });
}

// ---------------- 音源④ QingLiang：metings.qjqq.cn（最高 320k，data.level 判档） ----------------
function srcQingliang(id, tier, state, cb) {
  var body = "url=" + encodeURIComponent(id) + "&level=" + tier.metings + "&type=json";
  httpPost("https://metings.qjqq.cn/Song_V1", { "User-Agent": "Mozilla/5.0", "Content-Type": "application/x-www-form-urlencoded" }, body, tmo(state, 4000), function (err, data) {
    if (err) return cb(null, isNetErr(err));
    try {
      var j = JSON.parse(String(data || "").trim());
      var d = j && j.data;
      var u = d && d.url;
      if (u && /^https?:\/\//.test(u)) {
        var lv = String(d.level || "").toLowerCase();
        var rank = lv === "lossless" ? 3 : (lv === "standard" ? 1 : 2);
        var actual = tierByRank(rank);
        if (actual.rank > tier.rank) actual = tier;
        return cb({ url: u, tier: actual, source: "qingliang" }, false);
      }
    } catch (e) {}
    cb(null, false);
  });
}

// ---------------- 音源⑤ 官方接口（xinglan / jiexiang 的兜底，仅免费歌，最高 320k） ----------------
function srcOfficial(id, tier, state, cb) {
  var url = "https://music.163.com/api/song/enhance/player/url?id=" + encodeURIComponent(id)
    + "&ids=%5B" + encodeURIComponent(id) + "%5D&br=" + tier.official;
  httpGet(url, { "User-Agent": "Mozilla/5.0", "Referer": "https://music.163.com/" }, tmo(state, 3000), function (err, data) {
    if (err) return cb(null, isNetErr(err));
    try {
      var j = JSON.parse(String(data || "").trim());
      var it = j && j.data && j.data[0];
      if (it && it.code === 200 && typeof it.url === "string" && /^https?:\/\//.test(it.url)) {
        var br = parseInt(it.br || 0, 10) || 0;
        var rank = br >= 999000 ? 3 : (br >= 320000 ? 2 : 1);
        var actual = tierByRank(rank);
        if (actual.rank > tier.rank) actual = tier;
        return cb({ url: it.url, tier: actual, source: "official" }, false);
      }
    } catch (e) {}
    cb(null, false);
  });
}

var SRC_FN = {
  helloworld: srcHelloworld,
  kxwa: srcKxwa,
  hyw: srcHyw,
  qingliang: srcQingliang,
  official: srcOfficial
};

// ---------------- 档位解析：档位优先，同档内按动态排位尝试 ----------------
function callSrc(src, id, tier, state, cb) {
  var t0 = Date.now();
  var done = false;
  function fin(res, netErr) {
    if (done) return; done = true;
    var ms = Date.now() - t0;
    var bad = false;
    if (res && res.url && !isPlayableUrl(res.url)) { res = null; bad = true; }
    record(src, !!res, ms, !!netErr);
    if (res) { res.ms = ms; res.source = res.source || src; }
    cb(res || null, ms, !!netErr, bad);
  }
  try {
    var fn = SRC_FN[src];
    if (!fn) return fin(null, false);
    fn(id, tier, state, fin);
  } catch (e) { fin(null, false); }
}

function logTrace(order, trace, res) {
  try {
    var parts = [];
    for (var i = 0; i < order.length; i++) {
      var s = order[i], o = statOf(s);
      parts.push(s + "=" + (o.avg || SRC_DEF[s].init) + "ms/f" + (o.fail || 0));
    }
    console.log("ncm_rt: order=" + order.join(">") + " | " + parts.join(" ") + " | try=" + trace.join(" "));
    if (NOTIFY && res) {
      try {
        if (typeof $notification !== "undefined" && $notification.post) {
          $notification.post("网易云音源 · " + res.tier.name, SRC_DEF[res.source].name + " · " + res.ms + "ms", "当前排位: " + order.join(" > "));
        }
      } catch (e) {}
    }
  } catch (e) {}
}

var HEDGE_MS = 900;          // 第一源超过 900ms 还没回，且下一源健康时并行发出下一源（正常 ~0.4s 不触发）
var HEDGE_MAX_SCORE = 1500;  // 下一源分数高于此值（近期反复网络故障）不对冲，免得白发一个注定挂起的请求

function resolveBest(id, cb) {
  var start = selectedRank();
  // 已缓存为云盘歌的（30 天 meta）：0 请求直接放行原响应
  var cm = storeGet("ncm_meta_" + id);
  if (cm && cm.cloud) {
    try { console.log("ncm_skip: " + id + " cloud(cache) -> 保留原响应"); } catch (e) {}
    return cb(null);
  }
  // 5 分钟内解析过的同档位结果：直接复用，0 请求
  var hit = urlCacheGet(id, start);
  if (hit) {
    try { console.log("ncm_cache: " + id + " " + hit.s + " rank=" + hit.r); } catch (e) {}
    return cb({ url: hit.u, tier: tierByRank(hit.r), source: hit.s, ms: 0 });
  }
  var deadline = Date.now() + 8000; // 单首歌最长解析时间：8s（Loon 脚本 timeout=30s）
  var state = { dl: deadline };     // 各源请求的实际超时由 tmo() 按剩余预算截断，最坏 ~8.3s 收尾
  var order = srcOrder();
  if (!order.length) { logTrace(order, [], null); return cb(null); }
  var r = start;
  var trace = [];
  var partial = {}; // 某音源只给到更低档位时的缓存，等降档到该档再直接用
  var finished = false;
  var cloudChecked = false, cloudPending = false, isCloud = false, attempted = 0;
  var missAt = {};  // 某音源在高档位「没这首歌」后，更低的无损/环绕档位不再重复问（省 5 次请求）

  function bestPartial() {
    var best = null;
    for (var k in partial) {
      if (!best || partial[k].tier.rank > best.tier.rank) best = partial[k];
    }
    return best;
  }
  function finish(res) {
    if (finished) return; finished = true;
    if (!res) {
      try { console.log("ncm_skip: " + id + (isCloud ? " cloud" : " no-source") + " -> 保留原响应"); } catch (e) {}
    } else {
      urlCachePut(id, start, res);
    }
    saveStats();
    logTrace(order, trace, res);
    cb(res || null);
  }
  // 云盘歌检查：第一次请求发出之后、准备发下一个请求之前查一次歌曲信息（结果 30 天缓存）
  function checkCloud(done) {
    if (cloudChecked) return done();
    cloudChecked = true;
    cloudPending = true;
    getMeta(id, function (meta) {
      cloudPending = false;
      isCloud = !!(meta && meta.cloud);
      if (isCloud) trace.push("cloud:skip");
      done();
    }, tmo(state, 3000));
  }
  // 当前档位的候选源（按排位顺序，过滤掉本档位不可能命中的源）
  function buildCands(tier) {
    var cands = [];
    for (var i = 0; i < order.length; i++) {
      var s = order[i];
      if (tier.rank > (SRC_DEF[s].maxRank || 8)) continue;
      if (partial[s] && partial[s].tier.rank < tier.rank) { trace.push(s + ":" + tier.name + ":skip"); continue; }
      if (DOWN[s]) { trace.push(s + ":" + tier.name + ":skip"); continue; }
      if (missAt[s] && tier.rank < missAt[s]) { trace.push(s + ":" + tier.name + ":skip"); continue; }
      cands.push(s);
    }
    return cands;
  }
  // 在某个档位上跑「对冲并发」：先发候选 0；若它 900ms 还没回且候选 1 健康，就并行发候选 1；
  // 任一候选返回该档位有效结果立即收尾；全部候选都结束则进入下一档。同时在跑的请求最多 2 个。
  function runTier(tier, onDone) {
    var cands = buildCands(tier);
    var idx = 0, pending = 0, tierDone = false;
    function endTier() {
      if (tierDone || finished) return;
      tierDone = true;
      onDone();
    }
    function launch() {
      if (finished || tierDone || cloudPending) return;
      if (pending >= 2) return;
      // 剩余预算不足 300ms 就不再发新请求（发了也来不及回），等已在跑的结束直接收尾
      if (deadline - Date.now() < 300) { if (pending === 0) endTier(); return; }
      if (idx >= cands.length) { if (pending === 0) endTier(); return; }
      if (attempted >= 1 && !cloudChecked) {
        return checkCloud(function () {
          if (isCloud) return finish(null);
          launch();
        });
      }
      var src = cands[idx++];
      attempted++;
      pending++;
      var settled = false;
      var hedge = setTimeout(function () {
        if (settled || finished || pending >= 2) return;
        // 下一源近期反复网络故障（分数 > 1500）时不对冲
        if (idx < cands.length && srcScore(cands[idx]) <= HEDGE_MAX_SCORE) {
          trace.push(src + ":" + tier.name + ":hedge");
          launch();
        }
      }, HEDGE_MS);
      callSrc(src, id, tier, state, function (res, ms, netErr, bad) {
        if (settled) return;
        settled = true;
        try { clearTimeout(hedge); } catch (e) {}
        pending--;
        if (finished) return;
        if (res && res.tier.rank >= tier.rank) {
          trace.push(src + ":" + tier.name + ":" + ms + "ms✓");
          return finish(res);
        }
        if (res) {
          trace.push(src + ":" + tier.name + ":" + ms + "ms↓" + res.tier.name);
          if (!partial[src] || partial[src].tier.rank < res.tier.rank) partial[src] = res;
        } else {
          trace.push(src + ":" + tier.name + ":" + ms + "ms✗");
          if (netErr) DOWN[src] = true; else if (!bad) missAt[src] = Math.max(missAt[src] || 0, tier.rank);
        }
        // 该请求失败/降档：空出的并发位立刻补发下一个候选；都结束就换下一档
        launch();
      });
    }
    launch();
  }
  (function next() {
    if (finished) return;
    if (r < 1 || Date.now() > deadline) {
      // 档位用尽或超时：已拿到的最高档位（partial）也比退回原响应强
      return finish(bestPartial());
    }
    var tier = tierByRank(r);
    // 之前某源在这个档位给过结果（降档缓存）：直接命中
    for (var k = 0; k < order.length; k++) {
      var s = order[k];
      if (partial[s] && partial[s].tier.rank === tier.rank) {
        trace.push(s + ":" + tier.name + ":cache✓");
        return finish(partial[s]);
      }
    }
    runTier(tier, function () { r--; next(); });
  })();
}

// ---------------- 响应改写 ----------------
function fillDuration(it, wasTrial, cb) {
  if (!wasTrial && it.time && it.time > 0) return cb();
  getMeta(it.id, function (meta) {
    if (meta && meta.duration) it.time = meta.duration;
    cb();
  });
}

function patchItem(it, res) {
  var url = res.url;
  var isFlac = /\.flac(\?|$)/i.test(url);
  var tier = res.tier || tierByRank(2);
  var br, level, type;
  if (isFlac) {
    type = "flac";
    if (tier.rank >= 3) { br = tier.br; level = tier.level; }
    else { br = 999000; level = "lossless"; }
  } else {
    type = "mp3";
    if (tier.rank <= 1) { br = 128000; level = "standard"; }
    else { br = 320000; level = "exhigh"; }
  }
  it.url = url;
  it.code = 200;
  it.size = 0;
  it.md5 = fakeMd5(String(it.id));
  it.br = br;
  it.type = type;
  it.encodeType = type;
  it.level = level;
  it.fee = 0;
  it.payed = 0;
  it.canExtend = false;
  it.freeTrialInfo = null;
  it.urlSource = 0;
  it.message = null;
  try {
    if (it.freeTrialPrivilege) { it.freeTrialPrivilege.cannotListenReason = null; it.freeTrialPrivilege.listenType = null; it.freeTrialPrivilege.playReason = null; }
  } catch (e) {}
}

function processJson(json, cb) {
  var data = json && json.data;
  if (!Array.isArray(data) || !data.length) return cb(false);
  var items = [];
  for (var i = 0; i < data.length; i++) if (data[i] && data[i].id !== undefined) items.push(data[i]);
  if (!items.length) return cb(false);
  var pending = items.length, changed = false, idx = 0, running = 0, CONC = 2;
  function doneOne() { if (--pending === 0) cb(changed); }
  function pump() {
    while (running < CONC && idx < items.length) {
      var it = items[idx++];
      running++;
      (function (it) {
        var wasTrial = !!(it.freeTrialInfo);
        resolveBest(it.id, function (res) {
          running--;
          if (!res) { doneOne(); pump(); return; }
          patchItem(it, res);
          fillDuration(it, wasTrial, function () {
            changed = true;
            console.log("ncm_src: " + it.id + " " + res.source + " " + res.tier.name + " " + res.ms + "ms -> " + res.url.slice(0, 60));
            doneOne();
            pump();
          });
        });
      })(it);
    }
  }
  // 一次响应里多首歌时最多同时解析 2 首，避免一口气发出几十个解析请求耗电发热
  pump();
}

function decodeBody(body) {
  var bytes = typeof body === "string" ? strToBytes(body) : body;
  try {
    var dec = $crypto.aes.decrypt(bytes, { mode: "ecb", key: keyBytes(), padding: "pkcs7" });
    if (dec && dec.ciphertext) dec = dec.ciphertext;
    if (dec && dec.length) {
      var gz = false, plain = dec;
      if (plain[0] === 0x1f && plain[1] === 0x8b) { plain = $utils.ungzip(plain); gz = true; }
      return { json: JSON.parse(utf8Decode(plain)), encrypted: true, gzip: gz };
    }
  } catch (e) {}
  try {
    return { json: JSON.parse(typeof body === "string" ? body : utf8Decode(bytes)), encrypted: false, gzip: false };
  } catch (e) { return null; }
}

function main() {
  var body = $response && $response.body;
  if (!body) return $done({});
  var d = decodeBody(body);
  if (!d || !d.json) return $done({});
  processJson(d.json, function (changed) {
    if (!changed) return $done({});
    try {
      var out = utf8Encode(JSON.stringify(d.json));
      if (d.encrypted) {
        if (d.gzip) out = $utils.gzip(out);
        var enc = $crypto.aes.encrypt(out, { mode: "ecb", key: keyBytes(), padding: "pkcs7" });
        if (enc && enc.ciphertext) enc = enc.ciphertext;
        $done({ body: enc });
      } else {
        $done({ body: JSON.stringify(d.json) });
      }
    } catch (e) { console.log("ncm_wy encrypt err: " + e); $done({}); }
  });
}

main();
