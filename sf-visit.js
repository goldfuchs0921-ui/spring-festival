/* 走亲戚：选 2~6 位角色 → 春节这一天互相串门，碰上 6~8 个小事件（上午/中午/晚上）→ 头像演出 → 春节群像日记 → 可发到聊天/群聊。
 * 预设免费；AI 模式一次调用写完整篇（调用前先确认）。
 * 想加预设事件：往 TPL 里加 { s:时段(0上午/1中午/2晚上), n:人数(1~3), e:"表情", t:"事件名", L:[[演员序号,"台词"],...] }，台词里 {0} {1} {2} 会换成演员名。 */
(function (SF) {
  "use strict";
  var SEGS = ["上午", "中午", "晚上"];
  var TPL = [
    { s: 0, n: 2, e: "📜", t: "贴春联", L: [[0, "左边高一点，再高一点！"], [1, "你站的是梯子，不是裁判席。"], [0, "好，歪了，不过歪得很有福气。"]] },
    { s: 0, n: 2, e: "🥟", t: "包饺子", L: [[0, "我包的这个像元宝！"], [1, "那是馅漏了，叫破财消灾。"], [0, "……下锅前别告诉别人是我包的。"]] },
    { s: 0, n: 2, e: "🙇", t: "上门拜年", L: [[0, "新年好，给您拜年了！"], [1, "来就来，还带这么大一个礼盒？"], [0, "里面是我的诚意，和一点零食。"]] },
    { s: 0, n: 2, e: "🚪", t: "走错门", L: [[0, "咦，这家的春联怎么不一样？"], [1, "因为这是我家，你的在隔壁。"], [0, "那既然来了，我坐会儿再走。"]] },
    { s: 0, n: 1, e: "🛍️", t: "买年货", L: [[0, "年货清单第一条：别买多。第二条：算了，都买。"], [0, "袋子好沉，但红色的东西看起来都很对。"]] },
    { s: 1, n: 3, e: "🍲", t: "团圆饭", L: [[0, "人到齐了，开饭！"], [1, "这条鱼要留着，年年有余。"], [2, "那我只吃鱼旁边的菜。"], [0, "{2}说得对，年年有余，菜也有余。"]] },
    { s: 1, n: 2, e: "🍚", t: "互相夹菜", L: [[0, "这碗饺子我给你留着。"], [1, "那我把最大的那个夹给你。"], [0, "夹来夹去，饭都凉了。"]] },
    { s: 1, n: 2, e: "🧧", t: "抢红包", L: [[0, "红包来了！我先——"], [1, "手速这种事，不能让。"], [0, "你抢了八块八，我抢了零点零一。"], [1, "这叫运气守恒。"]] },
    { s: 1, n: 2, e: "💍", t: "被催婚", L: [[0, "今年有没有打算？"], [1, "有，打算把这碗饭吃完。"], [0, "我是问……"], [1, "我也是在回答。"]] },
    { s: 1, n: 3, e: "🀄", t: "凑一桌", L: [[0, "来来来，凑一桌。"], [1, "我手气不好，先说好。"], [2, "这句话我听{1}说了三年了。"], [1, "今年我说的是真的。"]] },
    { s: 1, n: 2, e: "🃏", t: "斗地主", L: [[0, "这把我叫地主！"], [1, "你叫了我就压。"], [0, "你是在压我，还是在压岁钱？"]] },
    { s: 1, n: 1, e: "😴", t: "饭后犯困", L: [[0, "就眯五分钟……"], [0, "（醒来）怎么天都黑了一半？"]] },
    { s: 2, n: 2, e: "📺", t: "看春晚", L: [[0, "这个小品我去年好像看过。"], [1, "你每年都这么说，每年还都笑。"], [0, "因为笑点会自己长腿跑回来。"]] },
    { s: 2, n: 2, e: "🧨", t: "放鞭炮", L: [[0, "点火的人往后站！"], [1, "我在后面，是你离得太近。"], [0, "我只是想听得更清楚一点。"]] },
    { s: 2, n: 2, e: "🕯️", t: "守岁打瞌睡", L: [[0, "我们说好一起熬到零点的。"], [1, "我现在是在闭目养神。"], [0, "你的养神声音有点大。"]] },
    { s: 2, n: 3, e: "💰", t: "发压岁钱", L: [[0, "来，一人一个，不许当面拆。"], [1, "我可以背对着你拆吗？"], [2, "他拆的时候，我也想看。"], [0, "都有，都有，今年大家都平安。"]] },
    { s: 2, n: 2, e: "🎆", t: "看烟花", L: [[0, "看，那朵是金色的。"], [1, "你每一朵都说是金色的。"], [0, "因为每一朵都值得被这样叫。"]] },
    { s: 2, n: 1, e: "🌙", t: "悄悄许愿", L: [[0, "新年的愿望，不说出来才灵。"], [0, "但我可以悄悄说一句：愿大家都在。"]] }
  ];
  var ENDS = [
    "这一天走了好几家，吃了好几顿，笑了好几回。新的一年，大家都要好好的。",
    "热闹是真的，困也是真的，不过最难得的是，每一桌都有人在等。",
    "走完这一圈才发现，春节最好的地方，是总有一扇门为你开着。"
  ];
  var EMO = [[/红包|压岁/, "🧧"], [/饺|汤圆|元宵/, "🥟"], [/饭|宴|菜|吃|厨/, "🍲"], [/春联|对联|福字/, "📜"], [/牌|麻将|地主/, "🀄"], [/鞭炮|炮|爆竹/, "🧨"], [/烟花|焰火/, "🎆"], [/春晚|电视|小品/, "📺"], [/睡|瞌睡|困|守岁/, "😴"], [/婚|相亲/, "💍"], [/门/, "🚪"], [/拜年|串门/, "🙇"], [/愿/, "🌙"], [/灯/, "🏮"]];
  var STOP = /[，。！？!?,.…~、；：（）()“”"\s]/, POOL = [1, 1.122, 1.26, 1.5, 1.68, 2];
  var menuRender = null;

  function emojiOf(t) { for (var i = 0; i < EMO.length; i++) if (EMO[i][0].test(t)) return EMO[i][1]; return "🏮"; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function hash(s) { var h = 0; s = String(s); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }
  function clean(t, n) { return String(t == null ? "" : t).trim().replace(/^["“「]|["”」]$/g, "").slice(0, n || 40); }
  function fmtDate(t) { var d = new Date(t); return (d.getMonth() + 1) + "/" + d.getDate(); }
  function nameOf(it, id) { for (var i = 0; i < it.cast.length; i++) if (it.cast[i].id === id) return it.cast[i].name; return "TA"; }
  function idByName(cast, name) {
    name = String(name || "").trim(); if (!name) return null;
    var i;
    for (i = 0; i < cast.length; i++) if (cast[i].name === name) return cast[i].id;
    for (i = 0; i < cast.length; i++) if (name.indexOf(cast[i].name) >= 0 || cast[i].name.indexOf(name) >= 0) return cast[i].id;
    return null;
  }

  // ---------- 预设 ----------
  function presetStory(cast) {
    var k = cast.length, tot = 6 + Math.floor(Math.random() * 3), q = [2, 2, 2], uses = {}, used = {}, events = [], x;
    for (x = tot - 6; x > 0; x--) q[Math.floor(Math.random() * 3)]++;
    cast.forEach(function (c) { uses[c.id] = 0; });
    function pickActors(n) {
      var arr = shuffle(cast).sort(function (a, b) { return uses[a.id] - uses[b.id]; }).slice(0, n);
      arr.forEach(function (c) { uses[c.id]++; });
      return shuffle(arr);
    }
    [0, 1, 2].forEach(function (sg) {
      for (var i = 0; i < q[sg]; i++) {
        var pool = [], idx;
        for (idx = 0; idx < TPL.length; idx++) if (!used[idx] && TPL[idx].n <= k && TPL[idx].s === sg) pool.push(idx);
        if (!pool.length) for (idx = 0; idx < TPL.length; idx++) if (!used[idx] && TPL[idx].n <= k) pool.push(idx);
        if (!pool.length) break;
        var ti = SF.pick(pool); used[ti] = 1;
        var tp = TPL[ti], actors = pickActors(tp.n), names = actors.map(function (c) { return c.name; });
        events.push({
          seg: sg, title: tp.t, e: tp.e, who: actors.map(function (c) { return c.id; }),
          lines: tp.L.map(function (l) { return { w: actors[l[0] % actors.length].id, t: l[1].replace(/\{(\d)\}/g, function (m, d) { return names[(+d) % names.length]; }) }; })
        });
      }
    });
    return { events: events, end: SF.pick(ENDS) };
  }

  // ---------- AI：一次写完 ----------
  async function aiStory(chars, cast) {
    var sys = "你是春节群像日记的编剧，熟悉每位角色的性格，所有台词必须符合各自的人设。角色资料：\n" + chars.map(function (c) { return "- " + SF.cname(c) + "（" + SF.persona(c).slice(0, 180).replace(/\s+/g, " ") + "）"; }).join("\n");
    var n = 6 + Math.floor(Math.random() * 3);
    var usr = "请让上面这些角色在春节这一天互相串门，碰上各种小事。共 " + n + " 个事件，按时间分成上午、中午、晚上三段（seg 用 0、1、2，每段至少 2 个）。" +
      "事件可以是抢红包、被催婚、吃团圆饭、贴春联、包饺子、打牌、守岁打瞌睡、走错门、放鞭炮……也可以自己想，要有笑点或温情。" +
      "每个事件 1 到 3 位角色参与（名字只能从上面选），每个事件 2 到 4 句台词，每句 30 字以内，口语化，不要旁白，不要提分数或系统。每位角色至少出场一次。" +
      "再写一句 end：这一天的收尾总结，40 字以内。只输出 JSON：{\"events\":[{\"seg\":0,\"title\":\"事件名(6字内)\",\"who\":[\"名字\"],\"lines\":[{\"who\":\"名字\",\"text\":\"台词\"}]}],\"end\":\"\"}";
    var j = SF.parseJson(await SF.ai(sys, usr, 0.95));
    if (!j || !Array.isArray(j.events)) throw new Error("没有拿到事件，请再试一次");
    var events = [];
    j.events.slice(0, 10).forEach(function (ev) {
      var who = [], lines = [];
      (Array.isArray(ev && ev.who) ? ev.who : []).forEach(function (nm) { var id = idByName(cast, nm); if (id && who.indexOf(id) < 0) who.push(id); });
      (Array.isArray(ev && ev.lines) ? ev.lines : []).forEach(function (l) {
        var id = idByName(cast, l && l.who), t = clean(l && l.text, 40);
        if (!id || !t) return;
        if (who.indexOf(id) < 0) { if (who.length >= 3) return; who.push(id); }
        lines.push({ w: id, t: t });
      });
      lines = lines.slice(0, 5);
      var title = clean(ev && ev.title, 8);
      if (lines.length < 2 || !title) return;
      events.push({ seg: clamp(Math.floor(+(ev && ev.seg) || 0), 0, 2), title: title, e: emojiOf(title), who: who, lines: lines });
    });
    if (events.length < 5) throw new Error("写出来的事件太少，请再试一次");
    events = events.map(function (e, i) { e._i = i; return e; }).sort(function (a, b) { return a.seg - b.seg || a._i - b._i; });
    events.forEach(function (e) { delete e._i; });
    return { events: events, end: clean(j.end, 50) || SF.pick(ENDS) };
  }

  // ---------- 聊天卡片 ----------
  function modelOf(it) {
    var s = "我把春节这天走亲戚的事写成了一篇《" + it.title + "》发给你。参加的有" + it.cast.map(function (c) { return c.name; }).join("、") + "。";
    it.events.forEach(function (ev) {
      s += SEGS[ev.seg] + "，【" + ev.title + "】：" + ev.lines.map(function (l) { return nameOf(it, l.w) + "说“" + l.t + "”"; }).join("；") + "。";
    });
    s += "结尾：" + it.end;
    return s.length > 1400 ? s.slice(0, 1400) + "……" : s;
  }
  function cardOf(it) {
    return {
      messageType: "visit-diary",
      cardData: { title: it.title, date: fmtDate(it.t), cast: it.cast.map(function (c) { return c.name; }), titles: it.events.map(function (e) { return e.title; }), end: it.end },
      modelText: modelOf(it)
    };
  }
  async function removeItem(id) {
    var arr = (await SF.st.get("visits", [])) || [];
    await SF.st.set("visits", arr.filter(function (x) { return x.id !== id; }));
    if (menuRender) menuRender();
  }

  // ---------- 日记 ----------
  function showDiary(it) {
    var D = SF.layer(SF.appRoot, it.title, { full: true, k: "VISITING", key: "visitDiary" });
    if (!D) return;
    var h = '<p class="tip">' + fmtDate(it.t) + "　" + SF.esc(it.cast.map(function (c) { return c.name; }).join("、")) + "　" + it.events.length + " 个事件</p>";
    [0, 1, 2].forEach(function (sg) {
      var es = it.events.filter(function (e) { return e.seg === sg; });
      if (!es.length) return;
      h += "<h4>" + SEGS[sg] + '</h4><div class="sf-card">' + es.map(function (ev) {
        return '<div class="sfvt-e"><div class="sfvt-h"><span>' + ev.e + "</span><b>" + SF.esc(ev.title) + "</b><small>" + SF.esc(ev.who.map(function (id) { return nameOf(it, id); }).join("、")) + "</small></div>" +
          ev.lines.map(function (l) { return "<p><i>" + SF.esc(nameOf(it, l.w)) + "</i>" + SF.esc(l.t) + "</p>"; }).join("") + "</div>";
      }).join("") + "</div>";
    });
    h += '<p class="sfvt-end">' + SF.esc(it.end) + '</p><button class="sfb block" style="margin-top:18px" data-a="send" type="button">发给聊天</button>' +
      '<div class="sfrow" style="justify-content:center;gap:22px;margin-top:10px"><span class="sf-lnk" data-a="replay">重播</span><span class="sf-lnk" data-a="del">删除</span></div>';
    D.body.innerHTML = h;
    D.body.onclick = async function (e) {
      var a = e.target.closest("[data-a]"); if (!a) return;
      var act = a.dataset.a;
      if (act === "send") SF.sendCard("日记会作为卡片发过去，角色能读到每个事件和台词。群聊也可以发。", function () { return cardOf(it); });
      else if (act === "replay") { SF.audio.unlock(); play(it, null); }
      else if (act === "del") {
        if (!(await SF.confirm("删除日记", "确定删除这篇日记吗？"))) return;
        await removeItem(it.id); D.close();
      }
    };
  }

  // ---------- 演出：头像 + 对话气泡 ----------
  async function play(it, onEnd) {
    if (!SF.appRoot || SF._visitP) return;
    var cs = []; try { cs = await SF.chars(); } catch (x) {}
    var av = {}; cs.forEach(function (c) { av[c.id] = c.avatar || ""; });
    if (!SF.appRoot || SF._visitP) return;
    var steps = [];
    it.events.forEach(function (ev, ei) { ev.lines.forEach(function (l) { steps.push({ k: "line", ei: ei, w: l.w, t: l.t }); }); });
    steps.push({ k: "end" });
    var V = SF.h("div", "sfvp " + SF.themeCls());
    V.style.zIndex = SF.zTop(); SF._visitP = V;
    V.innerHTML = '<div class="sfvp-top"><button class="sfvp-x" type="button">✕</button><span class="sfvp-seg"></span><span class="sfvp-pg"></span></div>' +
      '<div class="sfvp-ev"><em></em><b></b></div><div class="sfvp-stage"></div>' +
      '<div class="sfvp-bub"><small></small><p></p><i></i></div><div class="sfvp-ban"></div>';
    SF.appRoot.appendChild(V);
    function $(s) { return V.querySelector(s); }
    var si = -1, typeT = 0, typing = false, full = "", curEv = -1, curSeg = -1, closed = false;

    function avatarHtml(id, anim) {
      var nm = nameOf(it, id), im = av[id] ? '<img src="' + SF.esc(av[id]) + '" alt="" draggable="false">' : SF.esc(nm.slice(0, 1));
      return '<div class="sfvp-a' + (anim ? " in2" : "") + '" data-id="' + SF.esc(id) + '"><div class="im">' + im + "</div><small>" + SF.esc(nm) + "</small></div>";
    }
    function stage(ids) { $(".sfvp-stage").innerHTML = ids.map(function (id) { return avatarHtml(id, true); }).join(""); }
    function mark(speaker) {
      [].forEach.call(V.querySelectorAll(".sfvp-a"), function (d) {
        d.classList.toggle("on", !!speaker && d.dataset.id === speaker);
        d.classList.toggle("off", !!speaker && d.dataset.id !== speaker);
      });
    }
    function banner(txt) { var b = $(".sfvp-ban"); b.textContent = txt; b.classList.remove("on"); void b.offsetWidth; b.classList.add("on"); }
    function type(text, id) {
      clearTimeout(typeT); full = text;
      var p = $(".sfvp-bub p"), i = 0, base = 260 + hash(id) % 220;
      if (SF.reduce()) { p.textContent = text; typing = false; return; }
      p.textContent = ""; typing = true;
      (function tick() {
        i++; p.textContent = text.slice(0, i);
        var ch = text.charAt(i - 1);
        if (i % 2 === 0 && !STOP.test(ch) && SF.sfx && SF.sfx.blip) { try { SF.sfx.blip(base * POOL[(i * 7 + hash(id)) % POOL.length], 0.05); } catch (x) {} }
        if (i < text.length) typeT = setTimeout(tick, 40); else typing = false;
      })();
    }
    function go(n) {
      clearTimeout(typeT); si = n;
      var s = steps[si], ev;
      if (s.k === "end") {
        $(".sfvp-seg").textContent = "尾声"; $(".sfvp-pg").textContent = "";
        $(".sfvp-ev em").textContent = "🏮"; $(".sfvp-ev b").textContent = it.title;
        stage(it.cast.map(function (c) { return c.id; })); mark(null);
        $(".sfvp-bub small").textContent = "尾声"; $(".sfvp-bub i").textContent = "点一下结束";
        type(it.end, "host");
        return;
      }
      if (s.ei !== curEv) {
        curEv = s.ei; ev = it.events[curEv];
        if (ev.seg !== curSeg) { curSeg = ev.seg; $(".sfvp-seg").textContent = SEGS[curSeg]; banner(SEGS[curSeg]); }
        $(".sfvp-pg").textContent = (curEv + 1) + " / " + it.events.length;
        $(".sfvp-ev em").textContent = ev.e; $(".sfvp-ev b").textContent = ev.title;
        stage(ev.who);
      }
      mark(s.w);
      $(".sfvp-bub small").textContent = nameOf(it, s.w); $(".sfvp-bub i").textContent = "点一下继续";
      type(s.t, s.w);
    }
    function close(done) {
      if (closed) return; closed = true; clearTimeout(typeT);
      if (SF._visitP === V) SF._visitP = null;
      V.style.transition = "opacity .3s"; V.style.opacity = 0;
      setTimeout(function () { V.remove(); }, 320);
      if (done && onEnd) onEnd();
    }
    V.addEventListener("click", function (e) {
      if (e.target.closest(".sfvp-x")) { close(false); return; }
      SF.audio.unlock();
      if (typing) { clearTimeout(typeT); $(".sfvp-bub p").textContent = full; typing = false; }
      else if (si < steps.length - 1) go(si + 1);
      else close(true);
    });
    requestAnimationFrame(function () { requestAnimationFrame(function () { V.classList.add("in"); }); });
    go(0);
  }

  // ---------- 入口菜单 ----------
  async function open() {
    var L = SF.layer(SF.appRoot, "走亲戚", { full: true, k: "VISITING", key: "visit", onClose: function () { menuRender = null; } });
    if (!L) return L;
    var chars = await SF.chars(), items = (await SF.st.get("visits", [])) || [], cfg = (await SF.st.get("visit_cfg", null)) || {}, busy = false;
    var st = { sel: (cfg.sel || []).filter(function (id) { return chars.some(function (c) { return c.id === id; }); }), mode: cfg.mode === "ai" ? "ai" : "preset" };
    if (!st.sel.length) st.sel = chars.slice(0, 3).map(function (c) { return c.id; });

    function render() {
      if (!L.alive) return;
      var h = '<p class="tip">选几位角色，让他们在春节这一天互相串门，碰上各种小事，最后写成一篇群像日记。</p>' +
        "<h4>参加的角色（2 到 6 位）</h4>" + (chars.length ? SF.chipRow(chars.map(function (c) {
          return '<span class="sfchip' + (st.sel.indexOf(c.id) >= 0 ? " on" : "") + '" data-c="' + SF.esc(c.id) + '">' + SF.esc(SF.cname(c)) + "</span>";
        }).join("")) : '<p class="tip">没有读取到角色</p>') +
        '<h4>怎么写</h4><div class="sf-seg"><span data-m="preset" class="' + (st.mode === "preset" ? "on" : "") + '">预设（免费）</span><span data-m="ai" class="' + (st.mode === "ai" ? "on" : "") + '">AI 来写</span></div>' +
        '<p class="tip" style="margin-top:8px">' + (st.mode === "ai" ? "AI 一次写完整篇，开始前会确认，消耗 1 次 AI。" : "用现成的事件和台词，不调 AI。") + "</p>" +
        '<button class="sfb block" style="margin-top:12px" data-a="go" type="button">出发走亲戚</button>' +
        "<h4>我的日记 · " + items.length + "</h4>" +
        (items.length ? '<div class="sf-card">' + items.map(function (it, k) {
          return '<div class="sfvt-r"><div class="m"><strong>' + SF.esc(it.title) + "</strong><em>" + fmtDate(it.t) + " · " + SF.esc(it.cast.map(function (c) { return c.name; }).join("、")) + " · " + it.events.length + " 个事件 · " + (it.mode === "ai" ? "AI" : "预设") + '</em></div><div class="a"><span data-v="' + k + '">回看</span><span data-del="' + k + '">删除</span></div></div>';
        }).join("") + "</div>" : '<p class="tip">还没有日记。选好角色出发吧，写完会自动存在这里。</p>');
      L.body.innerHTML = h; SF.fadeRows(L.body);
    }
    menuRender = async function () { items = (await SF.st.get("visits", [])) || []; render(); };

    L.body.addEventListener("click", async function (e) {
      var a = e.target.closest("[data-c],[data-m],[data-a],[data-v],[data-del]"); if (!a) return;
      var d = a.dataset, k;
      if (d.c) { k = st.sel.indexOf(d.c); if (k >= 0) st.sel.splice(k, 1); else st.sel.push(d.c); render(); }
      else if (d.m) { st.mode = d.m; render(); }
      else if (d.v != null) { SF.audio.unlock(); showDiary(items[+d.v]); }
      else if (d.del != null) {
        if (!(await SF.confirm("删除日记", "确定删除这篇日记吗？"))) return;
        await removeItem(items[+d.del].id);
      }
      else if (d.a === "go") {
        if (busy) return;
        var picks = chars.filter(function (c) { return st.sel.indexOf(c.id) >= 0; });
        if (picks.length < 2) { SF.toast("至少选 2 位角色"); return; }
        if (picks.length > 6) { SF.toast("最多选 6 位角色"); return; }
        await SF.st.set("visit_cfg", { sel: st.sel, mode: st.mode });
        var cast = picks.map(function (c) { return { id: c.id, name: SF.cname(c) }; }), story;
        if (st.mode === "ai") {
          if (!(await SF.confirm("调用 AI", "让 AI 一次写完这一天的 6 到 8 个事件和台词，会消耗 1 次 AI。继续吗？"))) return;
          busy = true; a.disabled = true; a.textContent = "写日记中…";
          try { story = await aiStory(picks, cast); }
          catch (err) { SF.toast("失败：" + (err.message || err)); busy = false; render(); return; }
          busy = false;
        } else story = presetStory(cast);
        var item = { id: Date.now(), t: Date.now(), mode: st.mode, title: "春节群像日记", cast: cast, events: story.events, end: story.end };
        items.unshift(item); items = items.slice(0, 10);
        if (!(await SF.st.set("visits", items))) SF.toast("保存失败，存储空间可能不足");
        render(); SF.audio.unlock();
        play(item, function () { showDiary(item); });
      }
    });
    render();
    return L;
  }

  SF.visit = {
    open: open,
    mountCard: function (c, m, r) {
      SF.setRoche(r);
      var cd = m.cardData || {}, ts = Array.isArray(cd.titles) ? cd.titles.slice(0, 4).join(" · ") : "";
      c.replaceChildren(SF.h("div", "sfc-vd", "<small>走亲戚 · " + SF.esc(cd.date || "") + "</small><strong>" + SF.esc(cd.title || "春节群像日记") + "</strong><em>" + SF.esc((cd.cast || []).join("、")) + (ts ? "<br>" + SF.esc(ts) : "") + "</em>" + (cd.end ? "<p>" + SF.esc(cd.end) + "</p>" : "")));
    }
  };

  SF.cssApp.push(`
.sfvt-r{display:flex;align-items:flex-start;gap:12px;padding:12px 2px;border-bottom:1px solid var(--hair)}
.sf-card .sfvt-r:first-child{padding-top:2px}.sf-card .sfvt-r:last-child{border-bottom:0;padding-bottom:2px}
.sfvt-r .m{flex:1;min-width:0}.sfvt-r strong{display:block;font-size:15px;font-weight:600;color:var(--tx)}
.sfvt-r em{display:block;margin-top:3px;font-style:normal;font-size:11.5px;line-height:1.6;color:var(--k)}
.sfvt-r .a{display:flex;flex-direction:column;gap:6px}
.sfvt-r .a span{padding:3px 9px;text-align:center;border-radius:8px;border:1px solid var(--cbd);font-size:12px;color:var(--ctx);white-space:nowrap}
.sfvt-e{padding:12px 2px;border-bottom:1px solid var(--hair)}
.sf-card .sfvt-e:first-child{padding-top:2px}.sf-card .sfvt-e:last-child{border-bottom:0;padding-bottom:2px}
.sfvt-h{display:flex;align-items:baseline;gap:8px;margin-bottom:6px}
.sfvt-h b{font-size:15px;font-weight:600;color:var(--tx)}.sfvt-h small{margin-left:auto;font-size:11px;color:var(--k)}
.sfvt-e p{margin:4px 0 0;font-size:13.5px;line-height:1.7;color:var(--tx)}
.sfvt-e p i{font-style:normal;margin-right:8px;font-size:12.5px;color:var(--ctx)}
.sfvt-end{margin:18px 4px 0;text-align:center;font-size:13.5px;line-height:1.8;color:var(--ctx)}
.sfvp{position:absolute;inset:0;display:flex;flex-direction:column;padding-top:env(safe-area-inset-top);background:var(--panel);color:var(--tx);font-family:-apple-system,"PingFang SC","Noto Sans SC",sans-serif;opacity:0;transition:opacity .35s;-webkit-user-select:none;user-select:none;touch-action:manipulation}
.sfvp.in{opacity:1}.sfvp *{box-sizing:border-box}
.sfvp-top{display:flex;align-items:center;gap:12px;padding:10px 16px 0}
.sfvp-x{flex:0 0 36px;height:36px;padding:0;border-radius:50%;border:1px solid var(--cbd);background:var(--cbg);color:var(--ctx);font-size:14px}
.sfvp-seg{flex:1;font-size:11px;letter-spacing:.4em;color:var(--k)}
.sfvp-pg{font-size:12px;letter-spacing:.15em;color:var(--k);font-variant-numeric:tabular-nums}
.sfvp-ev{margin-top:6vh;text-align:center}
.sfvp-ev em{display:block;min-height:40px;font-style:normal;font-size:34px;line-height:40px}
.sfvp-ev b{display:block;margin-top:8px;font:300 24px/1.3 "PingFang SC",sans-serif;letter-spacing:.2em;color:var(--big)}
.sfvp-stage{flex:1;display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:18px;padding:0 16px}
.sfvp-a{display:flex;flex-direction:column;align-items:center;gap:8px;transition:opacity .3s,transform .3s}
.sfvp-a.in2{animation:sfvpUp .45s cubic-bezier(.22,1,.36,1) both}
.sfvp-a .im{width:76px;height:76px;border-radius:50%;overflow:hidden;border:1.5px solid var(--cbd);background:var(--cbg);color:var(--ctx);font-size:30px;line-height:73px;text-align:center;transition:box-shadow .3s}
.sfvp-a .im img{width:100%;height:100%;object-fit:cover;display:block}
.sfvp-a small{font-size:12px;color:var(--ctx)}
.sfvp-a.off{opacity:.45}
.sfvp-a.on{transform:translateY(-6px) scale(1.06)}
.sfvp-a.on .im{box-shadow:0 0 16px var(--glow)}
.sfvp-bub{position:relative;min-height:112px;margin:0 18px calc(24px + env(safe-area-inset-bottom));padding:14px 18px 24px;border-radius:16px;background:var(--card);border:1px solid var(--hair)}
.sfvp-bub small{display:block;font-size:12px;letter-spacing:.2em;color:var(--k)}
.sfvp-bub p{margin:6px 0 0;font-size:16px;line-height:1.7;color:var(--tx)}
.sfvp-bub i{position:absolute;right:16px;bottom:8px;font-style:normal;font-size:11px;color:var(--k)}
.sfvp-ban{position:absolute;left:0;right:0;top:32%;padding-left:.5em;text-align:center;font:600 30px/1.2 "Songti SC","STSong",serif;letter-spacing:.5em;color:var(--big);opacity:0;pointer-events:none}
.sfvp-ban.on{animation:sfvpBan 1.8s ease-out}
@keyframes sfvpBan{0%{opacity:0;transform:scale(.8)}18%{opacity:1;transform:scale(1.02)}70%{opacity:1}100%{opacity:0;transform:scale(1)}}
@keyframes sfvpUp{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.sfvp-a.in2,.sfvp-ban.on{animation:none}}
`);
  SF.cssChat.push([
    ".sfc-vd{width:236px;max-width:100%;padding:12px 14px;border-radius:14px;background:linear-gradient(135deg,#f08a6e,#e25a44);color:#fff;box-shadow:0 6px 18px rgba(214,80,60,.28);font-family:-apple-system,'PingFang SC',sans-serif}",
    ".sfc-vd small{display:block;font-size:10.5px;letter-spacing:.3em;opacity:.85}",
    ".sfc-vd strong{display:block;margin-top:4px;font:600 15px/1.4 serif}",
    ".sfc-vd em{display:block;margin-top:4px;font-style:normal;font-size:11.5px;line-height:1.6;opacity:.92}",
    ".sfc-vd p{margin:8px 0 0;padding-top:8px;border-top:1px solid rgba(255,255,255,.28);font-size:12px;line-height:1.6}"
  ].join("\n"));
})(window.__SF);
