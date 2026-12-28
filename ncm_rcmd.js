// 网易云音乐 推荐页 去广告脚本
// 接口：POST https://interface3.music.163.com/eapi/link/page/rcmd/resource/show
// 原理：响应体可能是 AES-128-ECB(密钥 e82ckenh8dichen8) 加密的 gzip JSON，也可能是明文 JSON。
//       解密(或直接读取) -> 移除带 fromAd/showAdTag/typeTitle=广告 的条目（含整个广告 banner 区块）-> 按原格式回写。
var KEY_STR = "e82ckenh8dichen8";

function keyBytes() {
  var a = new Uint8Array(16);
  for (var i = 0; i < 16; i++) a[i] = KEY_STR.charCodeAt(i) & 0xff;
  return a;
}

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

function toBytes(body) {
  if (typeof body === "string") {
    var arr = [];
    for (var i = 0; i < body.length; i++) arr.push(body.charCodeAt(i) & 0xff);
    return new Uint8Array(arr);
  }
  if (body && body.byteLength !== undefined && body.length === undefined) return new Uint8Array(body);
  return body;
}

function isAdItem(o) {
  if (!o || typeof o !== "object") return false;
  if (o.fromAd === true || o.showAdTag === true) return true;
  if (o.typeTitle === "广告") return true;
  if (o.adInfo || o.adDispatchJson) return true;
  return false;
}

function strip(o) {
  var changed = false;
  if (Array.isArray(o)) {
    for (var i = o.length - 1; i >= 0; i--) {
      if (isAdItem(o[i])) { o.splice(i, 1); changed = true; }
      else if (strip(o[i])) changed = true;
    }
  } else if (o && typeof o === "object") {
    for (var k in o) {
      if (!Object.prototype.hasOwnProperty.call(o, k)) continue;
      if (strip(o[k])) changed = true;
    }
  }
  return changed;
}

function processBody(d) {
  var changed = false;
  var data = d && d.data;
  if (data && Array.isArray(data.blocks)) {
    for (var i = data.blocks.length - 1; i >= 0; i--) {
      var b = data.blocks[i];
      var nd = b && b.nativeData;
      if (nd && Array.isArray(nd.banners)) {
        var before = nd.banners.length;
        for (var j = nd.banners.length - 1; j >= 0; j--) {
          if (isAdItem(nd.banners[j])) nd.banners.splice(j, 1);
        }
        if (nd.banners.length !== before) changed = true;
        // 整个 banner 区块都是广告时，直接把区块摘掉，避免页面留空白
        if (before > 0 && nd.banners.length === 0) { data.blocks.splice(i, 1); continue; }
      }
      // 下面 strip(data) 会完整递归整棵 JSON 树，这里不再对每个 block 重复遍历
    }
  }
  if (strip(data)) changed = true;
  return changed;
}

// 返回 {json, encrypted, gzip} 或 null
function parseBody(body) {
  var isStr = typeof body === "string";
  var bytes = toBytes(body);
  try {
    var dec = $crypto.aes.decrypt(bytes, { mode: "ecb", key: keyBytes(), padding: "pkcs7" });
    if (dec && dec.ciphertext) dec = dec.ciphertext;
    if (dec && dec.length) {
      var plain = dec, gzip = false;
      if (plain[0] === 0x1f && plain[1] === 0x8b) { plain = $utils.ungzip(plain); gzip = true; }
      var text = utf8Decode(plain);
      var json = JSON.parse(text);
      return { json: json, encrypted: true, gzip: gzip };
    }
  } catch (e1) {}
  var rawText = isStr ? body : utf8Decode(bytes);
  return { json: JSON.parse(rawText), encrypted: false, gzip: false };
}

function main() {
  var body = $response && $response.body;
  if (!body) return null;
  var d = parseBody(body);
  if (!d || !d.json) return null;
  if (!processBody(d.json)) return null;
  if (d.encrypted) {
    var out = utf8Encode(JSON.stringify(d.json));
    if (d.gzip) out = $utils.gzip(out);
    var enc = $crypto.aes.encrypt(out, { mode: "ecb", key: keyBytes(), padding: "pkcs7" });
    if (enc && enc.ciphertext) enc = enc.ciphertext;
    return { body: enc };
  }
  return { body: JSON.stringify(d.json) };
}

try {
  var res = main();
  if (res) $done(res);
  else $done({});
} catch (e) {
  console.log("ncm_rcmd error: " + (e && e.message ? e.message : e));
  $done({});
}
