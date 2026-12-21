/* 梭哈：勾选几项 → 合并成 1 次 AI → 后台分段写入各功能；失败的单项可单独重试 */
(function (SF) {
  "use strict";
  var ITEMS = [["visit", "走亲戚"], ["gala", "春晚节目单"], ["memoir", "年度回忆录"], ["rp", "红包祝福池"], ["nian", "打年兽台词"], ["cp", "春联"], ["rd", "灯谜"], ["zero", "零点祝福"]];
  var job = { run: false, st: {}, err: {}, cast: [] }, view = null;

  // 给任务加超时，免得某一项卡住拖死整个梭哈
  function tmo(p, ms, msg) {
    return new Promise(function (res, rej) {
      var t = setTimeout(function () { rej(new Error(msg)); }, ms);
      p.then(function (v) { clearTimeout(t); res(v); }, function (e) { clearTimeout(t); rej(e); });
    });
  }
  function badge() { var b = SF.appRoot && SF.appRoot.querySelector(".sf-all"); if (b) b.classList.toggle("ready", !!SF.ls.get("allin_ready", 0)); }
  function paint() { if (view) view(); }

  var DO = {
    visit: async function (cs, ask) {
      var cast = cs.map(function (c) { return { id: c.id, name: SF.cname(c) }; }), s = await SF.visit.story(cs, cast, ask);
      var a = (await SF.st.get("visits", [])) || [];
      a.unshift({ id: Date.now(), t: Date.now(), mode: "ai", title: "春节群像日记", cast: cast, events: s.events, end: s.end });
      if (!(await SF.st.set("visits", a.slice(0, 10)))) throw new Error("保存失败");
      SF.ls.set("visit_ready", 1); SF.visit.refreshBadge();
    },
    gala: async function (cs, ask) {
      var n = ((await SF.st.get("gala_cfg", null)) || {}).n || 5;
      var j = SF.parseJson(await ask("你是春晚总导演。演员：\n" + cs.map(function (c) { return "- " + SF.cname(c) + "（" + SF.persona(c).slice(0, 120) + "）"; }).join("\n"),
        "排一台新春晚会，共 " + n + " 个节目，类型从[歌舞、相声、小品、戏曲、魔术、朗诵、武术、合唱]里选，每个节目 1 到 3 位演员，每人至少上台一次。只输出 JSON：{\"title\":\"8字内\",\"programs\":[{\"name\":\"8字内\",\"kind\":\"类型\",\"cast\":[\"演员名\"],\"blurb\":\"20字内\"}]}"));
      if (!j || !Array.isArray(j.programs) || !j.programs.length) throw new Error("节目单不完整");
      var progs = j.programs.map(function (p, i) {
        var ids = cs.filter(function (c) { return (p.cast || []).indexOf(SF.cname(c)) >= 0; }).map(function (c) { return c.id; }).slice(0, 3);
        return { name: String(p.name || "新春节目").slice(0, 10), kind: p.kind || "小品", cast: ids.length ? ids : [cs[i % cs.length].id], blurb: String(p.blurb || "").slice(0, 24), pr: -1 };
      });
      await SF.st.set("gala_draft", { draft: { title: String(j.title || "新春大联欢").slice(0, 10), programs: progs }, st: { mode: "ai", n: n, pitch: [], sel: cs.map(function (c) { return c.id; }) } });
      SF.ls.set("gala_ready", 1); SF.gala.refreshBadge();
    },
    memoir: function (cs, ask) { return SF.memoir.fromAllin(cs[0], ask); },
    rp: function (cs, ask) { return SF.rp.addPool(cs[0], ask); },
    cp: function (cs, ask) { return SF.cp.make(cs[0], ask); },
    rd: function (cs, ask) { return SF.rd.make(cs[0], ask); },
    nian: async function (cs, ask) {
      var c = cs[0], a = SF.parseJson(await ask("你是" + SF.cname(c) + "。" + SF.persona(c), "玩家在玩“打年兽”，你在旁边看着。写 10 句你会说的话（加油或调侃年兽），每句 20 字内。只输出 JSON 字符串数组。"));
      if (!Array.isArray(a) || a.length < 3) throw new Error("台词不完整");
      var all = (await SF.st.get("nian_lines", {})) || {}; all[c.id] = a.map(function (x) { return String(x).slice(0, 30); }).slice(0, 12);
      await SF.st.set("nian_lines", all);
    },
    zero: async function (cs, ask, c) {
      if (!(await SF.hasVoice(c))) throw new Error(SF.cname(c) + "没有绑定 Voice ID");
      await SF.watch.prepare(c, "ai", ask);
    }
  };

  // 先收集每个任务的提示词，合并成一次调用，再把各段发回给对应任务
  async function start(keys, cs) {
    job.run = true; job.cast = cs; var asks = [], all = [], collected = [];
    keys.forEach(function (k) {
      job.st[k] = "run"; delete job.err[k];
      var list = k === "zero" ? cs : [null];
      var parts = list.map(function (c) {
        var got, ready = new Promise(function (r) { got = r; });
        var p = tmo(DO[k](cs, function (sys, usr) {
          return new Promise(function (res, rej) { asks.push({ sys: sys, usr: usr, res: res, rej: rej }); got(); });
        }, c), 420000, "等待超时，可单独重试");
        collected.push(Promise.race([ready, p.catch(function () {})]));
        return p;
      });
      all.push(Promise.allSettled(parts).then(function (rs) {
        var bad = rs.filter(function (r) { return r.status === "rejected"; })[0];
        job.st[k] = bad ? "fail" : "ok";
        if (bad) job.err[k] = (bad.reason && bad.reason.message) || String(bad.reason);
        paint();
      }));
    });
    paint();
    await Promise.race([Promise.all(collected), SF.wait(90000)]);
    if (asks.length) {
      try {
        var text = await SF.ai("你要一次完成多个互相独立的写作任务，每个任务按它自己的角色设定和格式要求来写。",
          asks.map(function (a, i) { return "【任务 " + i + "】\n角色设定：" + a.sys + "\n要求：" + a.usr; }).join("\n\n") +
          "\n\n按任务顺序输出。每个任务先单独一行写 ===编号===，下一行起只写它要求的 JSON。", 0.9);
        var seg = text.split(/^\s*===\s*(\d+)\s*===\s*$/m), map = {};
        for (var i = 1; i < seg.length; i += 2) map[seg[i]] = seg[i + 1];
        asks.forEach(function (a, i) { a.res(SF.parseJson(map[i]) ? map[i] : ""); });
      } catch (e) { asks.forEach(function (a) { a.rej(e); }); }
    }
    await Promise.all(all);
    job.run = false; SF.ls.set("allin_ready", 1); badge();
    var bad = keys.filter(function (k) { return job.st[k] === "fail"; }).length;
    SF.toast("梭哈完成" + (bad ? "，" + bad + " 项失败，可单独重试" : "")); paint();
  }

  async function open() {
    var L = SF.layer(SF.appRoot, "梭哈", { full: true, k: "ALL IN", key: "allin", onClose: function () { view = null; } });
    if (!L) return;
    var chars = await SF.chars(), cfg = SF.ls.get("allin_cfg", { sel: [], items: [] });
    var sel = cfg.sel.filter(function (id) { return chars.some(function (c) { return c.id === id; }); }), items = cfg.items;
    SF.ls.del("allin_ready"); badge();
    function picks() { return sel.map(function (id) { return chars.filter(function (c) { return c.id === id; })[0]; }); }
    function chip(attr, on, text) { return '<span class="sfchip' + (on ? " on" : "") + '" ' + attr + ">" + SF.esc(text) + "</span>"; }
    view = function () {
      if (!L.alive) return;
      var top = L.body.scrollTop, S = { run: "进行中…", ok: "完成", fail: "失败" };
      var h = '<p class="tip">一次写好多项，赌一把不被截断。</p><h4>角色（先点的是主角）</h4><div>' + chars.map(function (c) { return chip('data-c="' + SF.esc(c.id) + '"', sel.indexOf(c.id) >= 0, SF.cname(c)); }).join("") +
        "</div><h4>项目</h4><div>" + ITEMS.map(function (x) { return chip('data-i="' + x[0] + '"', items.indexOf(x[0]) >= 0, x[1]); }).join("") +
        '</div><p class="tip">走亲戚、春晚用全部角色（至少 2 位）；零点祝福每人一段；其余项目只用主角。</p><button class="sfb block" data-a="go" type="button"' + (job.run ? " disabled" : "") + ">" + (job.run ? "后台进行中…" : "梭哈") + "</button>";
      var done = ITEMS.filter(function (x) { return job.st[x[0]]; });
      if (done.length) h += '<h4>结果</h4><div class="sf-card">' + done.map(function (x) {
        var k = x[0], s = job.st[k];
        return '<div class="sfst-r"><span>' + x[1] + (job.err[k] ? '<br><small class="tip">' + SF.esc(job.err[k]) + "</small>" : "") + "</span>" +
          (s === "fail" && !job.run ? '<span class="sf-lnk" data-r="' + k + '">重试</span>' : "<b>" + (k === "gala" && s === "ok" ? "待确认，去春晚" : k === "memoir" && s === "ok" ? "文字完成" : S[s]) + "</b>") + "</div>";
      }).join("") + "</div>";
      L.body.innerHTML = h; L.body.scrollTop = top;
    };
    async function go(keys, cs) {
      if (job.run) return;
      if (!cs.length) { SF.toast("先选角色"); return; }
      if (cs.length > 6) { SF.toast("最多选 6 位角色"); return; }
      if (!keys.length) { SF.toast("先选项目"); return; }
      if (cs.length < 2 && (keys.indexOf("visit") >= 0 || keys.indexOf("gala") >= 0)) { SF.toast("走亲戚和春晚至少 2 位角色"); return; }
      var msg = "AI 1 次";
      if (keys.indexOf("gala") >= 0) msg += "；春晚确认节目单后写台词再 1 次";
      if (keys.indexOf("zero") >= 0) msg += "；零点语音最多 " + cs.length + " 次";
      if (keys.indexOf("memoir") >= 0) msg += "；回忆录按它的开关，配音最多 8 次、插图 2 次，并覆盖旧回忆录";
      if (await SF.confirm("调用 AI", msg + "。继续吗？")) start(keys, cs);
    }
    L.body.addEventListener("click", function (e) {
      var a = e.target.closest("[data-c],[data-i],[data-a],[data-r]"); if (!a) return;
      var d = a.dataset, list = d.c ? sel : items, v = d.c || d.i;
      if (v) { var n = list.indexOf(v); if (n >= 0) list.splice(n, 1); else list.push(v); SF.ls.set("allin_cfg", { sel: sel, items: items }); view(); }
      else { SF.audio.unlock(); if (d.r) go([d.r], job.cast); else go(ITEMS.map(function (x) { return x[0]; }).filter(function (k) { return items.indexOf(k) >= 0; }), picks()); }
    });
    view();
  }
  SF.allin = { open: open, refreshBadge: badge };
})(window.__SF);
