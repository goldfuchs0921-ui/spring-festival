/* 测试面板（左下角小棚）：不用等时间、不花额度就能测大部分功能
 * 场景时段预览的天空过渡与弹簧手感，参考了夏夏的AI灵感动效库第 26 期「昼夜穹顶开关」（MIT 协议，https://github.com/xiaxia-motion/xiaxia-motion-library）。 */
(function (SF) {
  "use strict";
  var GEARS = [["auto", "自动"], ["morning", "清晨"], ["noon", "正午"], ["dusk", "黄昏"], ["night", "夜晚"]];
  var NAME = { morning: "清晨", noon: "正午", dusk: "黄昏", night: "夜晚" };
  var X0 = 0.08, DX = 0.21; // 第 0 档的位置，和档位间距（占轨道宽度的比例）
  function gx(i) { return X0 + i * DX; }

  // 各档天空颜色（顶 / 底）与夜色程度 n（0 白天，1 夜晚）；第 0 档（自动）取当前真实时段
  var PAL = [
    null,
    { t: [156, 176, 192], b: [240, 200, 168], n: 0 },    // 清晨：灰蓝到暖橙
    { t: [79, 159, 224], b: [207, 234, 248], n: 0 },     // 正午：蓝到浅蓝
    { t: [110, 90, 168], b: [244, 165, 138], n: 0.35 },  // 黄昏：紫到橙粉
    { t: [12, 18, 48], b: [38, 48, 106], n: 1 }          // 夜晚：深蓝到靛
  ];
  var STARS = [[.08, .22, 1.1], [.16, .62, .9], [.24, .3, 1.3], [.33, .74, .8], [.41, .2, 1], [.48, .5, 1.2], [.56, .16, .9], [.63, .68, 1], [.7, .3, 1.2], [.78, .18, .85], [.86, .58, 1.1], [.93, .28, .9], [.12, .84, .7], [.37, .9, .7], [.59, .9, .8]];
  var CLOUDS = [[.2, .82, .2], [.44, .86, .26], [.7, .8, .22], [.9, .9, .18]];
  var SPRING_K = 360, SPRING_C = 23; // 弹簧刚度与阻尼（欠阻尼，松手后轻微回弹）
  var reduceMQ = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  function reduced() { return !!(reduceMQ && reduceMQ.matches); }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function rgb(c) { return "rgb(" + Math.round(c[0]) + "," + Math.round(c[1]) + "," + Math.round(c[2]) + ")"; }
  function rgba(c, a) { return "rgba(" + Math.round(c[0]) + "," + Math.round(c[1]) + "," + Math.round(c[2]) + "," + clamp(a, 0, 1).toFixed(3) + ")"; }
  function mixc(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }
  function periodSlot() { return { morning: 1, noon: 2, dusk: 3, night: 4 }[SF.period()] || 4; }
  function palOf(slot) { return PAL[slot === 0 ? periodSlot() : slot]; }

  // 连续位置 p（0–4）处的天空：在相邻两档之间插值
  function skyAt(p) {
    var q = clamp(p, 0, 4), i = Math.min(3, Math.floor(q)), t = smooth(q - i);
    var A = palOf(i), B = palOf(i + 1);
    return { t: mixc(A.t, B.t, t), b: mixc(A.b, B.b, t), n: lerp(A.n, B.n, t) };
  }

  // 在 canvas 上画一帧：天空渐变 + 星星 + 太阳/月亮 + 云
  function drawSky(cv, p, now) {
    var tr = cv.parentNode, W = tr.clientWidth, H = tr.clientHeight;
    if (!W || !H) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var bw = Math.round(W * dpr), bh = Math.round(H * dpr);
    if (cv.width !== bw || cv.height !== bh) { cv.width = bw; cv.height = bh; }
    var c = cv.getContext("2d");
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);

    var s = skyAt(p), n = s.n;
    var g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, rgb(s.t));
    g.addColorStop(1, rgb(s.b));
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);

    // 星星：夜色超过一定程度后淡入并闪烁
    var starA = smooth((n - 0.12) / 0.78);
    if (starA > 0) {
      for (var i = 0; i < STARS.length; i++) {
        var st = STARS[i], tw = 0.55 + 0.45 * Math.sin(now * 0.0045 + i * 1.7);
        c.beginPath();
        c.arc(st[0] * W, st[1] * H, st[2] * 1.4, 0, Math.PI * 2);
        c.fillStyle = "rgba(255,253,240," + (starA * tw * 0.9).toFixed(3) + ")";
        c.fill();
      }
    }

    // 太阳 / 月亮：同一个圆，沿弧线移动；白天暖黄，夜晚冷白（简洁圆月，不画陨石坑）
    var k = clamp(p / 4, 0, 1);
    var ox = W * (0.12 + 0.76 * k), oy = H * (0.6 - 0.3 * Math.sin(Math.PI * k)), r = H * 0.3;
    var glowC = mixc([255, 214, 120], [170, 200, 255], n), glowA = lerp(0.5, 0.32, n);
    var gl = c.createRadialGradient(ox, oy, r * 0.6, ox, oy, r * 2.4);
    gl.addColorStop(0, rgba(glowC, glowA));
    gl.addColorStop(1, rgba(glowC, 0));
    c.fillStyle = gl;
    c.beginPath(); c.arc(ox, oy, r * 2.4, 0, Math.PI * 2); c.fill();
    var og = c.createRadialGradient(ox - r * 0.3, oy - r * 0.35, r * 0.2, ox, oy, r);
    og.addColorStop(0, rgb(mixc([255, 246, 178], [248, 250, 255], n)));
    og.addColorStop(0.6, rgb(mixc([255, 206, 62], [218, 224, 238], n)));
    og.addColorStop(1, rgb(mixc([242, 152, 24], [154, 166, 192], n)));
    c.fillStyle = og;
    c.beginPath(); c.arc(ox, oy, r, 0, Math.PI * 2); c.fill();

    // 云：白天在底部，夜色加深时下沉离开
    var ca = 1 - smooth(n * 1.1), sink = smooth(n) * H * 0.7;
    if (ca > 0.02) {
      c.fillStyle = "rgba(255,255,255," + (ca * 0.95).toFixed(3) + ")";
      c.beginPath();
      for (var j = 0; j < CLOUDS.length; j++) {
        var cl = CLOUDS[j], cr = cl[2] * H;
        c.moveTo(cl[0] * W + cr, cl[1] * H + sink);
        c.arc(cl[0] * W, cl[1] * H + sink, cr, 0, Math.PI * 2);
      }
      c.fill();
    }
  }

  SF.test = {
    open: function () {
      var L = SF.layer(SF.appRoot, "测试面板", { full: true, k: "TEST" });
      var key = SF.forcePeriod || "auto", gi = function (k) { return GEARS.map(function (g) { return g[0]; }).indexOf(k); };
      var btn = function (a, t, g) { return '<button class="sfb sm ' + (g === false ? "" : "ghost") + '" data-a="' + a + '" type="button">' + t + "</button>"; };
      L.body.innerHTML =
        "<h4>场景时段预览</h4>" +
        '<div class="sf-card"><div class="sft-hd"><span>当前时段</span><b class="sft-cur"></b>' + btn("rst", "↻ Reset") + "</div>" +
        '<div class="sft-track"><canvas class="sft-cv"></canvas><i class="sft-th"></i></div>' +
        '<div class="sft-lbs">' + GEARS.map(function (g, i) { return '<span role="button" tabindex="0" data-g="' + g[0] + '" style="left:' + gx(i) * 100 + '%">' + g[1] + "</span>"; }).join("") + "</div></div>" +
        "<h4>时间</h4><div class=\"sf-card sft-grid\">" + btn("t10", "拨到零点前10秒", false) + btn("treal", "恢复真实时间") + btn("mid", "立刻预演零点") + "</div>" +
        "<h4>福卡</h4><div class=\"sf-card sft-grid\">" + btn("extra", "额外抽一张") + btn("fill", "发满五福") + btn("day", "重置今日签到") + btn("once", "重置首次任务") + btn("fzero", "福卡清零") + "</div>" +
        "<h4>音效试听</h4><div class=\"sf-card sft-grid\">" + [["launch", "升空"], ["burst", "爆炸"], ["demo", "连放10次"], ["text", "文字烟花"], ["packet", "拆红包"], ["flip", "福卡"], ["snip", "剪纸"], ["save", "保存"]].map(function (s) { return btn("snd_" + s[0], s[1]); }).join("") + "</div>" +
        "<h4>清理数据</h4><div class=\"sf-card sft-grid\">" + btn("cv", "清空语音缓存") + btn("crp", "清空红包记录") + btn("cpool", "清空祝福池") + btn("ccut", "清空作品墙") + btn("ccp", "清空我的春联") + btn("crd", "重置灯谜进度") + btn("cnn", "清空打年兽记录") + btn("cmm", "清空年度回忆录") + btn("cgala", "清空我的春晚") + "</div>" +
        "<h4>存储自检</h4><div class=\"sf-card\"><p class=\"tip sft-tip\">红包记录和祝福池现在走共享存储，聊天里和 App 里都能读写；这里检查的是 App 自己的存储。</p>" + btn("self", "自检") + "</div>" +
        '<p class="tip sft-foot">新春年味 v' + SF.VER + "　GoldFuchs &amp; Claude</p>";

      var track = L.body.querySelector(".sft-track"), cv = L.body.querySelector(".sft-cv"), th = L.body.querySelector(".sft-th"), curEl = L.body.querySelector(".sft-cur");
      var THEMES = ["sft-night", "sft-day", "sft-morning", "sft-noon", "sft-dusk"];

      // pos：当前连续位置（档位序号，0–4）；target：弹簧目标档位
      var pos = Math.max(0, gi(key)), target = pos, vel = 0, dragging = false, lastP = 0, lastT = 0, raf = 0, last = 0;
      var shownTheme = null, shownThumb = null;

      function thumbPeriod(p) { var nm = GEARS[Math.round(clamp(p, 0, 4))][0]; return nm === "auto" ? SF.period() : nm; }

      function paint() {
        var ep = thumbPeriod(pos);
        th.style.left = (X0 + pos * DX) * 100 + "%";
        if (shownThumb !== ep) { shownThumb = ep; th.className = "sft-th " + ep; }
        drawSky(cv, pos, performance.now());
      }

      function setTarget(idx) {
        target = idx;
        var k = GEARS[idx][0];
        [].forEach.call(L.body.querySelectorAll(".sft-lbs span"), function (n) { n.classList.toggle("on", n.dataset.g === k); });
        curEl.textContent = k === "auto" ? "自动 · " + NAME[SF.period()] : NAME[k];
        if (shownTheme !== k) {
          shownTheme = k;
          THEMES.forEach(function (t) { L.el.classList.remove(t); });
          L.el.classList.add(SF.themeFor(k));
        }
      }

      function apply(k) { key = k; SF.forcePeriod = k === "auto" ? null : k; if (SF.app) SF.app.refreshScene(); }

      function settle() {
        pos = target; vel = 0; last = 0; raf = 0;
        paint();
        apply(GEARS[target][0]);
      }

      function frame(ts) {
        raf = 0;
        var dt = last ? Math.min(0.033, (ts - last) / 1000) : 0.016;
        last = ts;
        var acc = -SPRING_K * (pos - target) - SPRING_C * vel;
        vel += acc * dt;
        pos += vel * dt;
        if (Math.abs(pos - target) < 0.0008 && Math.abs(vel) < 0.01) { settle(); return; }
        paint();
        raf = requestAnimationFrame(frame);
      }
      function startLoop() { if (!raf) raf = requestAnimationFrame(frame); }
      function stopLoop() { if (raf) { cancelAnimationFrame(raf); raf = 0; } last = 0; }

      // 松手后弹簧吸附到目标档；减少动态效果时直接跳到目标
      function springTo(idx) {
        setTarget(idx);
        if (reduced()) { stopLoop(); pos = idx; vel = 0; paint(); apply(GEARS[idx][0]); return; }
        last = 0;
        startLoop();
      }

      function snapTo(k) { springTo(Math.max(0, gi(k))); }

      setTarget(pos);
      paint();

      // 拖动圆点：跟手，松手时按速度决定去向（快速甩动会滑到下一档）
      function fromX(e) {
        var r = track.getBoundingClientRect();
        return clamp(((e.clientX - r.left) / r.width - X0) / DX, 0, 4);
      }
      track.addEventListener("pointerdown", function (e) {
        dragging = true;
        try { track.setPointerCapture(e.pointerId); } catch (x) {}
        stopLoop();
        pos = fromX(e); vel = 0; lastP = pos; lastT = performance.now();
        paint();
      });
      track.addEventListener("pointermove", function (e) {
        if (!dragging) return;
        var np = fromX(e), now = performance.now(), dt = Math.max(0.008, (now - lastT) / 1000);
        vel = vel * 0.6 + ((np - lastP) / dt) * 0.4;
        pos = np; lastP = np; lastT = now;
        paint();
      });
      function end(e) {
        if (!dragging) return;
        dragging = false;
        if (performance.now() - lastT > 80) vel = 0; // 停住太久再松手，不按旧速度甩
        var idx = clamp(Math.round(pos + vel * 0.12), 0, 4);
        if (SF.sfx) SF.sfx.tap();
        springTo(idx);
      }
      track.addEventListener("pointerup", end);
      track.addEventListener("pointercancel", end);

      // 尺寸变化时重画；夜档星星轻微闪烁（空闲时才画，面板关闭后自动停）
      if (window.ResizeObserver) new ResizeObserver(function () { if (!raf) paint(); }).observe(track);
      var twinkle = setInterval(function () {
        if (!cv.isConnected) { clearInterval(twinkle); stopLoop(); return; }
        if (!raf && !dragging && !reduced() && skyAt(pos).n > 0.12) paint();
      }, 240);

      L.body.addEventListener("keydown", function (e) {
        if (e.key !== "Enter" && e.key !== " ") return;
        var a = e.target.closest(".sft-lbs span");
        if (!a || a.tagName === "BUTTON" || a.tagName === "INPUT") return;
        e.preventDefault(); a.click();
      });
      L.body.addEventListener("click", async function (e) {
        var g = e.target.closest(".sft-lbs span");
        if (g) { snapTo(g.dataset.g); return; }
        var n = e.target.closest("[data-a]"); if (!n) return;
        SF.audio.unlock();
        var a = n.dataset.a;
        if (a === "rst") { snapTo("auto"); return; }
        if (a && a.indexOf("snd_") === 0) { if (SF.sfx && SF.sfx[a.slice(4)]) SF.sfx[a.slice(4)](); return; }
        if (a === "t10") { SF.offset = SF.TARGET - 10000 - Date.now(); SF.toast("已拨到零点前10秒，回首页看倒计时"); L.close(); if (SF.app) SF.app.refreshScene(); }
        else if (a === "treal") { SF.offset = 0; SF.toast("已恢复真实时间"); if (SF.app) SF.app.refreshScene(); }
        else if (a === "mid") { L.close(); SF.watch.midnight(); }
        else if (a === "extra") { await SF.fortune.testExtra(); }
        else if (a === "fill") { await SF.fortune.testFill(); SF.toast("五福已发满"); }
        else if (a === "day") { await SF.fortune.testDay(); SF.toast("今日签到已重置"); }
        else if (a === "once") { await SF.fortune.testOnce(); SF.toast("首次任务已重置"); }
        else if (a === "fzero") { if (await SF.confirm("福卡清零", "确定清空所有福卡和新年大礼吗？")) { await SF.fortune.testReset(); SF.toast("已清零"); } }
        else if (a === "cv") {
          if (!(await SF.confirm("清空语音", "已保存的零点语音会被删除，再用就要重新合成（花一次语音费用）。继续吗？"))) return;
          var cs = await SF.chars(); for (var i = 0; i < cs.length; i++) await SF.st.del("zv_" + cs[i].id); SF.toast("语音缓存已清空");
        }
        else if (a === "crp") { SF.ls.del("rp_records"); SF.toast("红包记录已清空"); }
        else if (a === "cpool") { var c2 = await SF.chars(); for (var j = 0; j < c2.length; j++) SF.ls.del("rp_pool_" + c2[j].id); SF.toast("祝福池已清空"); }
        else if (a === "ccut") { if (await SF.confirm("清空作品墙", "所有窗花作品会被删除。继续吗？")) { await SF.st.del("cuts"); await SF.st.del("cut_wall"); SF.toast("已清空"); } }
        else if (a === "ccp") { if (await SF.confirm("清空春联", "我的春联会被全部删除。继续吗？")) { await SF.st.del("couplets"); SF.toast("已清空"); } }
        else if (a === "crd") { await SF.st.del("riddles"); SF.toast("灯谜进度已重置"); }
        else if (a === "cnn") { if (await SF.confirm("清空打年兽记录", "最高分、最高连击、今日局数和已存的台词都会清掉。继续吗？")) { await SF.st.del("nian"); await SF.st.del("nian_lines"); SF.toast("已清空"); } }
        else if (a === "cmm") { if (await SF.confirm("清空年度回忆录", "所有角色已整理的回忆录（文字、配音、插图）会被删除。继续吗？")) { await SF.memoir.clearAll(); SF.toast("已清空"); } }
        else if (a === "cgala") { if (await SF.confirm("清空春晚", "已保存的春晚和设置会被删除。继续吗？")) { await SF.st.del("gala_shows"); await SF.st.del("gala_cfg"); SF.toast("已清空"); } }
        else if (a === "self") {
          var ok = await SF.st.set("selftest", { t: Date.now() }), back = await SF.st.get("selftest", null);
          await SF.st.del("selftest");
          SF.toast(ok && back ? "存储正常" : "存储异常：写入或读取失败");
        }
      });
      return L;
    }
  };

  SF.cssApp.push(`
.sft-hd{display:flex;align-items:center;gap:10px}
.sft-hd span{font-size:13px;color:var(--k);letter-spacing:.1em}
.sft-hd b{flex:1;font:600 24px/1 -apple-system,"PingFang SC",sans-serif;color:var(--big);white-space:nowrap}
.sft-track{position:relative;height:64px;margin:16px 0 4px;border-radius:999px;overflow:hidden;background:var(--cbg);border:1px solid var(--cbd);touch-action:none}
.sft-cv{position:absolute;inset:0;width:100%;height:100%;display:block}
.sft-th{position:absolute;top:50%;width:30px;height:30px;margin:-15px 0 0 -15px;border-radius:50%;pointer-events:none}
.sft-th.morning{background:radial-gradient(circle at 35% 30%,#fffbe8,#ffe9a8);box-shadow:0 0 14px rgba(255,236,170,.9)}
.sft-th.noon{background:radial-gradient(circle at 35% 30%,#ffffff,#ffe27a);box-shadow:0 0 18px rgba(255,236,120,1)}
.sft-th.dusk{background:radial-gradient(circle at 35% 30%,#fff0c4,#ffb86b);box-shadow:0 0 16px rgba(255,190,110,.95)}
.sft-th.night{background:radial-gradient(circle at 35% 30%,#ffffff,#d9dcf2);box-shadow:inset -7px -3px 0 0 rgba(120,130,175,.4),0 0 14px rgba(200,210,255,.8)}
.sft-lbs{position:relative;height:36px}
.sft-lbs span{position:absolute;top:6px;transform:translateX(-50%);font-size:13px;color:var(--k);white-space:nowrap;padding:2px 4px}
.sft-lbs span.on{color:var(--big);font-weight:700}
.sft-lbs span.on::after{content:"";position:absolute;left:50%;top:24px;width:5px;height:5px;margin-left:-2.5px;border-radius:50%;background:#d6412c}
.sft-grid{display:flex;flex-wrap:wrap;gap:8px}
.sft-tip{margin:0 0 10px}
.sft-foot{margin-top:22px;text-align:center}
.sft-lbs span{cursor:pointer;-webkit-tap-highlight-color:transparent}
.sft-lbs span:focus-visible{outline:2px solid var(--big);outline-offset:2px;border-radius:4px}
`);
})(window.__SF);
