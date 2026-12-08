/* 设置：音效开关、音量、节拍校准入口、储存空间统计、测试面板入口。
 * 储存统计按字符数估算（语音、插图是 base64 文字，所以和实际占用接近）。 */
(function (SF) {
  "use strict";
  var MEMO_A = ["cover", "goals", "id", "memory", "notes", "letter", "end", "ltr"], MEMO_I = ["cover", "memory"];

  function fmtSize(n) {
    if (n < 1024) return n + " 字节";
    if (n < 1048576) return (n / 1024).toFixed(1) + " KB";
    return (n / 1048576).toFixed(2) + " MB";
  }
  function strLen(v) { try { return v == null ? 0 : JSON.stringify(v).length; } catch (e) { return 0; } }
  async function sumKeys(keys) {
    var t = 0;
    for (var i = 0; i < keys.length; i++) t += strLen(await SF.st.get(keys[i], null));
    return t;
  }
  async function usage() {
    var cs = await SF.chars(), ids = cs.map(function (c) { return c.id; }), memo = [], rows = [], i, j;
    ids.forEach(function (id) {
      memo.push("memoir_" + id, "memoir_pos_" + id);
      MEMO_A.forEach(function (k) { memo.push("memoir_a_" + id + "_" + k); });
      MEMO_I.forEach(function (k) { memo.push("memoir_i_" + id + "_" + k); });
    });
    var groups = [
      ["剪纸窗花", ["cuts", "cut_wall"]],
      ["春联", ["couplets"]],
      ["守岁语音", ["zero_cfg"].concat(ids.map(function (id) { return "zv_" + id; }))],
      ["年度回忆录", memo],
      ["春晚", ["gala_shows", "gala_cfg", "gala_draft"]],
      ["走亲戚日记", ["visits", "visit_cfg"]],
      ["福卡、灯谜、年兽", ["fortune", "riddles", "nian", "nian_lines", "nian_cal"]]
    ];
    for (i = 0; i < groups.length; i++) rows.push([groups[i][0], await sumKeys(groups[i][1])]);
    var loc = 0;
    try {
      for (j = 0; j < localStorage.length; j++) {
        var k = localStorage.key(j);
        if (k && k.indexOf("sf:") === 0) loc += k.length + String(localStorage.getItem(k) || "").length;
      }
    } catch (e) {}
    rows.push(["红包记录与本地缓存", loc]);
    return rows;
  }
  function paintTop() {
    var b = SF.appRoot && SF.appRoot.querySelector(".sf-snd"); if (!b) return;
    var on = SF.sfx.enabled(); b.textContent = on ? "♪" : "静"; b.classList.toggle("off", !on);
  }

  SF.settings = {
    open: function () {
      var L = SF.layer(SF.appRoot, "设置", { full: true, k: "SETTINGS", key: "settings" });
      if (!L) return L;
      function pct(v) { return Math.round(v * 100); }
      function render() {
        if (!L.alive) return;
        var on = SF.sfx.enabled(), v = SF.sfx.getVol();
        L.body.innerHTML =
          "<h4>音频</h4>" +
          '<div class="sf-card">' +
          '<div class="sfst-r"><span>音效</span><div class="sf-seg sfst-seg"><span data-o="1" class="' + (on ? "on" : "") + '">开</span><span data-o="0" class="' + (on ? "" : "on") + '">关</span></div></div>' +
          '<div class="sfst-v"><span>背景音量</span><b data-l="bgm">' + pct(v.bgm) + '%</b></div><input type="range" class="sfst-rg" data-k="bgm" min="0" max="100" step="5" value="' + pct(v.bgm) + '">' +
          '<div class="sfst-v"><span>命中音量</span><b data-l="hit">' + pct(v.hit) + '%</b></div><input type="range" class="sfst-rg" data-k="hit" min="0" max="100" step="5" value="' + pct(v.hit) + '">' +
          '<div class="sfrow" style="gap:10px;margin-top:14px"><button class="sfb sm" data-a="prev" type="button">试听</button><button class="sfb sm ghost" data-a="vdef" type="button">恢复默认音量</button></div>' +
          '<div class="sfst-r" style="margin-top:6px"><span>音频排查与节拍校准</span><span class="sf-lnk" data-a="cal">打开</span></div>' +
          "</div>" +
          '<h4>储存空间</h4><div class="sf-card sfst-use"><p class="tip" style="margin:0">计算中…</p></div>' +
          '<h4>其他</h4><div class="sf-card"><div class="sfst-r"><span>测试面板</span><span class="sf-lnk" data-a="test">打开</span></div></div>' +
          '<p class="tip" style="margin-top:22px;text-align:center">新春年味 v' + SF.VER + "</p>";
        usage().then(function (rows) {
          var box = L.alive && L.body.querySelector(".sfst-use"); if (!box) return;
          var total = 0;
          rows.forEach(function (r) { total += r[1]; });
          box.innerHTML = rows.map(function (r) { return '<div class="sfst-r"><span>' + SF.esc(r[0]) + "</span><b>" + fmtSize(r[1]) + "</b></div>"; }).join("") +
            '<div class="sfst-r"><span>合计</span><b>' + fmtSize(total) + "</b></div>" +
            '<p class="tip" style="margin:8px 0 0">按字符数估算。想清理哪一类，到测试面板里点对应的清空。</p>';
        });
      }
      L.body.addEventListener("click", function (e) {
        var a = e.target.closest("[data-o],[data-a]"); if (!a) return;
        SF.audio.unlock();
        if (a.dataset.o != null) { SF.sfx.set(a.dataset.o === "1"); paintTop(); if (a.dataset.o === "1") SF.sfx.tap(); render(); }
        else if (a.dataset.a === "prev") { if (!SF.sfx.enabled()) SF.toast("音效是关着的，先把上面的开关打开"); else SF.sfx.preview(); }
        else if (a.dataset.a === "vdef") { SF.sfx.resetVol(); render(); }
        else if (a.dataset.a === "cal") { if (SF.nian && SF.nian.openSettings) SF.nian.openSettings(); }
        else if (a.dataset.a === "test") { if (SF.test) SF.test.open(); }
      });
      L.body.addEventListener("input", function (e) {
        var r = e.target.closest(".sfst-rg"); if (!r) return;
        SF.sfx.setVol(r.dataset.k, +r.value / 100);
        var lb = L.body.querySelector('[data-l="' + r.dataset.k + '"]'); if (lb) lb.textContent = r.value + "%";
      });
      render();
      return L;
    }
  };

  SF.cssApp.push(`
.sfst-r{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 2px;border-bottom:1px solid var(--hair);font-size:14px;color:var(--tx)}
.sf-card .sfst-r:first-child{padding-top:2px}.sf-card .sfst-r:last-child{border-bottom:0;padding-bottom:2px}
.sfst-r b{font-weight:500;color:var(--ctx);font-variant-numeric:tabular-nums}
.sfst-seg{flex:0 0 120px}
.sfst-v{display:flex;justify-content:space-between;margin:14px 0 6px;font-size:13px;color:var(--ctx)}.sfst-v b{font-weight:600;color:var(--big)}
.sfst-rg{width:100%;accent-color:var(--acc)}
`);
})(window.__SF);
