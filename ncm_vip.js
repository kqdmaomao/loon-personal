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
//   9. /eapi/music-vip-membership/client/vip/info、/xeapi/music-vip-membership/cashier/info —— 会员状态改为已开通（黑胶VIP + 黑胶SVIP redplus，补齐 userVipStatus，所有套餐 vipCode/expireTime/vipLevel 都改写）
//  10. /xeapi/user/page/pretend/info          —— vip 改为 true
//  11. /xeapi/usertool/sound/queryAllSound    —— 音效权益 vipAuthRespItem 改为可用
//  12. 我的页营销文案改为已开通 SVIP 的样式：
//      /xeapi/vipnewcenter/app/resource/newaccountpage、/xeapi/vipnewcenter/app/resource/common/list、
//      /xeapi/resniche/mypage/price、/eapi/delivery/batch-deliver 等（把「¥3.8续费 / 开通 / 已失效 / 限时福利」等文案替换成 SVIP 尊享文案）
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


// 会员到期时间统一写成 2088-12-31 23:59:59（+08:00），不要按当前时间 +1 年
var VIP_EXPIRE_TS = 3755347199000;
function futureTs() { return VIP_EXPIRE_TS; }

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
  var fut = futureTs();
  if (json.viptype !== 11) { json.viptype = 11; changed = true; }
  if (!json.expiretime || json.expiretime < Date.now()) { json.expiretime = fut; changed = true; }
  if ("backupExpireTime" in json && (!json.backupExpireTime || json.backupExpireTime < Date.now())) { json.backupExpireTime = fut; changed = true; }
  return changed;
}

// 单个套餐对象：vipCode 为 0 时补上正确编码，到期时间/等级不足时拉满
function ensureVipPkg(o, code, level) {
  if (!o || typeof o !== "object") return false;
  var changed = false;
  var fut = futureTs();
  if (!o.vipCode && code) { o.vipCode = code; changed = true; }
  if (!o.expireTime || o.expireTime < Date.now()) { o.expireTime = fut; changed = true; }
  if ((Number(o.vipLevel) || 0) < level) { o.vipLevel = level; changed = true; }
  return changed;
}

function ensureVipStatusList(arr) {
  var changed = false;
  if (!Array.isArray(arr)) return false;
  if (arr.indexOf(10) < 0) { arr.push(10); changed = true; }
  if (arr.indexOf(15) < 0) { arr.push(15); changed = true; }
  return changed;
}

// /eapi/music-vip-membership/client/vip/info：客户端 VIP 状态
// 该接口对没有 SVIP 的账号根本不返回 redplus / userVipStatus，客户端会判定为非 SVIP / 非会员，
// 所以这里要主动补齐 redplus（vipCode 300）与 userVipStatus [10,15]
function patchClientVipInfo(json) {
  var d = json && json.data;
  if (!d || typeof d !== "object") return false;
  var changed = false;
  if (ensureVipPkg(d.musicPackage, 220, 5)) changed = true;
  if (ensureVipPkg(d.associator, 100, 5)) changed = true;
  if (!d.redplus || typeof d.redplus !== "object") {
    d.redplus = { vipCode: 300, expireTime: futureTs(), iconUrl: null, dynamicIconUrl: null, vipLevel: 5, isSign: false, isSignDeduct: false, isSignIap: false, isSignIapDeduct: false };
    changed = true;
  } else if (ensureVipPkg(d.redplus, 300, 5)) changed = true;
  if (!Array.isArray(d.userVipStatus)) { d.userVipStatus = [10, 15]; changed = true; }
  else if (ensureVipStatusList(d.userVipStatus)) changed = true;
  if ((Number(d.redVipLevel) || 0) < 5) { d.redVipLevel = 5; changed = true; }
  return changed;
}

// /xeapi/music-vip-membership/cashier/info：账号 VIP 类型 + SVIP(redplus)
// 过期账号这里 musicPackage / associator / redplus 全部是 vipCode 0 / expireTime 0 / vipLevel 0，
// 「边听边存 → 会员专属曲库歌曲」等开关就是靠这个接口校验会员，所以每个套餐都要改写
function patchCashierInfo(json) {
  var d = json && json.data;
  if (!d || typeof d !== "object") return false;
  var changed = false;
  var v = d.vip;
  if (v && typeof v === "object") {
    if (ensureVipPkg(v.musicPackage, 220, 5)) changed = true;
    if (ensureVipPkg(v.associator, 100, 5)) changed = true;
    if (ensureVipPkg(v.redplus, 300, 5)) changed = true;
    if ((Number(v.redVipLevel) || 0) < 5) { v.redVipLevel = 5; changed = true; }
    if (!Array.isArray(v.userVipStatus)) { v.userVipStatus = [10, 15]; changed = true; }
    else if (ensureVipStatusList(v.userVipStatus)) changed = true;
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

// ---------- 我的页营销文案 → 已开通 SVIP 的样式 ----------
var SVIP_AD_TITLE = "黑胶SVIP 尊享中";
var SVIP_AD_SUBTITLE = "已解锁 20+ 项 SVIP 专属特权";
var SVIP_AD_BUTTON = "SVIP 会员中心";
var SVIP_AD_GUIDE_TITLE = "黑胶SVIP 专属权益已全部解锁";
var SVIP_AD_GUIDE_BUTTON = "查看";
var SVIP_CAROUSELS = ["黑胶SVIP 已开通", "尊享 20+ 项 SVIP 专属特权", "Hi-Res 无损音质 | 多终端畅听", "百张付费专辑免费听", "会员书库畅听 | 杜比全景声"];

function isAdText(s) {
  if (typeof s !== "string") return false;
  if (!s || s.length > 60) return false;
  if (/https?:\/\/|orpheus:\/\//.test(s)) return false;
  return /¥|续费|开通|已失效|回归|限时福利|立抢|打卡|VIP期待|试听/.test(s);
}

// 递归替换营销对象里的 title / subTitle / buttonText / buttonTitle（只动命中营销特征的文案，跳过 URL 与 logContext）
function patchAdObject(o, depth) {
  if (!o || typeof o !== "object" || depth > 5) return false;
  var changed = false;
  if (Array.isArray(o)) {
    for (var i = 0; i < o.length; i++) {
      var el = o[i];
      if (el && typeof el === "object") { if (patchAdObject(el, depth + 1)) changed = true; }
    }
    return changed;
  }
  if (typeof o.title === "string" && isAdText(o.title)) {
    var guide = /限时|福利|享会员|立抢/.test(o.title);
    var nt = guide ? SVIP_AD_GUIDE_TITLE : SVIP_AD_TITLE;
    if (o.title !== nt) { o.title = nt; changed = true; }
    if (typeof o.subTitle === "string" && o.subTitle !== SVIP_AD_SUBTITLE) { o.subTitle = SVIP_AD_SUBTITLE; changed = true; }
    if (typeof o.buttonText === "string") {
      var nb = guide ? SVIP_AD_GUIDE_BUTTON : SVIP_AD_BUTTON;
      if (o.buttonText !== nb) { o.buttonText = nb; changed = true; }
    }
  } else {
    if (typeof o.subTitle === "string" && isAdText(o.subTitle) && o.subTitle !== SVIP_AD_SUBTITLE) { o.subTitle = SVIP_AD_SUBTITLE; changed = true; }
    if (typeof o.buttonText === "string" && isAdText(o.buttonText) && o.buttonText !== SVIP_AD_BUTTON) { o.buttonText = SVIP_AD_BUTTON; changed = true; }
    if (typeof o.buttonTitle === "string" && isAdText(o.buttonTitle) && o.buttonTitle !== SVIP_AD_BUTTON) { o.buttonTitle = SVIP_AD_BUTTON; changed = true; }
    if (typeof o.text === "string" && isAdText(o.text)) {
      var ntx = /¥|开通|续费/.test(o.text) ? SVIP_AD_BUTTON : o.text;
      if (ntx !== o.text) { o.text = ntx; changed = true; }
    }
  }
  // 播放页试听浮层（batch-deliver 12/13/18/39 等资源位）：leftText / rightText
  if (typeof o.leftText === "string" && isAdText(o.leftText)) {
    var nl = /试听/.test(o.leftText) ? (/[，,]$/.test(o.leftText) ? "黑胶SVIP，" : "黑胶SVIP") : o.leftText;
    if (nl !== o.leftText) { o.leftText = nl; changed = true; }
  }
  if (typeof o.rightText === "string" && isAdText(o.rightText)) {
    var nr = /¥|畅听整月/.test(o.rightText) ? "尊享无损音质" : (/完整版/.test(o.rightText) ? "尊享完整版" : "已全部解锁");
    if (o.rightText !== nr) { o.rightText = nr; changed = true; }
  }
  for (var k in o) {
    if (!Object.prototype.hasOwnProperty.call(o, k)) continue;
    if (k === "logContext" || k === "url" || k === "jumpUrl" || k === "buttonJumpUrl" || k === "imgUrl" || k === "iconUrl" || k === "dynamicIconUrl") continue;
    var v = o[k];
    if (v && typeof v === "object") { if (patchAdObject(v, depth + 1)) changed = true; }
  }
  return changed;
}

// /xeapi/vipnewcenter/app/resource/newaccountpage：我的页会员卡片
function patchNewAccountPage(json) {
  var d = json && json.data;
  if (!d || typeof d !== "object") return false;
  var changed = false;
  var st = d.subTitle;
  if (st && typeof st === "object") {
    var ok = Array.isArray(st.carousels) && st.carousels.length === SVIP_CAROUSELS.length;
    if (ok) {
      for (var i = 0; i < SVIP_CAROUSELS.length; i++) { if (st.carousels[i] !== SVIP_CAROUSELS[i]) { ok = false; break; } }
    }
    if (!ok) { st.carousels = SVIP_CAROUSELS.slice(); changed = true; }
    if (st.hasRedot !== false) { st.hasRedot = false; changed = true; }
  }
  var bt = d.buttonTitle;
  if (bt && typeof bt === "object") {
    if (bt.title !== SVIP_AD_BUTTON) { bt.title = SVIP_AD_BUTTON; changed = true; }
    var jurl = "orpheus://rnpage?component=rn-vip-center&mainProcessCompat=1&referer=account";
    if (bt.jumpUrl !== jurl) { bt.jumpUrl = jurl; changed = true; }
  }
  return changed;
}

// /xeapi/vipnewcenter/app/resource/common/list：contentList 里是 JSON 字符串
function patchCommonList(json) {
  var d = json && json.data;
  if (!d || !Array.isArray(d.contentList)) return false;
  var changed = false;
  for (var i = 0; i < d.contentList.length; i++) {
    var raw = d.contentList[i];
    if (typeof raw !== "string") continue;
    try {
      var obj = JSON.parse(raw);
      if (!obj || typeof obj !== "object") continue;
      var ch = false;
      if (typeof obj.title === "string" && isAdText(obj.title)) { obj.title = "👑 黑胶SVIP 权益已全部解锁"; ch = true; }
      if (typeof obj.buttonText === "string" && isAdText(obj.buttonText)) { obj.buttonText = "查看"; ch = true; }
      if (ch) { d.contentList[i] = JSON.stringify(obj); changed = true; }
    } catch (e) {}
  }
  return changed;
}

// /xeapi/resniche/mypage/price：我的页「¥4续费」价格标签
function patchMypagePrice(json) {
  var d = json && json.data;
  if (!d || typeof d !== "object") return false;
  var changed = false;
  if (typeof d.text === "string" && isAdText(d.text)) {
    if (d.text !== "黑胶SVIP 尊享中") { d.text = "黑胶SVIP 尊享中"; changed = true; }
  }
  if ("textHighlight" in d && d.textHighlight !== "") { d.textHighlight = ""; changed = true; }
  return changed;
}

// /xeapi/resniche/mypage/vip/icon/info/get：我的页 VIP 图标位
// 非会员时下发 nonVipButton.text="3.8元开通VIP"、abTestResultDto.priceText="¥3.8开通"
function patchVipIconInfo(json) {
  var d = json && json.data;
  if (!d || typeof d !== "object") return false;
  var changed = false;
  var nb = d.nonVipButton;
  if (nb && typeof nb === "object") {
    if (nb.text !== SVIP_AD_BUTTON) { nb.text = SVIP_AD_BUTTON; changed = true; }
    var jurl = "orpheus://rnpage?component=rn-vip-center&mainProcessCompat=1";
    if (nb.jumpUrl !== jurl) { nb.jumpUrl = jurl; changed = true; }
  }
  var ab = d.abTestResultDto;
  if (ab && typeof ab === "object" && typeof ab.priceText === "string") {
    if (ab.priceText !== "SVIP 已开通") { ab.priceText = "SVIP 已开通"; changed = true; }
  }
  return changed;
}

// /xeapi/batch：聚合接口，子响应以 "/api/..." 为 key（如 /api/music-vip-membership/client/vip/info），
// 逐个按子路径再走一遍 handle()，避免聚合包把未改写的原始会员信息带给 App
function patchBatch(json) {
  if (!json || typeof json !== "object") return false;
  var changed = false;
  var keys = Object.keys(json);
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    if (k.charAt(0) !== "/") continue;
    var sub = json[k];
    if (!sub || typeof sub !== "object") continue;
    if (handle(sub, k)) changed = true;
  }
  return changed;
}

function handle(json, url) {
  var changed = false;
  if (/\/(xeapi|eapi|api)\/batch(\?|$)/.test(url)) {
    if (patchBatch(json)) changed = true;
  }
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
  if (/vipnewcenter\/app\/resource\/newaccountpage/.test(url)) {
    if (patchNewAccountPage(json)) changed = true;
  }
  if (/vipnewcenter\/app\/resource\/common\/list/.test(url)) {
    if (patchCommonList(json)) changed = true;
  }
  if (/resniche\/mypage\/price/.test(url)) {
    if (patchMypagePrice(json)) changed = true;
  }
  if (/resniche\/mypage\/vip\/icon\/info\/get/.test(url)) {
    if (patchVipIconInfo(json)) changed = true;
  }
  if (/delivery\/batch-deliver/.test(url)) {
    if (patchAdObject(json.data || json, 0)) changed = true;
  }
  if (/vipnewcenter\/app\/mypage\/jumpvipcenter\/link|vipauth\/app\/memberlogo\/mypage\/query|resniche\/mypage\/vip\/icon\/info\/get|vipnewcenter\/app\/vip\/logo/.test(url)) {
    if (patchAdObject(json.data || json, 0)) changed = true;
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
