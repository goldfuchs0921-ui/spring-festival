/* 集五福：福禄寿喜财。每天签到 + 8 个首次任务各抽 1 张，连续重复 2 次后下一张必出新的。 */
(function (SF) {
  "use strict";
  var TYPES = [{ k: "fu", ch: "福" }, { k: "lu", ch: "禄" }, { k: "shou", ch: "寿" }, { k: "xi", ch: "喜" }, { k: "cai", ch: "财" }];
  var TASKS = [
    { k: "sign", t: "每日签到", d: "在这里点一下签到" },
    { k: "firework", t: "放一次烟花", d: "点击首页的天空" },
    { k: "wish", t: "放一个愿望烟花", d: "在守岁里写一句话" },
    { k: "cut", t: "保存一张窗花", d: "去剪纸摊剪一张" },
    { k: "send", t: "发出一个红包", d: "聊天里点 + 号里的红包" },
    { k: "open", t: "拆开一个红包", d: "拆开角色发来的红包" },
    { k: "couplet", t: "贴一副春联", d: "去春联摊保存一副春联" },
    { k: "riddle", t: "猜对一道灯谜", d: "去灯谜小屋猜对一道" },
    { k: "nian", t: "打跑年兽", d: "去鼓锣台打赢一局" },
    { k: "gala", t: "看完一台春晚", d: "去春晚排一台，看到谢幕" },
    { k: "memoir", t: "翻开年度回忆录", d: "整理好后翻开看看" },
    { k: "visit", t: "走一趟亲戚", d: "让角色们串门，写一篇日记" }
  ];
  var chain = Promise.resolve(), view = null;

  async function load() {
    var s = await SF.st.get("fortune", null);
    if (!s) s = { cards: {}, day: "", done: {}, once: {}, round: 1, dup: 0, total: 0, gift: null, history: [] };
    s.cards = s.cards || {}; s.done = s.done || {}; s.once = s.once || {}; s.round = s.round || 1; s.history = s.history || [];
    var d = SF.today();
    if (s.day !== d) { s.day = d; s.done = {}; }
    return s;
  }
  function drawOne(s) {
    var missing = TYPES.filter(function (t) { return !(s.cards[t.k] > 0); });
    var t = s.dup >= 2 && missing.length ? SF.pick(missing) : SF.pick(TYPES);
    var had = s.cards[t.k] > 0;
    s.cards[t.k] = (s.cards[t.k] || 0) + 1;
    s.dup = had ? s.dup + 1 : 0;
    s.total = (s.total || 0) + 1;
    return t;
  }
  function popup(t) {
    var root = SF.appRoot;
    if (!root || !document.body.contains(root)) { SF.toast("获得福卡「" + t.ch + "」"); return; }
    if (SF.sfx) SF.sfx.flip();
    var o = SF.h("div", "sff-pop", '<div class="sff-card"><b>' + t.ch + "</b></div><p>获得福卡「" + t.ch + "」</p>");
    document.body.appendChild(o);
    o.onclick = function () { SF.fadeOut(o); };
    setTimeout(function () { if (o.parentNode) SF.fadeOut(o); }, 2600);
  }
  function got5(s) { return TYPES.every(function (t) { return s.cards[t.k] > 0; }); }
  async function doAward(task, force) {
    var s = await load();
    if (!force) {
      if (got5(s)) return null; // 这一轮已经集齐，不再发卡
      if (task === "sign") { if (s.done.sign) return null; s.done.sign = 1; }
      else if (task) { if (s.once[task]) return null; s.once[task] = 1; } // 除签到外，每个任务只有第一次给福卡
    }
    var t = drawOne(s);
    await SF.st.set("fortune", s);
    popup(t);
    if (view) view();
    return t;
  }

  async function giftFlow(s) {
    var L = SF.layer(SF.appRoot, "新年大礼", { k: "BLESSINGS", key: "gift" });
    if (!L) return;
    L.body.innerHTML = '<p class="tip">五福集齐啦。选一种方式领取新年大礼：预设不花额度；让角色亲自写会调用一次 AI。</p><div class="sff-gsrc"></div><div class="sff-gch"></div><div class="sfrow" style="margin-top:12px"><button class="sfb" data-a="go">领取</button></div>';
    var src = "preset", cid = null, chars = await SF.chars();
    var box = L.body.querySelector(".sff-gsrc"), chb = L.body.querySelector(".sff-gch");
    function paint() {
      box.innerHTML = '<span class="sfchip' + (src === "preset" ? " on" : "") + '" data-s="preset">预设（免费）</span><span class="sfchip' + (src === "ai" ? " on" : "") + '" data-s="ai">让角色写（AI 1 次）</span>';
      chb.innerHTML = src === "ai" ? (chars.length ? SF.chipRow(chars.map(function (c) { return '<span class="sfchip' + (cid === c.id ? " on" : "") + '" data-c="' + SF.esc(c.id) + '">' + SF.esc(SF.cname(c)) + "</span>"; }).join("")) : '<p class="tip">没有读取到角色</p>') : "";
      SF.fadeRows(chb);
    }
    paint();
    L.body.addEventListener("click", async function (e) {
      var a = e.target.closest("[data-s],[data-c],[data-a]"); if (!a) return;
      if (a.dataset.s) { src = a.dataset.s; paint(); }
      else if (a.dataset.c) { cid = a.dataset.c; paint(); }
      else if (a.dataset.a === "go") {
        var text = "", who = "新春";
        if (src === "preset") text = SF.pick(SF.data.gift);
        else {
          var c = chars.filter(function (x) { return x.id === cid; })[0];
          if (!c) { SF.toast("先选一位角色"); return; }
          if (!(await SF.confirm("调用 AI", "让「" + SF.cname(c) + "」写新年大礼，会消耗 1 次 AI。继续吗？"))) return;
          a.disabled = true; a.textContent = "写信中…";
          try {
            var me = await SF.userName();
            text = (await SF.ai("你是" + SF.cname(c) + "。" + SF.persona(c), "你集齐了福禄寿喜财五福。请以你自己的口吻，给「" + me + "」写一封新年大礼小信，80到130字，真诚温暖，不要列表，不要加引号，只输出正文。", 0.9)).trim().replace(/^["“「]|["”」]$/g, "");
            who = SF.cname(c);
          } catch (err) { SF.toast("AI 调用失败：" + (err.message || err)); a.disabled = false; a.textContent = "领取"; return; }
          if (!text) { SF.toast("没有收到内容，请重试"); a.disabled = false; a.textContent = "领取"; return; }
        }
        var s2 = await load(); s2.gift = { who: who, text: text, ts: Date.now() };
        await SF.st.set("fortune", s2);
        L.close(); showGift(s2.gift); if (view) view();
      }
    });
  }
  function showGift(g) {
    var L = SF.layer(SF.appRoot, "新年大礼", { k: "BLESSINGS", key: "gift" });
    if (!L) return;
    L.body.innerHTML = '<div class="sff-letter"><p>' + SF.esc(g.text) + '</p><em>—— ' + SF.esc(g.who) + "</em></div>";
  }

  SF.fortune = {
    award: function (task, force) {
      if (!SF.appRoot && !force) { SF.inbox.push(task); return Promise.resolve(null); } // 在聊天里完成的：先放进信箱
      chain = chain.then(function () { return doAward(task, force); }).catch(function (e) { console.error(e); }); return chain;
    },
    load: load,
    open: async function () {
      var L = SF.layer(SF.appRoot, "集五福", { full: true, k: "BLESSINGS", onClose: function () { view = null; } });
      async function render() {
        var s = await load(), got = TYPES.filter(function (t) { return s.cards[t.k] > 0; }).length, full = got === 5;
        var h = '<div class="sff-hero"><b>' + got + "<span>/5</span></b><small>第 " + s.round + " 轮　·　" + (full ? (s.gift ? "已领取大礼" : "已集齐") : "已集福卡") + "</small></div>" + '<div class="sff-grid">' + TYPES.map(function (t) {
          var n = s.cards[t.k] || 0;
          return '<div class="sff-c' + (n ? "" : " off") + '"><b>' + t.ch + "</b>" + (n > 1 ? "<i>×" + n + "</i>" : "") + "</div>";
        }).join("") + "</div>";
        if (full) {
          h += '<p class="tip" style="margin-top:12px">' + (s.gift ? "这一轮的福气都在这里了。" : "五福集齐，去领取你的新年大礼吧。") + "</p>";
          h += '<button class="sfb block" style="margin-top:14px" data-a="gift" type="button">' + (s.gift ? "再看看新年大礼" : "领取新年大礼") + "</button>";
          if (s.gift) h += '<div style="text-align:center;margin-top:14px"><span class="sf-lnk" data-a="again">再集一轮</span></div>';
        } else {
          h += '<p class="tip" style="margin-top:12px">签到每天一张；其他任务只有第一次完成才给福卡。福卡可能重复。</p>';
          h += "<h4>福气任务</h4>" + '<div class="sf-card">' + TASKS.map(function (t) {
            var ok = t.k === "sign" ? s.done.sign : s.once[t.k];
            return '<div class="sff-t' + (ok ? " ok" : "") + '"><div><b>' + t.t + "</b><small>" + t.d + (t.k === "sign" ? "（每天）" : "（仅首次）") + "</small></div>" +
              (ok ? "<span>已完成</span>" : t.k === "sign" ? '<button class="sfb sm" data-a="sign" type="button">签到</button>' : "<span>去完成</span>") + "</div>";
          }).join("") + "</div>";
        }
        L.body.innerHTML = h;
      }
      view = render;
      L.body.addEventListener("click", async function (e) {
        var a = e.target.closest("[data-a]"); if (!a) return;
        if (a.dataset.a === "sign") await SF.fortune.award("sign");
        else if (a.dataset.a === "gift") { var s = await load(); if (s.gift) showGift(s.gift); else giftFlow(s); }
        else if (a.dataset.a === "again") {
          if (!(await SF.confirm("再集一轮", "福卡会清零，重新攒一轮，集齐后可以再领一份新的大礼。首次任务不会再给福卡，之后靠每天签到。继续吗？"))) return;
          var s2 = await load(); if (s2.gift) s2.history.push(s2.gift);
          s2.round += 1; s2.cards = {}; s2.dup = 0; s2.gift = null;
          await SF.st.set("fortune", s2); render();
        }
      });
      render();
    },
    // 测试面板用
    testFill: async function () { var s = await load(); TYPES.forEach(function (t) { s.cards[t.k] = Math.max(1, s.cards[t.k] || 0); }); await SF.st.set("fortune", s); if (view) view(); },
    testReset: async function () { await SF.st.del("fortune"); if (view) view(); },
    testOnce: async function () { var s = await load(); s.once = {}; await SF.st.set("fortune", s); if (view) view(); },
    testDay: async function () { var s = await load(); s.done = {}; await SF.st.set("fortune", s); if (view) view(); },
    testExtra: function () { return SF.fortune.award(null, true); }
  };

  SF.cssApp.push([
    `.sff-c,.sff-pop .sff-card{container-type:inline-size;--sff-corner:url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1000 1400' preserveAspectRatio='none'><g fill='none' stroke='%23ffe2ae' stroke-width='13' stroke-opacity='.32' stroke-linecap='round' stroke-linejoin='round'><defs><g id='c'><g transform='translate(0,309.3) scale(1,-1)'><path d='M21.7 309 C9.2 284.3 21.5 262.7 42.9 253.2 C57.3 246.2 60.8 252.6 43.5 264.1 C26.4 278.5 35.5 303 21.7 309 M26.6 250.6 C19.8 250.5 14 245.6 9 235.9 C29.4 241.4 40 230.9 45.4 223.7 C51.5 215.9 58.6 222.7 53.4 232.2 C43.1 244.7 34.2 250.7 26.6 250.6 M33.7 212.5 C26.4 212.6 19.7 208.8 15.8 199.8 C40 189.6 43.1 179.2 31.2 152.7 C0.2 96.6 20.4 62.4 51.7 59.8 C43.9 55.8 35.5 47.2 36.4 36.4 C47.2 35.5 55.8 43.9 59.8 51.7 C62.4 20.4 96.6 0.2 152.7 31.2 C179.2 43.1 189.6 40 199.8 15.8 C227.4 27.6 205.3 65.9 178.6 64.9 C181.5 92 177.1 87.6 165.4 80.1 C152.1 66.7 150 92.6 135.4 80 C129.4 66.6 137.2 43.9 115.3 40 C95.2 39 81.8 53.7 86 59.9 C89.1 65.9 95.4 66.5 99 62 C111.6 53.4 122.1 80 102 92.9 C112 96.9 115.9 104.7 111.2 111.2 C104.7 115.9 96.9 112 92.9 102 C80 122.1 53.4 111.6 62 99 C66.5 95.4 65.9 89.1 59.9 86 C53.7 81.8 39 95.2 40 115.3 C43.9 137.2 66.6 129.4 80 135.4 C92.6 150 66.7 152.1 80.1 165.4 C87.6 177.1 92 181.5 64.9 178.6 C65.6 196.5 48.5 212.4 33.7 212.5 M225.8 55.2 C220.2 55.1 217.8 50 223.7 45.4 C230.9 40 241.4 29.4 235.9 9 C256.5 19.7 255.7 34 232.2 53.4 C229.8 54.7 227.6 55.2 225.8 55.2 M252.1 55.1 C249.5 55.1 249.4 50.5 253.2 42.9 C262.7 21.5 284.3 9.2 309 21.7 C303 35.5 278.5 26.4 264.1 43.5 C258.7 51.6 254.4 55.1 252.1 55.1'/></g></g></defs><use href='%23c' transform='translate(16,316) scale(1,-1)'/><use href='%23c' transform='translate(984,316) scale(-1,-1)'/><use href='%23c' transform='translate(16,1084) scale(1,1)'/><use href='%23c' transform='translate(984,1084) scale(-1,1)'/></g></svg>")}.sff-c,.sff-pop .sff-card{position:relative;display:flex;align-items:center;justify-content:center;overflow:hidden;aspect-ratio:5/7;border-radius:3px;border:1px solid rgba(214,178,120,.44);background:#F3E8D2;box-shadow:0 2px 6px rgba(0,0,0,.18),0 10px 28px rgba(0,0,0,.3)}.sff-c:before,.sff-pop .sff-card:before{content:"";position:absolute;inset:5.4cqw;border-radius:1.8cqw;background-image:var(--sff-corner),linear-gradient(165deg,#c8403d,#ad2c33);background-size:100% 100%,auto;background-repeat:no-repeat;box-shadow:inset 0 0 0 .9cqw rgba(255,226,174,.13),inset 0 16cqw 39cqw rgba(255,226,174,.11),inset 0 -30cqw 57cqw rgba(88,14,20,.22)}.sff-c:after,.sff-pop .sff-card:after{content:"";position:absolute;left:50%;top:50%;width:74%;aspect-ratio:1;transform:translate(-50%,-50%);border:.9cqw solid rgba(255,226,174,.21);border-radius:50%;pointer-events:none;box-shadow:0 0 0 4.5cqw rgba(255,226,174,.07),inset 0 0 0 4.5cqw rgba(255,226,174,.05),0 0 0 .9cqw rgba(255,226,174,.12);background:radial-gradient(circle,rgba(255,226,174,.10),transparent 72%);outline:.9cqw solid rgba(255,226,174,.1);outline-offset:8cqw}.sff-c b,.sff-pop .sff-card b{position:relative;z-index:1;color:#f3dcb0;font:400 46.4cqw/1 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;text-shadow:0 0 18cqw rgba(255,226,174,.3)}.sff-c i{position:absolute;z-index:3;right:5px;top:5px;min-width:13px;height:13px;display:flex;align-items:center;justify-content:center;text-align:center;padding:0;border-radius:6px;background:#7c2a20;color:#fff6e8;font:400 9px/13px -apple-system,"PingFang SC",sans-serif;box-shadow:inset 0 0 0 1px rgba(255,226,174,.3);font-style:normal}.sff-c.off{background:#f1f0ed;border-color:rgba(165,160,150,.32);box-shadow:0 2px 6px rgba(0,0,0,.05)}.sff-c.off:before{background-image:none;background:linear-gradient(165deg,#d8d5cf,#c5c2bb);box-shadow:inset 0 0 0 .9cqw rgba(255,255,255,.38),inset 0 14cqw 36cqw rgba(255,255,255,.28)}.sff-c.off:after{border-color:rgba(255,255,255,.42);box-shadow:0 0 0 4.5cqw rgba(255,255,255,.2),inset 0 0 0 4.5cqw rgba(255,255,255,.16),0 0 0 .9cqw rgba(255,255,255,.24);background:radial-gradient(circle,rgba(255,255,255,.32),transparent 72%)}.sff-c.off b{color:#efede8;text-shadow:none}.sff-c.off i{background:#6f6155;color:#fff6e8;box-shadow:inset 0 0 0 1px rgba(255,255,255,.3)}.sff-grid{gap:8px}.sff-pop .sff-card{width:112px;height:157px;flex:none;animation:sffFlip .55s cubic-bezier(.23,1,.32,1)}.sff-pop p{color:#eed9ac;font:400 14px/1 -apple-system,"PingFang SC",sans-serif;letter-spacing:0}.sff-pop{position:fixed;inset:0;z-index:1000000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;background:rgba(10,12,30,.58);padding:20px}.sff-letter{border-radius:3px}@keyframes sffFlip{from{transform:rotateY(90deg) scale(.94);opacity:0}to{transform:none;opacity:1}}@media (prefers-reduced-motion:reduce){.sff-pop .sff-card{animation:none}}`,
    ".sff-grid{display:grid;grid-template-columns:repeat(5,1fr);gap:8px}",
    ".sff-hero{margin:0 0 14px}.sff-hero b{font:200 54px/1 -apple-system,\"PingFang SC\",sans-serif;color:var(--big)}.sff-hero b span{font-size:22px;color:var(--acc);margin-left:4px}.sff-hero small{display:block;margin-top:8px;font-size:11px;letter-spacing:5px;color:var(--k)}",
    ".sff-t{display:flex;align-items:center;justify-content:space-between;padding:11px 2px;border-bottom:1px solid var(--hair)}",
    ".sff-t b{display:block;font-size:14px;font-weight:500;color:var(--tx)}.sff-t small{font-size:11.5px;color:var(--k)}",
    ".sf-card .sff-t:first-child{padding-top:2px}.sf-card .sff-t:last-child{border-bottom:0;padding-bottom:2px}",
    ".sff-t>span{font-size:12px;color:var(--acc)}.sff-t.ok b{opacity:.5;text-decoration:line-through}.sff-t.ok>span{color:#4f9d63}",
    '.sff-letter{margin:8px 0;padding:22px 20px;border-radius:6px;background:linear-gradient(180deg,#fff1cf,#f3d9a0);color:#6a1a14;font:16px/2 "STKaiti","KaiTi","Songti SC",serif;box-shadow:0 6px 24px rgba(0,0,0,.4)}',
    ".sff-letter p{margin:0 0 10px;white-space:pre-wrap}.sff-letter em{display:block;text-align:right;font-style:normal;color:#9a2a20}",
    "@keyframes sffFade{from{opacity:0}to{opacity:1}}",
  ].join("\n"));
})(window.__SF);
