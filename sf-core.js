/* 核心工具：存储、时间、弹层、语音、公共样式 */
(function (SF) {
  "use strict";
  SF.cssApp = [];   // 只在 App 打开时注入，关闭即删
  SF.cssChat = [];  // 聊天卡片/弹层用，常驻
  SF.offset = 0;    // 测试用：时间偏移
  SF.forcePeriod = null; // 测试用：强制场景时段
  SF.IW = 1220; SF.IH = 2576; // 场景图比例基准
  SF.TARGET = new Date(2027, 1, 6, 0, 0, 0).getTime(); // 2027 春节零点（本机时间）

  SF.now = function () { return Date.now() + SF.offset; };
  SF.setRoche = function (r, isApp) { if (r) { SF.roche = r; if (isApp) SF.appRoche = r; } };
  SF.h = function (tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  };
  SF.esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };
  SF.wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  SF.pick = function (a) { return a[Math.floor(Math.random() * a.length)]; };
  SF.toast = function (m) { try { SF.roche.ui.toast(m); } catch (e) { console.log(m); } };
  SF.confirm = async function (title, message) {
    try { return !!(await SF.roche.ui.confirm({ title: title, message: message })); }
    catch (e) { return window.confirm(message); }
  };
  SF.today = function () {
    var d = new Date(SF.now());
    return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
  };
  SF.period = function () {
    if (SF.forcePeriod) return SF.forcePeriod;
    var h = new Date(SF.now()).getHours();
    return h >= 5 && h < 10 ? "morning" : h >= 10 && h < 16 ? "noon" : h >= 16 && h < 19 ? "dusk" : "night";
  };
  SF.fmtLeft = function (ms) {
    var s = Math.max(0, Math.floor(ms / 1000)), d = Math.floor(s / 86400); s %= 86400;
    var p = function (n) { return (n < 10 ? "0" : "") + n; };
    return d + "天 " + p(Math.floor(s / 3600)) + ":" + p(Math.floor((s % 3600) / 60)) + ":" + p(s % 60);
  };

  // ---------- 插件私有存储（出错不抛）----------
  // 读失败的 key 记下来：之后在“重新读成功”之前拒绝写入，避免把读失败当成空数据，写回去覆盖旧内容
  var rdFail = {};
  SF.st = {
    get: async function (k, d) {
      try { var v = await (SF.appRoche || SF.roche).storage.get(k); delete rdFail[k]; return v == null ? d : v; } catch (e) { rdFail[k] = 1; return d; }
    },
    set: async function (k, v) {
      if (rdFail[k]) {
        // 上次读取失败过：写之前重读一次。重读到已有数据 = 调用方手里的“空”是读失败造成的，拒绝覆盖；
        // 确实没有数据，或者重读仍报错（无法区分“不存在”与“出错”），就放行，保证首次保存不受影响
        var cur = null, probed = false;
        try { cur = await (SF.appRoche || SF.roche).storage.get(k); probed = true; } catch (e) {}
        if (probed && cur != null) { console.warn("[spring-festival] " + k + " 上次读取失败，已拒绝覆盖写入"); return false; }
        delete rdFail[k];
      }
      try { await (SF.appRoche || SF.roche).storage.set(k, v); return true; } catch (e) { console.error(e); return false; }
    },
    del: async function (k) {
      try { await (SF.appRoche || SF.roche).storage.delete(k); return true; } catch (e) { return false; }
    }
  };

  // ---------- 聊天里和 App 里都能读写的共享存储（浏览器 localStorage）----------
  SF.ls = {
    get: function (k, d) { try { var v = localStorage.getItem("sf:" + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem("sf:" + k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    del: function (k) { try { localStorage.removeItem("sf:" + k); } catch (e) {} }
  };
  // 聊天里完成的福卡任务先放进“信箱”，App 打开时再收进福卡
  SF.inbox = {
    push: function (t) { var a = SF.ls.get("inbox", []); a.push({ t: t, at: Date.now() }); SF.ls.set("inbox", a.slice(-50)); },
    drain: function () {
      var a = SF.ls.get("inbox", []); if (!a.length) return;
      SF.ls.set("inbox", []);
      a.forEach(function (e) { if (SF.fortune) SF.fortune.award(e.t); });
    }
  };
  SF.fadeOut = function (el, done) {
    function end() { if (el.parentNode) el.remove(); if (done) { done(); done = null; } }
    if (!el.animate || SF.reduce()) return end();
    el.style.pointerEvents = "none";
    el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, easing: "cubic-bezier(.23,1,.32,1)", fill: "forwards" });
    setTimeout(end, 190);
  };
  // 弹簧：接上手指速度 v（px/s）滑到终点，返回取消函数
  SF.spring = function (x, to, v, step, done) {
    if (SF.reduce()) { step(to); if (done) done(); return function () {}; }
    var id = 0, t0 = performance.now(), last = t0;
    id = requestAnimationFrame(function f(t) {
      var dt = Math.max(0, Math.min(0.032, (t - last) / 1000)); last = t;
      v += (-380 * (x - to) - 37 * v) * dt; x += v * dt;
      if ((Math.abs(x - to) < 0.5 && Math.abs(v) < 12) || t - t0 > 600) { step(to); if (done) done(); return; }
      step(x); id = requestAnimationFrame(f);
    });
    return function () { cancelAnimationFrame(id); };
  };
  SF.rubber = function (o, d) { return (o * d * 0.55) / (d + 0.55 * Math.abs(o)); };
  SF.z = 50;
  SF.zTop = function () { return ++SF.z; };

  // ---------- 角色 / 用户 / AI / 语音 ----------
  SF.cname = function (c) { return (c && (c.handle || c.name)) || "角色"; };
  SF.isZh = function (lang) { return !lang || /chinese|中文|zh|mandarin|普通话|汉语/i.test(lang); };
  SF.chars = async function () { try { return (await SF.roche.character.list()) || []; } catch (e) { return []; } };
  SF.userName = async function () {
    try { var p = await SF.roche.persona.getActiveUserPersona(); return (p && (p.handle || p.name)) || "你"; }
    catch (e) { return "你"; }
  };
  SF.parseJson = function (t) {
    t = String(t || "").replace(/```json|```/gi, "");
    var m = t.match(/[\[{][\s\S]*[\]}]/);
    if (!m) return null;
    try { return JSON.parse(m[0]); } catch (e) { return null; }
  };
  SF.ai = async function (system, user, temp) {
    var r = await SF.roche.ai.chat({
      messages: [{ role: "system", content: system }, { role: "user", content: user }],
      temperature: temp || 0.9
    });
    return (r && r.text) || "";
  };
  SF.persona = function (c) { return String((c && (c.persona || c.bio)) || "").slice(0, 700); };

  // 按当前全局 TTS 供应商选角色的 Voice ID 合成，返回音频地址
  SF.tts = async function (char, text, language) {
    var r = SF.roche, provider = "minimax";
    try { provider = await r.voice.getProvider(); } catch (e) {}
    var vid = provider === "elevenlabs" ? char.elevenLabsVoiceId : char.minimaxVoiceId;
    if (!vid) throw new Error("「" + SF.cname(char) + "」没有绑定当前 " + provider + " 的 Voice ID");
    var t = char.tts || {}, el = t.elevenLabs || {};
    return await r.voice.tts({
      text: text, voiceId: vid, language: language || t.language || "Chinese",
      speed: t.speed, vol: t.volume, pitch: t.pitch,
      elevenLabsStability: el.stability, elevenLabsSimilarity: el.similarity,
      elevenLabsStyle: el.style, elevenLabsSpeakerBoost: el.speakerBoost,
      senderName: SF.cname(char)
    });
  };
  SF.hasVoice = async function (c) {
    var p = "minimax";
    try { p = await SF.roche.voice.getProvider(); } catch (e) {}
    return !!(p === "elevenlabs" ? c.elevenLabsVoiceId : c.minimaxVoiceId);
  };
  // 把音频地址转成可长期保存的 data URL；失败返回 null
  SF.toData = async function (url) {
    try {
      var b = await (await fetch(url)).blob();
      return await new Promise(function (res, rej) {
        var f = new FileReader(); f.onload = function () { res(f.result); }; f.onerror = rej; f.readAsDataURL(b);
      });
    } catch (e) { return null; }
  };

  // ---------- 音频播放（iOS 需要一次点击解锁）----------
  SF.audio = {
    el: null, unlocked: false,
    get: function () { if (!this.el) this.el = new Audio(); return this.el; },
    unlock: function () {
      if (SF.sfx) SF.sfx.unlock();
      if (this.unlocked) return; this.unlocked = true;
      try {
        var a = this.get();
        a.src = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";
        var p = a.play(); if (p && p.catch) p.catch(function () {});
      } catch (e) {}
    },
    // 每次播放只有一个“待结算”的 promise：被新的播放顶掉 / 被 stop / 卡住超时，都会以 false 结算，不会悬挂
    play: function (src) {
      var self = this, a = this.get();
      if (self._done) self._done(false);
      a.pause(); a.src = src;
      return new Promise(function (res) {
        var tm = 0;
        function fin(v) { if (self._done !== fin) return; self._done = null; clearTimeout(tm); res(v); }
        self._done = fin;
        a.onended = function () { fin(true); };
        a.onerror = function () { fin(false); };
        a.onloadedmetadata = function () { clearTimeout(tm); tm = setTimeout(function () { fin(false); }, ((a.duration > 0 && isFinite(a.duration) ? a.duration : 30) + 5) * 1000); };
        tm = setTimeout(function () { fin(false); }, 30000);
        var p = a.play(); if (p && p.catch) p.catch(function () { fin(false); });
      });
    },
    stop: function () { if (this._done) this._done(false); if (this.el) { this.el.pause(); this.el.onended = null; this.el.onerror = null; this.el.onloadedmetadata = null; } }
  };

  // ---------- 主题：夜晚/黄昏用「黑夜」，清晨/正午用「转白天」 ----------
  SF.themeCls = function () { var p = SF.period(); return p === "night" || p === "dusk" ? "sft-night" : "sft-day"; };
  SF.themeFor = function (k) { return k === "morning" ? "sft-morning" : k === "noon" ? "sft-noon" : k === "dusk" ? "sft-dusk" : k === "night" ? "sft-night" : SF.themeCls(); };
  // 只建一次 MediaQueryList 并监听变化（打年兽、春晚每帧都在调用）
  var rmQ = null, rmOn = false;
  try {
    rmQ = window.matchMedia("(prefers-reduced-motion: reduce)"); rmOn = rmQ.matches;
    var rmCh = function (e) { rmOn = e.matches; };
    if (rmQ.addEventListener) rmQ.addEventListener("change", rmCh); else if (rmQ.addListener) rmQ.addListener(rmCh);
  } catch (e) {}
  SF.reduce = function () { return rmOn; };
  // 跟手拖动：位移超过 50% 或速度超过 500px/s 就算完成
  SF.velo = function () {
    var s = [];
    return {
      add: function (x) { var t = performance.now(); s.push([t, x]); while (s.length > 1 && t - s[0][0] > 120) s.shift(); },
      get: function () {
        if (s.length < 2 || performance.now() - s[s.length - 1][0] > 80) return 0;
        var a = s[0], b = s[s.length - 1], dt = (b[0] - a[0]) / 1000;
        return dt > 0 ? (b[1] - a[1]) / dt : 0;
      }
    };
  };

  // ---------- 网络字体（fontsource，失败返回 false）----------
  SF.font = function (pkg, family, sample) {
    SF._fp = SF._fp || {};
    function css() {
      if (SF._fp[pkg]) return SF._fp[pkg];
      SF._fp[pkg] = new Promise(function (res) {
        var l = document.createElement("link"), d = false; l.rel = "stylesheet"; l.id = "sf-font-" + pkg;
        l.href = "https://cdn.jsdelivr.net/npm/@fontsource/" + pkg + "/index.css";
        function f(v) { if (d) return; d = true; if (!v) { l.remove(); SF._fp[pkg] = null; } res(v); }
        l.onload = function () { f(true); }; l.onerror = function () { f(false); };
        setTimeout(function () { f(false); }, 6000); document.head.appendChild(l);
      });
      return SF._fp[pkg];
    }
    return css().then(function (ok) {
      if (!ok || !document.fonts || !document.fonts.load) return false;
      return Promise.race([
        document.fonts.load('40px "' + family + '"', sample || "春").then(function (l) { return !!(l && l.length); }),
        new Promise(function (r) { setTimeout(function () { r(false); }, 5000); })
      ]);
    }).catch(function () { return false; });
  };

  // ---------- 弹层 / 抽屉 ----------
  // opts: full(整页) half(半屏，不挡天空) fixed(挂在 body 上) k(英文小标题) onClose
  SF.layer = function (parent, title, opts) {
    opts = opts || {};
    SF._lk = SF._lk || {}; SF._all = SF._all || [];
    if (opts.key && SF._lk[opts.key] && SF._lk[opts.key].alive) return null; // 同一个弹窗已经开着：不重复开
    var w = SF.h("div", "sfl " + SF.themeCls() + (opts.full ? " sfl-full" : "") + (opts.half ? " sfl-half" : "") + (opts.fixed ? " sfl-fixed" : ""));
    var fx = "";
    for (var i = 0; i < 14; i++) fx += '<i style="left:' + (Math.random() * 100).toFixed(1) + "%;animation-duration:" + (4 + Math.random() * 5).toFixed(1) + "s;animation-delay:-" + (Math.random() * 6).toFixed(1) + "s;opacity:" + (0.25 + Math.random() * 0.5).toFixed(2) + '"></i>';
    w.innerHTML = '<div class="sfl-mask"></div><div class="sfl-panel"><i class="sfl-glow"></i><i class="sfl-halo"></i><span class="sfl-br">❋</span><div class="sfl-fx">' + fx + "</div>" +
      '<div class="sfl-grab"><i class="sfl-bar"></i><div class="sfl-head"><div><small class="sfl-k"></small><b></b></div><button class="sfl-x" type="button">✕</button></div></div><div class="sfl-body"></div></div>';
    w.querySelector("b").textContent = title;
    w.querySelector(".sfl-k").textContent = opts.k || "";
    parent.appendChild(w);
    if (!opts.fixed) w.style.zIndex = SF.zTop(); // 后打开的永远盖在上面
    var stop = null, panel = w.querySelector(".sfl-panel"), mask = w.querySelector(".sfl-mask"), closed = false, under = !opts.half && !opts.fixed;
    if (under) { parent._sfl = (parent._sfl || 0) + 1; parent.classList.add("sfl-open"); }
    var L = {
      el: w, body: w.querySelector(".sfl-body"), alive: true, half: !!opts.half, fixed: !!opts.fixed,
      close: function (instant) {
        if (closed) return; closed = true; L.alive = false;
        var li = SF._all.indexOf(L); if (li >= 0) SF._all.splice(li, 1);
        if (stop) { stop(); stop = null; }
        if (under) { parent._sfl = Math.max(0, (parent._sfl || 1) - 1); if (!parent._sfl) parent.classList.remove("sfl-open"); }
        if (opts.onClose) opts.onClose();
        if (instant === true || SF.reduce()) { w.remove(); return; }
        panel.style.transition = ""; panel.style.transform = ""; mask.style.transition = ""; mask.style.opacity = "";
        w.classList.remove("in"); w.classList.add("out");
        setTimeout(function () { w.remove(); }, 380);
      },
      setTitle: function (t) { w.querySelector("b").textContent = t; }
    };
    SF._all = SF._all || []; SF._all.push(L);
    if (opts.key) SF._lk[opts.key] = L;
    // 列表整块重绘后，只让“刚选中的那一个”淡入
    L.body.addEventListener("click", function (e) {
      var t = e.target.closest(".sfchip,.sf-seg>*"); if (!t || t.classList.contains("on") || SF.reduce()) return;
      var q = [].map.call(t.attributes, function (a) { return a.name.indexOf("data-") === 0 ? "[" + a.name + '="' + String(a.value).replace(/["\\]/g, "\\$&") + '"]' : ""; }).join("");
      if (!q) return;
      var mo = new MutationObserver(function () {
        var n = L.body.querySelector(q);
        if (n && n.classList.contains("on")) { mo.disconnect(); if (n.animate) n.animate([{ opacity: 0.4 }, { opacity: 1 }], { duration: 180, easing: "cubic-bezier(.23,1,.32,1)" }); }
      });
      mo.observe(L.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
      setTimeout(function () { mo.disconnect(); }, 600);
    }, true);
    w.querySelector(".sfl-x").onclick = function () { L.close(); };
    mask.onclick = function () { L.close(); };

    // 抽屉下拉关闭：进度完全跟手；拖过 50% 或速度 > 500px/s 才关闭，否则弹回
    var grab = w.querySelector(".sfl-grab"), y0 = 0, dy = 0, drag = false, pid = -1, ve = SF.velo(), cur = 0;
    function setY(y) { cur = y; panel.style.transform = "translateY(" + y + "px)"; mask.style.opacity = Math.min(1, Math.max(0, 1 - y / Math.max(1, panel.offsetHeight))); }
    grab.addEventListener("pointerdown", function (e) {
      if (e.target.closest(".sfl-x") || closed || drag) return;
      if (stop) { stop(); stop = null; }
      else { try { cur = new DOMMatrix(getComputedStyle(panel).transform).m42 || 0; } catch (x) { cur = 0; } if (cur > 0.5) { panel.style.transition = "none"; mask.style.transition = "none"; setY(cur); } else cur = 0; }
      drag = true; pid = e.pointerId; dy = Math.max(0, cur); y0 = e.clientY - dy; ve = SF.velo(); ve.add(e.clientY);
      try { grab.setPointerCapture(e.pointerId); } catch (x) {}
      panel.style.transition = "none"; mask.style.transition = "none";
    });
    grab.addEventListener("pointermove", function (e) {
      if (!drag || e.pointerId !== pid) return;
      var raw = e.clientY - y0; dy = raw >= 0 ? raw : -Math.min(28, Math.pow(-raw, 0.7)); ve.add(e.clientY);
      panel.style.transform = "translateY(" + dy + "px)";
      mask.style.opacity = Math.min(1, Math.max(0, 1 - dy / Math.max(1, panel.offsetHeight)));
    });
    function endDrag(e) {
      if (!drag || (e && e.pointerId !== pid)) return; drag = false;
      var h = panel.offsetHeight, v = ve.get(), go = dy > 0 && (dy > h * 0.5 || (dy > 40 && v > 110));
      stop = SF.spring(dy, go ? h : 0, v, setY, function () {
        stop = null;
        if (go) L.close(true); else { panel.style.transition = ""; panel.style.transform = ""; mask.style.transition = ""; mask.style.opacity = ""; }
      });
    }
    grab.addEventListener("pointerup", endDrag);
    grab.addEventListener("pointercancel", endDrag);

    w.classList.add("enter");
    setTimeout(function () { w.classList.remove("enter"); }, 900);
    requestAnimationFrame(function () { requestAnimationFrame(function () { w.classList.add("in"); }); });
    return L;
  };

  // ---------- 横滑选择行：末尾渐隐 ----------
  SF.chipRow = function (html) { return '<div class="sfrow-h"><div class="sfrow-in">' + html + "</div></div>"; };
  SF.fadeRows = function (root) {
    [].forEach.call(root.querySelectorAll(".sfrow-in"), function (r) {
      function upd() { r.classList.toggle("sl", r.scrollLeft > 2); r.classList.toggle("se", r.scrollLeft + r.clientWidth >= r.scrollWidth - 2); }
      if (!r._f) { r._f = 1; r.addEventListener("scroll", upd, { passive: true }); }
      upd();
    });
  };

  SF.injectCss = function (id, arr) {
    var o = document.getElementById(id); if (o) o.remove();
    var s = document.createElement("style"); s.id = id; s.textContent = arr.join("\n");
    document.head.appendChild(s); return s;
  };
  SF.injectChatCss = function () { SF.injectCss("sf-css-chat", SF.cssChat); };

  // ---------- 公共样式（抽屉、按钮、主题）----------
  var stagger = "";
  var sd = [0.02, 0.05, 0.085, 0.125, 0.17, 0.215, 0.215, 0.215, 0.215];
  for (var si = 1; si <= 9; si++) stagger += ".sfl.enter .sfl-body>*:nth-child(" + si + "){animation-delay:" + sd[si - 1] + "s}\n";
  SF.cssChat.push(`
.sft-night{--panel:linear-gradient(180deg,#10283a 0%,#5d2130 55%,#a8392c 100%);--tx:#fdeee2;--k:#dca898;--big:#fff8ef;--acc:#f2b394;--hair:rgba(240,201,135,.2);--line:linear-gradient(90deg,rgba(240,201,135,.65),transparent);--cbd:rgba(240,201,135,.34);--ctx:#f7dcb4;--cbg:rgba(255,255,255,.06);--btn:linear-gradient(135deg,#f7dca6,#d4833f);--btx:#2c0f0a;--inp:rgba(0,0,0,.28);--glow:rgba(255,190,130,.42);--halo:rgba(255,205,140,.5);--br:#ffd9c4;--dot:#fff;--shd:rgba(0,0,0,.45);--card:rgba(255,255,255,.07)}
.sft-day{--panel:linear-gradient(180deg,#cfe6ee 0%,#f2e2d4 46%,#e9b6a2 78%,#d9704f 100%);--tx:#3a2318;--k:#9a5c46;--big:#31170c;--acc:#a8402a;--hair:rgba(168,52,34,.2);--line:linear-gradient(90deg,rgba(168,52,34,.45),transparent);--cbd:rgba(150,60,35,.36);--ctx:#8e3520;--cbg:rgba(255,255,255,.3);--btn:linear-gradient(135deg,#e2573a,#a8331f);--btx:#fff6ec;--inp:rgba(255,255,255,.55);--glow:rgba(255,214,160,.75);--halo:rgba(255,226,150,.85);--br:#c66a4a;--dot:#fff3d8;--shd:rgba(120,40,20,.28);--card:rgba(255,252,247,.62)}
.sft-day .sfl-fx i{border-radius:50% 0 50% 50%}
.sft-morning{--panel:linear-gradient(180deg,#d1d8dd 0%,#e4e0d9 46%,#ecd8c4 100%);--tx:#33291f;--k:#8a7a6c;--big:#2a1f17;--acc:#b5412c;--hair:rgba(150,110,90,.22);--cbd:rgba(150,110,90,.32);--ctx:#7a4a38;--cbg:rgba(255,255,255,.4);--btn:linear-gradient(135deg,#e2573a,#a8331f);--btx:#fff6ec;--inp:rgba(255,255,255,.6);--glow:rgba(255,240,200,.7);--halo:rgba(255,235,180,.8);--br:#b9a89a;--dot:#fff;--shd:rgba(80,60,50,.25);--card:rgba(255,252,246,.72)}
.sft-noon{--panel:linear-gradient(180deg,#bfe0f2 0%,#e8f1f0 50%,#f6e7c8 100%);--tx:#2c3a40;--k:#6f858c;--big:#1e2b30;--acc:#c0472e;--hair:rgba(90,130,150,.24);--cbd:rgba(90,130,150,.34);--ctx:#456a78;--cbg:rgba(255,255,255,.45);--btn:linear-gradient(135deg,#e2573a,#a8331f);--btx:#fff6ec;--inp:rgba(255,255,255,.65);--glow:rgba(255,250,210,.8);--halo:rgba(255,245,190,.85);--br:#9ec3d3;--dot:#fff;--shd:rgba(60,90,110,.25);--card:rgba(255,255,255,.62)}
.sft-dusk{--panel:linear-gradient(180deg,#b88a94 0%,#d99a8c 55%,#e2a67d 100%);--tx:#3a2220;--k:#85605a;--big:#2e1816;--acc:#a8402a;--hair:rgba(120,60,50,.24);--cbd:rgba(120,60,50,.34);--ctx:#7a3a2e;--cbg:rgba(255,240,236,.4);--btn:linear-gradient(135deg,#e2573a,#a8331f);--btx:#fff6ec;--inp:rgba(255,245,240,.6);--glow:rgba(255,210,170,.7);--halo:rgba(255,226,170,.8);--br:#c98a7a;--dot:#fff3d8;--shd:rgba(100,40,40,.3);--card:rgba(255,240,236,.6)}
.sfl{position:absolute;inset:0;z-index:50;display:flex;flex-direction:column;justify-content:flex-end;font-family:-apple-system,"PingFang SC","Noto Sans SC",sans-serif;color:var(--tx);-webkit-user-select:none;user-select:none}
.sfl-fixed{position:fixed;z-index:99999}
.sfl *{box-sizing:border-box}
.sfl{--sf-control-h:42px;--sf-control-r:12px;--sf-card-r:16px;--sf-chip-r:999px;--sf-gap:8px}
.sfl-mask{position:absolute;inset:0;background:rgba(10,6,20,.5);opacity:0;transition:opacity .28s}
.sfl.in .sfl-mask{opacity:1}.sfl.out .sfl-mask{opacity:0}
.sfl-panel{position:relative;width:100%;max-width:560px;margin:0 auto;max-height:84%;display:flex;flex-direction:column;overflow:hidden;background:var(--panel);border-top:1px solid var(--cbd);border-radius:22px 22px 0 0;box-shadow:0 -10px 40px var(--shd);padding-bottom:env(safe-area-inset-bottom);transform:translateY(100%);transition:transform .38s cubic-bezier(.32,.72,0,1)}
.sfl.in .sfl-panel{transform:none}.sfl.out .sfl-panel{transform:translateY(100%);transition:transform .28s cubic-bezier(.32,.72,0,1)}
.sfl-full .sfl-panel{height:100%;max-height:100%;max-width:none;border-radius:0;border-top:0;padding-top:env(safe-area-inset-top)}
.sfl-half{pointer-events:none}.sfl-half .sfl-mask{display:none}.sfl-half .sfl-panel{pointer-events:auto;max-height:62%}
.sfl-glow{position:absolute;left:50%;top:-6%;width:170px;height:170px;border-radius:50%;transform:translateX(-50%);pointer-events:none;background:radial-gradient(circle,var(--glow),transparent 68%);animation:sflPulse 3.6s ease-in-out infinite}
.sfl-halo{position:absolute;right:6px;top:34px;width:74px;height:74px;border-radius:50%;pointer-events:none;background:radial-gradient(circle,var(--halo),transparent 66%)}
.sfl-br{position:absolute;right:-16px;top:-18px;font-size:66px;pointer-events:none;color:var(--br);opacity:.2;transform:rotate(-18deg)}
.sfl-fx{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.sfl-fx i{position:absolute;top:-10px;width:3px;height:3px;border-radius:50%;background:var(--dot);animation:sflFall linear infinite}
@keyframes sflFall{to{transform:translateY(600px);opacity:0}}
@keyframes sflPulse{50%{transform:translateX(-50%) scale(1.16);opacity:.6}}
.sfl-grab{position:relative;z-index:2;flex:0 0 auto;touch-action:none}
.sfl-bar{display:block;width:38px;height:4px;border-radius:2px;background:var(--cbd);margin:8px auto 0}
.sfl-head{position:relative;display:flex;align-items:center;justify-content:space-between;padding:8px 20px 12px}
.sfl-head::after{content:"";position:absolute;left:20px;right:20px;bottom:0;height:1px;background:linear-gradient(90deg,transparent,var(--cbd) 16%,var(--cbd) 84%,transparent)}
.sfl-k{display:block;min-height:11px;margin-bottom:3px;font-size:11px;letter-spacing:5px;color:var(--k);text-transform:uppercase}
.sfl-head b{font:300 22px/1.2 "PingFang SC","Noto Sans SC",sans-serif;letter-spacing:.14em;color:var(--big)}
.sfl-x{box-sizing:border-box;flex:0 0 36px;width:36px;min-width:36px;height:36px;padding:0;border-radius:50%;border:1px solid var(--cbd);background:var(--cbg);color:var(--ctx);font-size:13px}
.sfl-body{position:relative;z-index:2;flex:1 1 auto;min-height:0;overflow:auto;padding:16px 20px 30px;-webkit-overflow-scrolling:touch;-webkit-mask-image:linear-gradient(180deg,transparent 0,#000 14px,#000 calc(100% - 20px),transparent);mask-image:linear-gradient(180deg,transparent 0,#000 14px,#000 calc(100% - 20px),transparent)}
.sfl h4{display:flex;align-items:center;gap:12px;margin:22px 0 10px;font:400 11px/1.3 -apple-system,"PingFang SC",sans-serif;letter-spacing:5px;color:var(--k)}
.sfl h4::after{content:"";flex:1;height:1px;background:linear-gradient(90deg,var(--cbd),transparent)}
.sfl p.tip{margin:4px 0 10px;font-size:12px;line-height:1.7;color:var(--k)}
.sfl input[type=text],.sfl textarea,.sfl select{width:100%;padding:10px 12px;border-radius:var(--sf-control-r);min-height:var(--sf-control-h);border:1px solid var(--cbd);background:var(--inp);color:var(--tx);font-size:14px;line-height:1.5;font-family:inherit;outline:0}
.sfl input::placeholder,.sfl textarea::placeholder{color:var(--k);opacity:.7}
.sfb{border:0;border-radius:var(--sf-control-r);min-height:var(--sf-control-h);padding:11px 20px;font:600 14px/1 -apple-system,"PingFang SC",sans-serif;color:var(--btx,#2c0f0a);background:var(--btn,linear-gradient(135deg,#f7dca6,#d4833f));box-shadow:0 2px 10px rgba(0,0,0,.25);transition:transform .16s cubic-bezier(.23,1,.32,1)}
.sfb{cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}.sfb:active{transform:scale(.97);filter:brightness(1.08)}.sfb[disabled],.sfb:disabled{opacity:.45;cursor:default;filter:none;transform:none}.sfl button,.sfl input,.sfl textarea,.sfl select,.sfl a{-webkit-tap-highlight-color:transparent}.sfl button:focus-visible,.sfl input:focus-visible,.sfl textarea:focus-visible,.sfl select:focus-visible,.sfl a:focus-visible,.sfchip:focus-visible,.sf-seg>*:focus-visible{outline:2px solid var(--acc);outline-offset:3px}.sfl input:focus,.sfl textarea:focus,.sfl select:focus{border-color:var(--acc);box-shadow:0 0 0 2px color-mix(in srgb,var(--acc) 18%,transparent)}
.sfb.ghost{background:var(--cbg);color:var(--ctx);border:1px solid var(--cbd);box-shadow:none}
.sfb.weak{min-height:32px;padding:6px 10px;border:0;border-radius:8px;background:transparent;color:var(--acc);box-shadow:none;font-size:12px;font-weight:500}
.sfb.weak:active{background:var(--cbg);filter:none;transform:none}
.sfb.sm{padding:8px 14px;font-size:12.5px}
.sfchip{display:inline-block;padding:6px 13px;margin:0 8px 8px 0;border-radius:var(--sf-chip-r);border:1px solid var(--cbd);color:var(--ctx);background:var(--cbg);font-size:12.5px;transition:transform .16s,background .25s,color .25s}
.sfchip:active{transform:scale(.96)}
.sfchip.on{background:var(--btn);border-color:transparent;color:var(--btx);font-weight:600}
.sfrow{display:flex;align-items:center;gap:8px}
.sfrow-h{margin:0 -20px}
.sfrow-in{display:flex;gap:8px;overflow-x:auto;padding:2px 26px 6px;scrollbar-width:none;-webkit-overflow-scrolling:touch;-webkit-mask-image:linear-gradient(90deg,transparent,#000 24px,#000 calc(100% - 34px),transparent);mask-image:linear-gradient(90deg,transparent,#000 24px,#000 calc(100% - 34px),transparent)}
.sfrow-in::-webkit-scrollbar{display:none}
.sfrow-in .sfchip{margin:0;flex:0 0 auto;white-space:nowrap}
.sfchip.dim{opacity:.55}
.sfchip[aria-disabled="true"],.sf-seg>*[aria-disabled="true"],.sf-seg>*.dis{opacity:.45;pointer-events:none}
.sf-card{position:relative;padding:14px 16px;border-radius:var(--sf-card-r);background:var(--card);border:1px solid var(--hair);box-shadow:0 2px 14px rgba(0,0,0,.06)}
.sf-card .sfrow-h{margin:0 -16px}
.sf-seg{display:flex;padding:3px;border-radius:var(--sf-control-r);background:var(--cbg);border:1px solid var(--hair)}
.sf-seg>*{flex:1;text-align:center;padding:8px 6px;border-radius:9px;font-size:12.5px;color:var(--ctx);transition:background .25s,color .25s,transform .16s cubic-bezier(.23,1,.32,1);white-space:nowrap}
.sf-seg>*:active{transform:scale(.96)}
.sf-seg>.on{background:var(--btn);color:var(--btx);font-weight:600}
.sf-lnk:active{opacity:.55}
.sf-lnk{transition:opacity .16s;display:inline-block;padding:4px 2px;font-size:12px;color:var(--acc);text-decoration:none;letter-spacing:.06em}
.sfb.block{display:block;width:100%;padding:14px}
.sfl.enter .sfl-body>*{animation:sfUp .28s cubic-bezier(.23,1,.32,1) both}
${stagger}@keyframes sfUp{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
.sfl-x,.sfn-x,.sfg-x,.sfg-bt,.sfg-pz,.sfvp-x,.sfv-x,.sfv-gd,.sfv-ed,.sfm-ov .ob{transition:transform .16s cubic-bezier(.23,1,.32,1)}
.sfl-x:active,.sfn-x:active,.sfg-x:active,.sfg-bt:active,.sfg-pz:active,.sfvp-x:active,.sfv-x:active,.sfv-gd:active,.sfv-ed:active,.sfm-ov .ob:active{transform:scale(.95)}
@media (prefers-reduced-motion:reduce){.sfl *{animation-duration:.01ms!important;animation-iteration-count:1!important;scroll-behavior:auto!important}.sfl-panel{transform:none;opacity:0;transition:opacity .12s linear}.sfl.in .sfl-panel{opacity:1}.sfl.out .sfl-panel{transform:none;opacity:0;transition:opacity .12s linear}.sfl-mask{transition:opacity .12s linear}.sfl button,.sfl .sfchip,.sfl .sf-seg>*{transition:none!important}}
`);
})(window.__SF);
