// 网易云音乐 本地 VIP / SVIP（去除非 VIP 提示、换音质弹窗）
// 处理接口：
//   1. /xeapi/song/enhance/privilege          —— 歌曲权限：VIP 歌曲标记为可播/可下载
//   2. /xeapi/v3/song/detail、/api(/v3)?/song/detail —— 歌曲详情里的 privileges / fee
//   3. /eapi/link/scene/show/resource/scene-code/player —— 播放页资源位：去掉「正在试听 / 开通VIP」浮层、VIP 收银台弹窗、看广告续时长
//   4. /xeapi/vipauth/app/interests/auth/query —— 权益鉴权：改为可用
//   5. /xeapi/v1/user/detail/*                —— 个人资料 vipType 改为黑胶 VIP
//   6. /xeapi/vipauth/app/auth/query          —— 权益鉴权总查询（音质/音效资源位）全部改为可用
//   7. /xeapi/privilege/song/charge/info      —— 歌曲各档位收费信息全部改为免费
//   8. /xeapi/v1/user/info                    —— viptype / expiretime 改为黑胶 VIP
//   9. /eapi/music-vip-membership/client/vip/info、/xeapi/music-vip-membership/cashier/info —— 会员状态改为已开通（含 SVIP redplus）
//  10. /xeapi/user/page/pretend/info          —— vip 改为 true
//  11. /xeapi/usertool/sound/queryAllSound    —— 音效权益 vipAuthRespItem 改为可用
// 响应体可能是 AES-128-ECB(gzip) 加密或明文 JSON，按原格式回写。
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

function patchPrivilege(p) {
  if (!p || typeof p !== "object") return false;
  // 只处理版权正常(st===0)的歌；无版权灰歌(st<0)保持原样，避免列表显示可播但实际放不出来
  if (p.st !== 0) return false;
  var changed = false;
  var maxPl = Math.max(Number(p.pl) || 0, 999000);
  var maxDl = Math.max(Number(p.dl) || 0, 999000);
  var maxFl = Math.max(Number(p.fl) || 0, 999000);
  var maxBr = Math.max(Number(p.maxbr) || 0, 999000);
  if (p.fee !== 0) { p.fee = 0; changed = true; }
  if (p.payed !== 0) { p.payed = 0; changed = true; }
  if (p.toast !== false) { p.toast = false; changed = true; }
  if (p.preSell !== false) { p.preSell = false; changed = true; }
  if (p.flag !== 0) { p.flag = 0; changed = true; }
  if (p.pl !== maxPl) { p.pl = maxPl; changed = true; }
  if (p.dl !== maxDl) { p.dl = maxDl; changed = true; }
  if (p.fl !== maxFl) { p.fl = maxFl; changed = true; }
  if (p.maxbr !== maxBr) { p.maxbr = maxBr; changed = true; }
  if (p.playMaxbr !== maxBr) { p.playMaxbr = maxBr; changed = true; }
  if (p.downloadMaxbr !== maxBr) { p.downloadMaxbr = maxBr; changed = true; }
  if (p.plLevel !== "lossless") { p.plLevel = "lossless"; changed = true; }
  if (p.dlLevel !== "lossless") { p.dlLevel = "lossless"; changed = true; }
  if (p.flLevel !== "lossless") { p.flLevel = "lossless"; changed = true; }
  if (p.maxBrLevel !== "lossless") { p.maxBrLevel = "lossless"; changed = true; }
  if (p.playMaxBrLevel !== "lossless") { p.playMaxBrLevel = "lossless"; changed = true; }
  if (p.downloadMaxBrLevel !== "lossless") { p.downloadMaxBrLevel = "lossless"; changed = true; }
  if (p.sp !== 7) { p.sp = 7; changed = true; }
  if (p.cp !== 1) { p.cp = 1; changed = true; }
  if (p.subp !== 1) { p.subp = 1; changed = true; }
  if (p.cs !== false) { p.cs = false; changed = true; }
  if (p.freeTrialPrivilege) {
    p.freeTrialPrivilege.resConsumable = false;
    p.freeTrialPrivilege.userConsumable = false;
    p.freeTrialPrivilege.listenType = null;
    p.freeTrialPrivilege.cannotListenReason = null;
    p.freeTrialPrivilege.playReason = null;
    p.freeTrialPrivilege.freeLimitTagType = null;
    changed = true;
  }
  if (Array.isArray(p.chargeInfoList)) {
    for (var i = 0; i < p.chargeInfoList.length; i++) {
      var c = p.chargeInfoList[i];
      if (c && c.chargeType !== 0) { c.chargeType = 0; c.chargeUrl = null; c.chargeMessage = null; changed = true; }
    }
  }
  return changed;
}

function patchPrivilegeList(list) {
  if (!Array.isArray(list)) return false;
  var changed = false;
  for (var i = 0; i < list.length; i++) {
    if (patchPrivilege(list[i])) changed = true;
  }
  return changed;
}

var VIP_HINT_CODES = ["player_bottom_toast", "TsPopup", "player_top_right_rcmd_toast", "player_dialog", "player_vinyl_float_guide", "player_top_right_rcmd_bubble_toast"];
var VIP_HINT_KEYS = ["ReactNativeVip", "rn-vip", "vip_layer", "cashier", "正在试听", "续时长", "tsBubbleGuideNewStyleChannel", "playerIncentiveAdViewChannel", "motivationAd", "VIP¥", "开通黑胶", "开通VIP"];

function isVipHint(h) {
  var s = "";
  try { s = JSON.stringify(h); } catch (e) { return false; }
  for (var i = 0; i < VIP_HINT_CODES.length; i++) {
    if (s.indexOf(VIP_HINT_CODES[i]) >= 0) return true;
  }
  for (var j = 0; j < VIP_HINT_KEYS.length; j++) {
    if (s.indexOf(VIP_HINT_KEYS[j]) >= 0) return true;
  }
  return false;
}

function stripPlayerVipPrompts(json) {
  var d = json && json.data;
  if (!d) return false;
  var changed = false;
  if (Array.isArray(d.hints)) {
    for (var i = d.hints.length - 1; i >= 0; i--) {
      if (isVipHint(d.hints[i])) { d.hints.splice(i, 1); changed = true; }
    }
  }
  if (Array.isArray(d.exclusivePositionCodes)) {
    for (var j = d.exclusivePositionCodes.length - 1; j >= 0; j--) {
      var c = d.exclusivePositionCodes[j];
      if (VIP_HINT_CODES.indexOf(c) >= 0) { d.exclusivePositionCodes.splice(j, 1); changed = true; }
    }
  }
  return changed;
}

function patchInterests(json) {
  var arr = json && json.data;
  if (!Array.isArray(arr)) return false;
  var changed = false;
  for (var i = 0; i < arr.length; i++) {
    var it = arr[i];
    if (!it || !it.authResp) continue;
    var ar = it.authResp.authResult;
    if (ar && typeof ar === "object") {
      if (ar.canUse !== true) { ar.canUse = true; changed = true; }
      if (ar.canShow !== true) { ar.canShow = true; changed = true; }
      if (ar.canNoUseReasonCode !== 0) { ar.canNoUseReasonCode = 0; changed = true; }
      if (ar.canNotUseGuideContent !== null) { ar.canNotUseGuideContent = null; changed = true; }
    }
  }
  return changed;
}

function patchUserDetail(json) {
  if (json && json.profile && typeof json.profile === "object") {
    if (json.profile.vipType !== 11) { json.profile.vipType = 11; return true; }
  }
  return false;
}


function futureTs() { return Date.now() + 365 * 86400000; }

// 权益鉴权总查询（换音质/音效弹「开通VIP/SVIP」主要来源）：全部改为可用
function patchAuthQuery(json) {
  var arr = json && json.data;
  if (!Array.isArray(arr)) return false;
  var changed = false;
  for (var i = 0; i < arr.length; i++) {
    var it = arr[i];
    if (!it || typeof it !== "object") continue;
    if (it.canUse !== true) { it.canUse = true; changed = true; }
    if (it.canNotUseReasonCode !== 0) { it.canNotUseReasonCode = 0; changed = true; }
    if (!it.expireTime || it.expireTime < Date.now()) { it.expireTime = futureTs(); changed = true; }
    if (!it.leftTime || it.leftTime < 86400000) { it.leftTime = 31536000000; changed = true; }
  }
  return changed;
}

// 歌曲各档位收费信息：全部改为免费（chargeType=1 会触发换音质付费弹窗）
function patchChargeInfo(json) {
  var arr = json && json.data;
  if (!Array.isArray(arr)) return false;
  var changed = false;
  for (var i = 0; i < arr.length; i++) {
    var it = arr[i];
    if (!it || !Array.isArray(it.songRateChargeInfos)) continue;
    for (var j = 0; j < it.songRateChargeInfos.length; j++) {
      var c = it.songRateChargeInfos[j];
      if (!c) continue;
      if (c.chargeType !== 0) { c.chargeType = 0; changed = true; }
      if (c.chargeUrl !== null) { c.chargeUrl = null; changed = true; }
      if (c.chargeMessage !== null) { c.chargeMessage = null; changed = true; }
    }
  }
  return changed;
}

// /xeapi/v1/user/info：viptype=0 非VIP → 11 黑胶VIP
function patchUserInfo(json) {
  var changed = false;
  if (json.viptype !== 11) { json.viptype = 11; changed = true; }
  if (!json.expiretime || json.expiretime < Date.now()) { json.expiretime = futureTs(); changed = true; }
  return changed;
}

// /eapi/music-vip-membership/client/vip/info：客户端 VIP 状态
function patchClientVipInfo(json) {
  var d = json && json.data;
  if (!d || typeof d !== "object") return false;
  var changed = false;
  var fut = futureTs();
  ["musicPackage", "associator", "voiceBookVip", "redplus"].forEach(function (k) {
    var o = d[k];
    if (!o || typeof o !== "object") return;
    if (!o.expireTime || o.expireTime < Date.now()) { o.expireTime = fut; changed = true; }
    if (k === "redplus" && (o.vipLevel || 0) < 1) { o.vipLevel = 1; changed = true; }
  });
  if (Array.isArray(d.userVipStatus) && d.userVipStatus.indexOf(15) < 0) { d.userVipStatus.push(15); changed = true; }
  return changed;
}

// /xeapi/music-vip-membership/cashier/info：账号 VIP 类型 + SVIP(redplus)
function patchCashierInfo(json) {
  var d = json && json.data;
  if (!d || typeof d !== "object") return false;
  var changed = false;
  var fut = futureTs();
  if (d.vip && typeof d.vip === "object") {
    var rp = d.vip.redplus;
    if (rp && typeof rp === "object") {
      if (!rp.expireTime || rp.expireTime < Date.now()) { rp.expireTime = fut; changed = true; }
      if ((rp.vipLevel || 0) < 1) { rp.vipLevel = 1; changed = true; }
    }
    if (Array.isArray(d.vip.userVipStatus) && d.vip.userVipStatus.indexOf(15) < 0) { d.vip.userVipStatus.push(15); changed = true; }
  }
  var u = d.user;
  if (u && typeof u === "object") {
    if (u.account && typeof u.account === "object" && u.account.vipType !== 11) { u.account.vipType = 11; changed = true; }
    if (u.profile && typeof u.profile === "object" && u.profile.vipType !== 11) { u.profile.vipType = 11; changed = true; }
  }
  return changed;
}

// /xeapi/user/page/pretend/info：vip=false → true
function patchPretend(json) {
  var d = json && json.data;
  if (!d || typeof d !== "object") return false;
  if (d.vip !== true) { d.vip = true; return true; }
  return false;
}

// /xeapi/usertool/sound/queryAllSound：音效权益 vipAuthRespItem
function patchSoundList(json) {
  var arr = json && json.data;
  if (!Array.isArray(arr)) return false;
  var changed = false;
  for (var i = 0; i < arr.length; i++) {
    var it = arr[i];
    if (!it || !it.vipAuthRespItem || !it.vipAuthRespItem.authResult) continue;
    var ar = it.vipAuthRespItem.authResult;
    if (ar.canUse !== true) { ar.canUse = true; changed = true; }
    if (ar.canShow !== true) { ar.canShow = true; changed = true; }
    if (ar.canNoUseReasonCode !== 0) { ar.canNoUseReasonCode = 0; changed = true; }
    if (ar.canNotUseGuideContent !== null) { ar.canNotUseGuideContent = null; changed = true; }
  }
  return changed;
}

function handle(json, url) {
  var changed = false;
  if (/\/song\/enhance\/privilege/.test(url)) {
    if (patchPrivilegeList(json.data)) changed = true;
  }
  if (/\/song\/detail/.test(url)) {
    if (patchPrivilegeList(json.privileges)) changed = true;
    if (Array.isArray(json.songs)) {
      for (var i = 0; i < json.songs.length; i++) {
        var s = json.songs[i];
        if (!s || typeof s !== "object") continue;
        if (s.st === 0 && s.fee !== 0) { s.fee = 0; changed = true; }
        if (s.privilege && patchPrivilege(s.privilege)) changed = true;
      }
    }
  }
  if (/scene\/show\/resource\/scene-code\/player/.test(url)) {
    if (stripPlayerVipPrompts(json)) changed = true;
  }
  if (/vipauth\/app\/interests\/auth\/query/.test(url)) {
    if (patchInterests(json)) changed = true;
  }
  if (/\/v1\/user\/detail/.test(url)) {
    if (patchUserDetail(json)) changed = true;
  }
  if (/vipauth\/app\/auth\/query/.test(url)) {
    if (patchAuthQuery(json)) changed = true;
  }
  if (/privilege\/song\/charge\/info/.test(url)) {
    if (patchChargeInfo(json)) changed = true;
  }
  if (/\/v1\/user\/info/.test(url)) {
    if (patchUserInfo(json)) changed = true;
  }
  if (/music-vip-membership\/client\/vip\/info/.test(url)) {
    if (patchClientVipInfo(json)) changed = true;
  }
  if (/music-vip-membership\/cashier\/info/.test(url)) {
    if (patchCashierInfo(json)) changed = true;
  }
  if (/user\/page\/pretend\/info/.test(url)) {
    if (patchPretend(json)) changed = true;
  }
  if (/usertool\/sound\/queryAllSound/.test(url)) {
    if (patchSoundList(json)) changed = true;
  }
  return changed;
}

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
  var url = ($request && $request.url) || "";
  var d = parseBody(body);
  if (!d || !d.json) return null;
  if (!handle(d.json, url)) return null;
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
  console.log("ncm_vip error: " + (e && e.message ? e.message : e));
  $done({});
}
