/* 新春年味 · 入口文件（只负责加载模块 + 注册，很少需要改）
 * 改了任何模块文件：把下面 VER 加一，manifest.json 里的 version 也同步加一。
 * 仓库名/用户名不同：只改下面 BASE 这一行。
 * v1.13：模块并行下载 + 本机缓存（Cache API，按版本号区分），第二次起打开不再等网络；打开时先显示加载画面。 */
(function () {
  "use strict";
  var BASE = "https://raw.githubusercontent.com/goldfuchs0921-ui/spring-festival/ui-unification-v1/";
  var VER = "1.14.6";
  var MODULES = [
    "sf-data.js", "sf-core.js", "sf-sfx.js", "sf-fireworks.js", "sf-fortune.js",
    "sf-redpacket.js", "sf-papercut.js", "sf-couplets.js", "sf-riddle.js", "sf-nian.js", "sf-gala3d.js", "sf-gala.js", "sf-watch.js", "sf-test.js", "sf-memoir.js", "sf-visit.js", "sf-settings.js", "sf-allin.js", "sf-app.js"
  ];

  var SF = (window.__SF = { BASE: BASE, VER: VER, loadError: null, _bu: {} });
  var CK = "sf-" + VER;

  // ---------- 下载 + 缓存 ----------
  function urlOf(name) { return BASE + name + "?v=" + VER; }
  function net(name) {
    return fetch(urlOf(name)).then(function (r) {
      if (!r.ok) throw new Error(name + " 加载失败 (" + r.status + ")");
      return r;
    });
  }
  function getRes(name) {
    var url = urlOf(name), store = null;
    try { store = window.caches ? caches.open(CK) : null; } catch (e) { store = null; }
    if (!store) return net(name);
    return store.then(function (c) {
      return c.match(url).then(function (hit) {
        if (hit) return hit;
        return net(name).then(function (r) { try { c.put(url, r.clone()); } catch (e) {} return r; });
      });
    }).catch(function () { return net(name); });
  }
  SF.getText = function (name) { return getRes(name).then(function (r) { return r.text(); }); };
  SF.getBlobUrl = function (name) {
    if (SF._bu[name]) return SF._bu[name];
    var p = getRes(name).then(function (r) { return r.blob(); }).then(function (b) { return URL.createObjectURL(b); });
    SF._bu[name] = p; p.catch(function () { SF._bu[name] = null; });
    return p;
  };
  // 旧版本的缓存清掉
  try {
    if (window.caches) caches.keys().then(function (ks) {
      ks.forEach(function (k) { if (k.indexOf("sf-") === 0 && k !== CK) caches.delete(k); });
    });
  } catch (e) {}

  function run(name, code) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(new Blob([code + "\n//# sourceURL=" + name], { type: "text/javascript" }));
      var s = document.createElement("script");
      s.onload = function () { URL.revokeObjectURL(url); s.remove(); resolve(); };
      s.onerror = function () {
        URL.revokeObjectURL(url); s.remove();
        try { (0, eval)(code); resolve(); } catch (e) { reject(e); }
      };
      s.src = url;
      document.head.appendChild(s);
    });
  }

  // 所有模块同时下载，下载完再按顺序执行
  var ready = Promise.all(MODULES.map(function (n) { return SF.getText(n); }))
    .then(function (codes) {
      return codes.reduce(function (p, code, i) {
        return p.then(function () { return run(MODULES[i], code); });
      }, Promise.resolve());
    })
    .catch(function (e) {
      SF.loadError = e;
      console.error("[spring-festival]", e);
    });

  // 先把当前时段的首页背景图备好（失败无所谓）
  (function () {
    var h = new Date().getHours();
    var img = h >= 5 && h < 10 ? "morning.png" : h >= 10 && h < 16 ? "noon.png" : h >= 16 && h < 19 ? "dusk.png" : "night.png";
    SF.getBlobUrl(img).catch(function () {});
  })();

  // ---------- 打开时的加载画面 ----------
  var SPLASH_CSS =
    ".sf-splash{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;width:calc(100% + env(safe-area-inset-left) + env(safe-area-inset-right));height:calc(100% + env(safe-area-inset-top) + env(safe-area-inset-bottom));margin:calc(0px - env(safe-area-inset-top)) calc(0px - env(safe-area-inset-right)) calc(0px - env(safe-area-inset-bottom)) calc(0px - env(safe-area-inset-left));overflow:hidden;background:linear-gradient(180deg,#10283a 0%,#5d2130 55%,#a8392c 100%);color:#fdeee2;font-family:-apple-system,'PingFang SC','Noto Sans SC',sans-serif;-webkit-user-select:none;user-select:none}" +
    ".sf-splash *{box-sizing:border-box}" +
    ".sf-sp-glow{position:absolute;left:50%;top:30%;width:220px;height:220px;margin-left:-110px;border-radius:50%;background:radial-gradient(circle,rgba(255,190,130,.42),transparent 68%);animation:sfSpPulse 3.2s ease-in-out infinite}" +
    ".sf-sp-seal{position:relative;width:76px;height:76px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:linear-gradient(160deg,#d4262f,#8f1420);border:2px solid #ffd77a;box-shadow:0 0 34px rgba(255,200,90,.35);font:700 40px/1 'STKaiti','KaiTi','Songti SC',serif;color:#ffe29a;animation:sfSpIn .5s cubic-bezier(.23,1,.32,1) both}" +
    ".sf-sp-t{position:relative;font:300 24px/1.2 'PingFang SC',sans-serif;letter-spacing:.4em;margin-right:-.4em;color:#fff8ef;animation:sfSpIn .5s .08s cubic-bezier(.23,1,.32,1) both}" +
    ".sf-sp-s{position:relative;font-size:11px;letter-spacing:5px;color:#dca898;animation:sfSpIn .5s .14s cubic-bezier(.23,1,.32,1) both}" +
    ".sf-sp-bar{position:relative;display:block;width:96px;height:2px;margin-top:10px;border-radius:2px;overflow:hidden;background:rgba(240,201,135,.22)}" +
    ".sf-sp-bar i{position:absolute;left:0;top:0;width:40%;height:100%;border-radius:2px;background:#ffd77a;animation:sfSpBar 1.3s cubic-bezier(.77,0,.175,1) infinite}" +
    ".sf-sp-back{position:absolute;left:max(14px,env(safe-area-inset-left));top:calc(10px + env(safe-area-inset-top));width:36px;height:36px;padding:0;border-radius:50%;border:1px solid rgba(255,215,122,.55);background:rgba(36,10,20,.55);color:#ffd77a;font-size:24px;line-height:1;padding-bottom:3px}" +
    "@keyframes sfSpPulse{50%{transform:scale(1.14);opacity:.6}}" +
    "@keyframes sfSpIn{from{opacity:0;transform:translateY(10px) scale(.96)}to{opacity:1;transform:none}}" +
    "@keyframes sfSpBar{0%{transform:translateX(-100%)}100%{transform:translateX(250%)}}" +
    ".sf-sp-back:focus-visible{outline:2px solid #ffe29a;outline-offset:3px}" +
    ".sf-sp-back:active{transform:scale(.96);background:rgba(36,10,20,.82)}" +
    ".sf-fail{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;min-height:100%;padding:32px 22px;background:linear-gradient(180deg,#10283a,#5d2130 70%,#a8392c);color:#fdeee2;text-align:center;font-family:-apple-system,'PingFang SC','Noto Sans SC',sans-serif;line-height:1.7}" +
    ".sf-fail-title{font-size:18px;font-weight:600}" +
    ".sf-fail-detail{max-width:100%;font-size:12px;color:#dca898;overflow-wrap:anywhere}" +
    ".sf-fail-back{margin-top:8px;padding:9px 22px;border:1px solid rgba(255,215,122,.55);border-radius:999px;background:rgba(36,10,20,.55);color:#ffd77a;font:inherit;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}" +
    ".sf-fail-back:focus-visible{outline:2px solid #ffe29a;outline-offset:3px}" +
    ".sf-fail-back:active{transform:scale(.97)}" +
    "@media (prefers-reduced-motion:reduce){.sf-sp-glow{animation:none;opacity:.65}.sf-sp-seal,.sf-sp-t,.sf-sp-s{animation:none;opacity:1;transform:none}.sf-sp-bar i{animation:none;left:30%;width:40%}}";
  function splash(c) {
    c.innerHTML = "<style>" + SPLASH_CSS + "</style>" +
      '<div class="sf-splash"><i class="sf-sp-glow"></i><button class="sf-sp-back" type="button" aria-label="返回">‹</button>' +
      '<div class="sf-sp-seal">福</div><div class="sf-sp-t">新春年味</div><div class="sf-sp-s">SPRING FESTIVAL</div><span class="sf-sp-bar"><i></i></span></div>';
    var b = c.querySelector(".sf-sp-back");
    if (b) b.onclick = function () { try { window.Roche.ui.closeApp(); } catch (e) {} };
  }

  function failBox(c) {
    c.innerHTML = '<style>' + SPLASH_CSS + '</style>' +
      '<div class="sf-fail"><div class="sf-sp-seal" aria-hidden="true">!</div>' +
      '<div class="sf-fail-title">模块加载失败</div>' +
      '<div>请检查网络后重新打开。</div><small class="sf-fail-detail">' +
      String((SF.loadError && SF.loadError.message) || "未知错误") +
      '</small><button class="sf-fail-back" type="button">返回</button></div>';
    var b = c.querySelector(".sf-fail-back");
    if (b) b.onclick = function () { try { window.Roche.ui.closeApp(); } catch (e) {} };
  }

  var RP_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M5 9c4 3 10 3 14 0"/><circle cx="12" cy="12.5" r="1.6"/></svg>';
  var tok = 0;

  window.RochePlugin.register({
    id: "spring-festival",
    name: "新春年味",
    version: VER,
    apps: [{
      id: "spring-festival-home",
      name: "新春年味",
      icon: "redeem",
      iconImage: "",
      async mount(container, roche) {
        var my = ++tok;
        splash(container);
        await ready;
        if (my !== tok) return; // 还没加载完就退出了
        if (SF.loadError || !SF.app) return failBox(container);
        return SF.app.mount(container, roche);
      },
      async unmount(container, roche) {
        tok++;
        try { if (SF.app) SF.app.unmount(container, roche); } catch (e) {}
        container.replaceChildren();
      }
    }],
    chat: {
      messageTypes: [
        {
          id: "red-packet", name: "新春红包",
          mount: function (c, m, r) { c.textContent = ""; ready.then(function () { if (SF.rp) SF.rp.mountCard(c, m, r); }); },
          unmount: function () {}
        },
        {
          id: "paper-cut", name: "新春窗花",
          mount: function (c, m, r) { c.textContent = ""; ready.then(function () { if (SF.pc) SF.pc.mountCard(c, m, r); }); },
          unmount: function () {}
        },
        {
          id: "couplet", name: "新春对联",
          mount: function (c, m, r) { c.textContent = ""; ready.then(function () { if (SF.cp) SF.cp.mountCard(c, m, r); }); },
          unmount: function () {}
        },
        {
          id: "riddle-card", name: "灯谜",
          mount: function (c, m, r) { c.textContent = ""; ready.then(function () { if (SF.rd) SF.rd.mountCard(c, m, r); }); },
          unmount: function () {}
        },
        {
          id: "nian-score", name: "打年兽战绩",
          mount: function (c, m, r) { c.textContent = ""; ready.then(function () { if (SF.nian) SF.nian.mountCard(c, m, r); }); },
          unmount: function () {}
        },
        {
          id: "visit-diary", name: "走亲戚日记",
          mount: function (c, m, r) { c.textContent = ""; ready.then(function () { if (SF.visit) SF.visit.mountCard(c, m, r); }); },
          unmount: function () {}
        }
      ],
      plusActions: [{
        id: "send-red-packet",
        label: "新春红包",
        iconSvg: RP_ICON,
        async open(ctx, roche) {
          await ready;
          if (SF.rp) return SF.rp.openSheet(ctx, roche);
        }
      }]
    }
  });
})();
