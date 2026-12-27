// 网易云音乐 播放音源替换（仅使用洛雪音源 helloworld 的「网易云 wy」源）
// 音源地址：https://gh-proxy.org/raw.githubusercontent.com/pdone/lx-music-source/main/helloworld/latest.js
// 做法：拦截 player/url 响应（AES-128-ECB + gzip），把网易云返回的播放地址替换为 wy 源解析出的地址；
//       wy 源解析失败时保留网易云原响应不动。只用了 wy 源，不涉及 QQ/酷我/咪咕等其它源。
var SRC_URL = "https://gh-proxy.org/raw.githubusercontent.com/pdone/lx-music-source/main/helloworld/latest.js";
var LX_CODE = "/*!\n * @name 𝖧౿ᥣᥣ𝗈 Ԝ𝗈𝗋ᥣᑯ\n * @author hello world\n * @version 260925\n * @description 每天都要开心哦,无论如何...\n * 1004342496←有bug就说(应该没有🤓)或者催更\n */\n\nconst ENABLE_CACHE = true;\nconst CACHE_TTL = 20 * 60 * 1000;\nconst TIMEOUT = 10000;\nconst RACE_APIS = false;\nconst CONFIG = {\n  kw: {\n    name: '酷我音乐',\n    apis: [\n      {\n        api: 'https://musicserver.haitangw.cc/v1/music/resolve-url',\n        idField: ['hash', 'songmid', 'rid', 'id'],\n        method: 'POST',\n        headers: {\n          'Content-Type': 'application/json',\n          'User-Agent': 'Mozilla/5.0'\n        },\n        body: { source: 'kw', rid: '{id}', level: '{quality}' },\n        urlField: ['data.url'],\n        quality: {\n          atmos: 'atmos',\n          atmos_plus: 'atmos_plus',\n          master: 'master'\n        }\n      },\n{\n  api: 'http://nmobi.kuwo.cn/mobi.s?f=web&user=0&source=kwplayerhd_ar_1.1.4.5_tianbao_T1A_qirui.apk&type=convert_url_with_sign&rid={id}&br={quality}',\n  idField: ['rid', 'hash', 'songId', 'id', 'songmid'],\n  urlField: ['data.url'],\n  quality: {\n    '128k': '128kmp3',\n    '320k': '320kmp3',\n    flac: '2000kflac',\n    flac24bit: '4000kflac',\n    hires: '4000kflac',\n    atmos: '20201kmflac',\n    atmos_plus: '20501kmflac',\n    master: '20900kmflac'\n  },\n  headers: {\n    'User-Agent': 'Mozilla/5.0 (Linux; Android) AppleWebKit/537.36'\n        }\n      }\n    ]\n  },\n  kg: {\n    name: '酷狗音乐',\n    apis: [\n      {\n        api: 'http://103.79.184.97/api/music/url?source=kg&songId={id}&quality={quality}&key=6C1F-53W0-GRKI-EVFG',\n        idField: ['hash', 'songmid', 'id', 'rid'],\n        headers: {\n          'User-Agent': 'Mozilla/5.0',\n          'X-Card-Key': '6C1F-53W0-GRKI-EVFG'\n        },\n        urlField: ['url', 'data.url'],\n        quality: {\n          '128k': '128k',\n          '320k': '320k',\n          flac: 'flac'\n        }\n      },\n      {\n        api: 'https://yy.zddyr.top/lx/api/?source=kg&quality={quality}&mainHash={id}',\n        idField: ['hash', 'songmid', 'id', 'rid'],\n        urlField: ['url'],\n        quality: {\n          '128k': '128k',\n          '320k': '320k',\n          flac: 'flac',\n          hires: 'hires'\n        },\n        before: (() => {\n          let deviceId = '', token = '', tokenTs = 0;\n          const SCRIPT = 'YYMusicSource', VER = 'v1.0.0';\n          return (params) => {\n            if (!deviceId) deviceId = 'lx-online-' + Math.random().toString(36).substring(2, 8) + Date.now().toString(36).slice(-4);\n            if (!token || Date.now() - tokenTs > 5 * 60 * 1000) {\n              const payload = { device_id: deviceId, ip: '0.0.0.0', timestamp: Math.floor(Date.now() / 1000), random: Math.random().toString(36).substring(2, 12) };\n              try {\n                if (globalThis.lx?.utils?.buffer?.from) {\n                  const buf = globalThis.lx.utils.buffer.from(JSON.stringify(payload), 'utf-8');\n                  token = globalThis.lx.utils.buffer.bufToString(buf, 'base64');\n                } else { token = btoa(unescape(encodeURIComponent(JSON.stringify(payload)))); }\n              } catch (e) { token = ''; }\n              tokenTs = Date.now();\n            }\n            params.headers = params.headers || {};\n            params.headers['X-Token'] = token;\n            params.headers['X-Client'] = `${SCRIPT}/${VER} (Android)`;\n            return params;\n          };\n        })()\n      },\n      {\n        api: 'https://musicserver.haitangw.cc/v1/music/resolve-url',\n        idField: ['hash', 'songmid', 'id', 'rid'],\n        method: 'POST',\n        headers: { 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0' },\n        body: { source: 'kg', rid: '{id}', level: '{quality}' },\n        urlField: ['data.url'],\n        quality: {\n          '128k': 'standard',\n          '320k': 'exhigh',\n          flac: 'lossless',\n          hires: 'hires',\n          atmos: 'atmos',\n          master: 'clear'\n        }\n      }\n    ]\n  },\n  tx: {\n    name: 'QQ音乐',\n    apis: [\n      {\n        api: 'http://103.79.184.97/api/music/url?source=tx&songId={id}&quality={quality}&key=6C1F-53W0-GRKI-EVFG',\n        idField: ['songmid', 'id', 'hash'],\n        headers: { 'User-Agent': 'Mozilla/5.0', 'X-Card-Key': '6C1F-53W0-GRKI-EVFG' },\n        urlField: ['url', 'data.url'],\n        quality: { '128k': '128k', '320k': '320k', flac: 'flac', flac24bit: 'flac24bit' }\n      },\n      {\n        api: 'https://yy.zddyr.top/lx/api/?source=tx&songmid={id}&quality={quality}',\n        idField: ['songmid', 'id', 'hash'],\n        urlField: ['url'],\n        quality: { '128k': '128k', '320k': '320k', flac: 'flac', hires: 'hires' },\n        before: (() => {\n          let deviceId = '', token = '', tokenTs = 0;\n          const SCRIPT = 'YYMusicSource', VER = 'v1.0.0';\n          return (params) => {\n            if (!deviceId) deviceId = 'lx-online-' + Math.random().toString(36).substring(2, 8) + Date.now().toString(36).slice(-4);\n            if (!token || Date.now() - tokenTs > 5 * 60 * 1000) {\n              const payload = { device_id: deviceId, ip: '0.0.0.0', timestamp: Math.floor(Date.now() / 1000), random: Math.random().toString(36).substring(2, 12) };\n              try {\n                if (globalThis.lx?.utils?.buffer?.from) {\n                  const buf = globalThis.lx.utils.buffer.from(JSON.stringify(payload), 'utf-8');\n                  token = globalThis.lx.utils.buffer.bufToString(buf, 'base64');\n                } else { token = btoa(unescape(encodeURIComponent(JSON.stringify(payload)))); }\n              } catch (e) { token = ''; }\n              tokenTs = Date.now();\n            }\n            params.headers = params.headers || {};\n            params.headers['X-Token'] = token;\n            params.headers['X-Client'] = `${SCRIPT}/${VER} (Android)`;\n            return params;\n          };\n        })()\n      },\n{\n  api: 'https://tang.api.s01s.cn/music_open_api.php?mid={id}',\n  idField: ['songmid', 'id', 'hash'],\n  urlField: ['song_play_url_pq', 'song_play_url_sq', 'song_play_url_hq', 'song_play_url_standard', 'song_play_url', 'song_play_url_fq'],\n  quality: {\n    '128k': 'song_play_url_standard',\n    '320k': 'song_play_url_hq',\n    flac: 'song_play_url_sq',\n    flac24bit: 'song_play_url_pq',\n    atmos: 'song_play_url_pq'\n  },\n  after: (data) => {\n    if (!data) throw new Error('tang 无响应');\n    const fields = ['song_play_url_pq', 'song_play_url_sq', 'song_play_url_hq', 'song_play_url_standard', 'song_play_url', 'song_play_url_fq'];\n    for (const f of fields) {\n      if (typeof data[f] === 'string' && data[f].trim()) return data[f].trim();\n    }\n    throw new Error('tang 无链接');\n  }\n},\n      {\n        api: 'https://musicserver.haitangw.cc/v1/music/resolve-url',\n        idField: ['songmid', 'id', 'hash'],\n        method: 'POST',\n        headers: { 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0' },\n        body: { source: 'tx', rid: '{id}', level: '{quality}' },\n        urlField: ['data.url'],\n        quality: {\n          '128k': 'standard',\n          '320k': 'exhigh',\n          flac: 'lossless',\n          flac24bit: 'hires',\n          hires: 'hires',\n          atmos: '1999',\n          atmos_plus: '2999',\n          master: 'jymaster'\n          }\n        },\n      {\n        api: 'https://a.aa.cab/qq.music?msg={keyword}&n=1&type={quality}',\n        idField: ['songmid', 'id', 'hash'],\n        urlField: ['data.music', 'playUrl', 'url', 'data.url'],\n        quality: { '128k': '0', '320k': '1', flac: '4', master: '5' }\n      }\n    ]\n  },\nwy: {\n  name: '网易云音乐',\n  apis: [\n    {\n      api: 'https://mcp.nianxinxz.com/share/ceshi/wy.php?id={id}&level={quality}',\n      idField: ['hash', 'songmid', 'id'],\n      urlField: ['url'],\n      quality: {\n        '128k': 'standard',\n        '320k': 'exhigh',\n        flac: 'lossless',\n        flac24bit: 'hires',\n        hires: 'hires',\n        master: 'jymaster',\n        atmos: 'jyeffect',\n        jymaster: 'jymaster',\n        jyeffect: 'jyeffect',\n        sky: 'sky',\n        vivid: 'vivid',\n        dolby: 'dolby'\n      },\n      after: (data) => {\n        if (data.code === 200 && data.url) return data.url;\n        throw new Error(data.message || 'mcp 无数据');\n      }\n    },\n    {\n      api: 'http://103.79.184.97/api/music/url?platform=wy&songId={id}&quality={quality}&key=6C1F-53W0-GRKI-EVFG',\n      idField: ['songmid', 'songId', 'id', 'hash'],\n      urlField: ['url', 'data.url', 'data'],\n      quality: {\n        '128k': '128k',\n        '320k': '320k',\n        flac: 'flac',\n        flac24bit: 'flac24bit',\n        hires: 'hires'\n      },\n      headers: {\n        'User-Agent': 'lx-music-mobile/2.0.0',\n        'X-Card-Key': '6C1F-53W0-GRKI-EVFG'\n      }\n    }\n  ]\n},\n  mg: {\n    name: '咪咕音乐',\n    apis: [\n      {\n        api: 'https://yy.zddyr.top/lx/api/?source=migu&songmid={id}&quality={quality}',\n        idField: ['songmid', 'id', 'hash'],\n        urlField: ['url', 'data.url'],\n        quality: { '128k': '128k', '320k': '320k', flac: 'flac', hires: 'hires' },\n        before: (() => {\n          let deviceId = '', token = '', tokenTs = 0;\n          const SCRIPT = 'YYMusicSource', VER = 'v1.0.0';\n          return (params) => {\n            if (!deviceId) deviceId = 'lx-online-' + Math.random().toString(36).substring(2, 8) + Date.now().toString(36).slice(-4);\n            if (!token || Date.now() - tokenTs > 5 * 60 * 1000) {\n              const payload = { device_id: deviceId, ip: '0.0.0.0', timestamp: Math.floor(Date.now() / 1000), random: Math.random().toString(36).substring(2, 12) };\n              try {\n                if (globalThis.lx?.utils?.buffer?.from) {\n                  const buf = globalThis.lx.utils.buffer.from(JSON.stringify(payload), 'utf-8');\n                  token = globalThis.lx.utils.buffer.bufToString(buf, 'base64');\n                } else { token = btoa(unescape(encodeURIComponent(JSON.stringify(payload)))); }\n              } catch (e) { token = ''; }\n              tokenTs = Date.now();\n            }\n            params.headers = params.headers || {};\n            params.headers['X-Token'] = token;\n            params.headers['X-Client'] = `${SCRIPT}/${VER} (Android)`;\n            return params;\n          };\n        })()\n      },\n      {\n        api: 'https://oiapi.net/api/MiGu_Music?msg={keyword}&br={quality}&n=1',\n        idField: ['songmid', 'id', 'hash'],\n        urlField: ['data.url', 'url'],\n        quality: { '128k': 'LQ', '320k': 'HQ', flac: 'SQ', hires: 'SQ' }\n      }\n    ]\n  }\n}\nconst { EVENT_NAMES, request, on, send } = globalThis.lx;\nconst cache = Object.create(null);\nconst sourceKeys = Object.keys(CONFIG);\n\nconst getCache = k => ENABLE_CACHE && cache[k]?.expire > Date.now() ? cache[k].data : (delete cache[k], null);\nconst setCache = (k, d) => ENABLE_CACHE && (cache[k] = { data: d, expire: Date.now() + CACHE_TTL });\n\nconst httpRequest = (url, options = {}) => new Promise((resolve, reject) => {\n  const timer = setTimeout(() => reject(new Error('请求超时')), options.timeout || TIMEOUT);\n  request(url, {\n    method: options.method || 'GET',\n    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36', ...options.headers },\n    ...(options.body !== undefined ? { body: options.body } : {})\n  }, (err, resp) => {\n    clearTimeout(timer);\n    if (err) return reject(err instanceof Error ? err : new Error(String(err)));\n    if (!resp) return reject(new Error('空响应'));\n    resolve({ body: resp.body, statusCode: resp.statusCode || resp.status || 200, url: resp.url });\n  });\n});\n\nconst getField = (obj, path) => path.split('.').reduce((val, p) => val == null ? undefined\n  : Array.isArray(val) ? (/^\\d+$/.test(p) ? val[+p] : val.map(v => v?.[p]).find(v => v != null && v !== ''))\n  : val[p], obj);\n\nconst asUrl = v => typeof v === 'string' && /^(https?:)?\\/\\//.test(v.trim())\n  ? (v.trim().startsWith('//') ? 'https:' + v.trim() : v.trim())\n  : null;\n\nconst findUrl = (data, fields) => data == null ? null : asUrl(data) || fields.map(f => asUrl(getField(data, f))).find(Boolean) || null;\n\nconst getSongId = (info, fields) => fields.map(f => getField(info, f)).find(v => v !== undefined && v !== null && v !== '')?.toString() ?? '';\n\nconst qualitys = Object.create(null);\nconst sources = Object.create(null);\nconst idFieldsBySource = Object.create(null);\nsourceKeys.forEach(s => {\n  const apiList = CONFIG[s].apis || [];\n  const qs = [...new Set(apiList.flatMap(a => Object.keys(a.quality || {})))];\n  qualitys[s] = qs.reduce((acc, q) => (acc[q] = q, acc), {});\n  sources[s] = { name: CONFIG[s].name, type: 'music', actions: ['musicUrl'], qualitys: qs };\n  idFieldsBySource[s] = [...new Set(apiList.flatMap(a => a.idField || []))];\n});\nqualitys.local = {};\nsources.local = { name: '本地音乐', type: 'music', actions: ['musicUrl', 'lyric', 'pic'], qualitys: [] };\n\nconst FALLBACK = {\n  master: ['master', 'atmos_plus', 'atmos', 'hires', 'flac24bit', 'flac', '320k', '128k'],\n  atmos_plus: ['atmos_plus', 'atmos', 'hires', 'flac24bit', 'flac', '320k', '128k'],\n  atmos: ['atmos', 'hires', 'flac24bit', 'flac', '320k', '128k'],\n  hires: ['hires', 'flac24bit', 'flac', '320k', '128k'],\n  flac24bit: ['flac24bit', 'flac', '320k', '128k'],\n  flac: ['flac', '320k', '128k'],\n  '320k': ['320k', '128k'],\n  '128k': ['128k'],\n};\nObject.assign(FALLBACK, {\n  jymaster: ['jymaster', 'master', 'hires', 'flac24bit', 'flac', '320k', '128k'],\n  sky: ['sky', 'jyeffect', 'hires', 'flac24bit', 'flac', '320k', '128k'],\n  vivid: ['vivid', 'sky', 'jyeffect', 'hires', 'flac24bit', 'flac', '320k', '128k'],\n  jyeffect: ['jyeffect', 'hires', 'flac24bit', 'flac', '320k', '128k'],\n  dolby: ['dolby', 'sky', 'jyeffect', 'hires', 'flac24bit', 'flac', '320k', '128k']\n});\n\nconst substitute = (val, map) => typeof val === 'string'\n  ? val.replace(/\\{(id|quality|keyword)\\}/g, (_, k) => map[k] ?? '')\n  : Array.isArray(val) ? val.map(v => substitute(v, map))\n  : val && typeof val === 'object' ? Object.fromEntries(Object.entries(val).map(([k, v]) => [k, substitute(v, map)]))\n  : val;\n\nconst hasPlaceholder = (api, name) => [api.api, api.body, api.headers].some(v => v && JSON.stringify(v).includes(`{${name}}`));\n\nconst resolveRedirectUrl = (resp, baseUrl) => resp.url\n  ? asUrl(resp.url) || (() => { try { return new URL(resp.url, baseUrl).href; } catch { return null; } })()\n  : null;\n\nconst buildParams = (api, info, quality, keyword) => {\n  const needsId = hasPlaceholder(api, 'id');\n  const needsKeyword = hasPlaceholder(api, 'keyword');\n  const id = needsId ? getSongId(info, api.idField) : '';\n  if (needsId && !id) throw new Error('缺少id字段');\n  if (needsKeyword && !keyword) throw new Error('缺少歌曲名');\n\n  const map = { id, keyword, quality: api.quality ? api.quality[quality] : quality };\n  let params = {\n    url: substitute(api.api, map),\n    headers: api.headers ? substitute(api.headers, map) : undefined,\n    body: api.body ? substitute(api.body, map) : undefined\n  };\n  if (typeof api.before === 'function') params = api.before(params) || params;\n  if (!params.url || /\\{[^}]*\\}/.test(params.url)) throw new Error('URL模板未配置');\n  return params;\n};\n\nconst runRaw = async (api, params) => {\n  if (api.followRedirect === false) return params.url;\n  const tryMethod = async method => {\n    const r = await httpRequest(params.url, { method, headers: params.headers, timeout: api.timeout });\n    if (r.statusCode >= 400) { const err = new Error(`状态码${r.statusCode}`); err.statusCode = r.statusCode; throw err; }\n    return r;\n  };\n  const firstMethod = api.method || 'HEAD';\n  let resp;\n  try { resp = await tryMethod(firstMethod); }\n  catch (e) { if (firstMethod === 'GET' || e.statusCode !== 405) throw e; resp = await tryMethod('GET'); }\n  if ([301, 302, 303, 307, 308].includes(resp.statusCode)) {\n    const abs = resolveRedirectUrl(resp, params.url);\n    if (abs) return abs;\n  }\n  return params.url;\n};\n\nconst runStandard = async (api, params) => {\n  const resp = await httpRequest(params.url, {\n    method: api.method || 'GET',\n    headers: params.headers,\n    body: params.body,\n    timeout: api.timeout\n  });\n  if (api.followRedirect !== false && [301, 302, 303, 307, 308].includes(resp.statusCode)) {\n    const abs = resolveRedirectUrl(resp, params.url);\n    if (abs) return abs;\n  }\n  const direct = asUrl(resp.body);\n  if (direct) return direct;\n  const data = typeof resp.body === 'string' ? JSON.parse(resp.body) : resp.body;\n  const parsed = typeof api.after === 'function' ? api.after(data) : data;\n  if (typeof parsed === 'string') { const u = asUrl(parsed); if (u) return u; }\n  const result = findUrl(parsed, api.urlField || ['url', 'data.url', 'playUrl']);\n  if (result) return result;\n  throw new Error('响应中未找到有效链接');\n};\n\nconst tryApi = async (s, info, quality) => {\n  const apiList = CONFIG[s].apis;\n  if (!apiList?.length) throw new Error('无API配置');\n  const keyword = encodeURIComponent(info.name || info.songname || '');\n\n  const run = async api => {\n    const tag = api.api.split('?')[0].split('/').pop() || 'api';\n    if (api.quality && !api.quality[quality]) throw new Error(`${tag}:不支持${quality}`);\n    try {\n      const params = buildParams(api, info, quality, keyword);\n      return await (api.raw ? runRaw(api, params) : runStandard(api, params));\n    } catch (e) {\n      throw new Error(`${tag}:${e.message}`);\n    }\n  };\n\n  if (RACE_APIS) {\n    try { return await Promise.any(apiList.map(run)); }\n    catch (agg) { throw new Error(`所有API均失败(${quality}) [${(agg.errors || [agg]).map(e => e.message || String(e)).join(' | ')}]`); }\n  }\n\n  const fails = [];\n  for (const api of apiList) {\n    try { return await run(api); } catch (e) { fails.push(e.message || String(e)); }\n  }\n  throw new Error(`所有API均失败(${quality}) [${fails.join(' | ')}]`);\n};\n\nconst inflight = Object.create(null);\n\nconst apis = sourceKeys.reduce((acc, s) => {\n  acc[s] = {\n    async musicUrl(info, quality) {\n      if (!info) throw new Error('缺少musicInfo');\n      const identity = getSongId(info, idFieldsBySource[s]) || [info.name, info.singer || info.artist].filter(Boolean).join('-');\n      const key = `${s}_${identity || `anon${Math.random().toString(36).slice(2)}`}_${quality}`;\n      const cached = getCache(key);\n      if (cached) return cached;\n      if (inflight[key]) return inflight[key];\n\n      const run = (async () => {\n        const fails = [];\n        for (const q of FALLBACK[quality] || [quality]) {\n          if (!qualitys[s].hasOwnProperty(q)) continue;\n          try {\n            const result = await tryApi(s, info, q);\n            if (result) { setCache(key, result); return result; }\n          } catch (e) { fails.push(e.message || String(e)); }\n        }\n        throw new Error(fails.length ? fails.join(' || ') : '所有音质均失败');\n      })();\n\n      inflight[key] = run;\n      try { return await run; } finally { delete inflight[key]; }\n    }\n  };\n  return acc;\n}, {});\n\non(EVENT_NAMES.request, ({ source, action, info } = {}) => {\n  if (!apis[source] || action !== 'musicUrl') return Promise.reject('不支持');\n  if (!qualitys[source]?.[info?.type]) return Promise.reject(`不支持的音质: ${info?.type}`);\n  return apis[source].musicUrl(info.musicInfo, info.type).catch(e => Promise.reject(e.message));\n});\n\nsend(EVENT_NAMES.inited, { openDevTools: false, sources });";

var AES_KEY = "e82ckenh8dichen8";
// 音质档位：由插件 [Argument] quality 参数传入（$argument.quality），未传时默认 无损(flac)
var QUALITY_MAP = {
  "标准": "128k",
  "极高": "320k",
  "无损": "flac",
  "高解析度无损": "hires",
  "高清臻音": "jyeffect",
  "臻音全景声": "vivid",
  "沉浸环绕声": "sky",
  "超清母带": "jymaster",
  "臻音": "hires",
  "母带": "jymaster",
  "环绕音": "sky"
};
var QUALITY_META = {
  "128k": { level: "standard", br: 128000 },
  "320k": { level: "exhigh", br: 320000 },
  "flac": { level: "lossless", br: 999000 },
  "hires": { level: "hires", br: 1500000 },
  "jyeffect": { level: "jyeffect", br: 2000000 },
  "vivid": { level: "vivid", br: 2500000 },
  "sky": { level: "sky", br: 2500000 },
  "jymaster": { level: "jymaster", br: 3000000 },
  "master": { level: "jymaster", br: 2500000 },
  "atmos": { level: "jyeffect", br: 2000000 }
};
var DEFAULT_QUALITY = "flac";

function currentQuality() {
  try {
    var a = (typeof $argument !== "undefined") ? $argument : null;
    if (a && typeof a === "object" && a.quality) return QUALITY_MAP[String(a.quality)] || DEFAULT_QUALITY;
    if (typeof a === "string" && a) return QUALITY_MAP[a] || DEFAULT_QUALITY;
  } catch (e) {}
  return DEFAULT_QUALITY;
}

function keyBytes() { var a = new Uint8Array(16); for (var i = 0; i < 16; i++) a[i] = AES_KEY.charCodeAt(i) & 0xff; return a; }
function strToBytes(s) { var a = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i) & 0xff; return a; }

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

function httpGet(url, headers, timeout, cb) {
  var settled = false;
  var timer = setTimeout(function () { if (!settled) { settled = true; cb(new Error("timeout")); } }, timeout || 6000);
  $httpClient.get({ url: url, headers: headers || {}, timeout: timeout || 6000 }, function (err, resp, data) {
    if (settled) return; settled = true;
    try { clearTimeout(timer); } catch (e) {}
    if (err) return cb(err instanceof Error ? err : new Error(String(err)));
    cb(null, data);
  });
}

// ---------------- 洛雪音源运行时垫片（只跑 wy 源） ----------------
var lxHandlers = {};
var lxReady = false;

function setupLx() {
  if (lxReady) return;
  lxReady = true;
  globalThis.lx = {
    EVENT_NAMES: { request: "request", inited: "inited", updateInfo: "updateInfo" },
    version: "2.0.0",
    env: "mobile",
    currentScriptInfo: { name: "helloworld", description: "", version: "260925", author: "hello world", homepage: SRC_URL, rawScript: "" },
    on: function (ev, fn) { lxHandlers[ev] = fn; },
    send: function () {},
    utils: {},
    request: function (url, options, callback) {
      options = options || {};
      var method = String(options.method || "GET").toUpperCase();
      var headers = options.headers || {};
      var body = options.body;
      if (body !== undefined && typeof body !== "string") { body = JSON.stringify(body); if (!headers["Content-Type"] && !headers["content-type"]) headers["Content-Type"] = "application/json"; }
      var settled = false;
      var timer = setTimeout(function () { if (!settled) { settled = true; callback(new Error("timeout")); } }, 5000);
      var opts = { url: url, headers: headers, timeout: 5000 };
      if (body !== undefined) opts.body = body;
      var fn = $httpClient[method.toLowerCase()] || $httpClient.get;
      fn(opts, function (err, resp, data) {
        if (settled) return; settled = true;
        try { clearTimeout(timer); } catch (e) {}
        if (err) return callback(err instanceof Error ? err : new Error(String(err)));
        callback(null, { statusCode: (resp && (resp.status || resp.statusCode)) || 200, headers: (resp && resp.headers) || {}, body: data, url: url });
      });
    }
  };
  try { (new Function(LX_CODE))(); } catch (e) { console.log("ncm_wy lx load err: " + e); }
}

function resolveWy(id, cb) {
  var h = lxHandlers.request;
  if (!h) return cb(null);
  var sid = String(id);
  var info = { songmid: sid, id: sid, hash: sid, songId: sid };
  var p;
  try { p = h({ source: "wy", action: "musicUrl", info: { type: currentQuality(), musicInfo: info } }); }
  catch (e) { return cb(null); }
  Promise.resolve(p).then(function (u) { cb(typeof u === "string" && /^https?:\/\//.test(u) ? u : null); }).catch(function (e) { console.log("ncm_wy fail " + sid + ": " + (e && e.message ? e.message : e)); cb(null); });
}

// 灰色歌曲原响应 time=0，取一次网易云自己的歌曲详情补时长（只走网易云接口）
function fillDuration(it, wasTrial, cb) {
  if (!wasTrial && it.time && it.time > 0) return cb();
  httpGet("https://music.163.com/api/song/detail/?ids=%5B" + it.id + "%5D", { "User-Agent": "Mozilla/5.0", "Referer": "https://music.163.com/" }, 5000, function (err, data) {
    if (!err) {
      try { var s = JSON.parse(data).songs[0]; if (s && s.duration) it.time = s.duration; } catch (e) {}
    }
    cb();
  });
}

function patchItem(it, url) {
  var isFlac = /\.flac(\?|$)/i.test(url);
  var q = currentQuality();
  var meta = QUALITY_META[q] || QUALITY_META[DEFAULT_QUALITY];
  it.url = url;
  it.code = 200;
  it.size = 0;
  it.md5 = fakeMd5(String(it.id));
  if (isFlac) {
    it.br = meta.br;
    it.type = "flac";
    it.encodeType = "flac";
    it.level = meta.level;
  } else {
    it.br = (q === "128k") ? 128000 : 320000;
    it.type = "mp3";
    it.encodeType = "mp3";
    it.level = (q === "128k") ? "standard" : "exhigh";
  }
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
  var pending = data.length, changed = false;
  data.forEach(function (it) {
    if (!it || it.id === undefined) { if (--pending === 0) cb(changed); return; }
    // 无版权灰歌（code 404 且无 url）wy 源也解析不了，直接放行避免等待
    if (!it.url && it.code === 404) { if (--pending === 0) cb(changed); return; }
    var wasTrial = !!(it.freeTrialInfo);
    resolveWy(it.id, function (url) {
      if (!url) { if (--pending === 0) cb(changed); return; }
      patchItem(it, url);
      fillDuration(it, wasTrial, function () {
        changed = true;
        console.log("ncm_wy: " + it.id + " -> " + url.slice(0, 60));
        if (--pending === 0) cb(changed);
      });
    });
  });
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

setupLx();
main();
