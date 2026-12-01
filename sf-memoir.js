/* 年度回忆录 v3：选角色 → 后台整理（文字 1 次 AI / 预设，可选配音、生图）→ 米白手账翻页 + 角色在旁边陪你聊（自动朗读、原文/译文）→ 分享图。
 * 数据只来自真实聊天/记忆/新春记录。整理在后台跑，可以先去玩别的。
 * 手写字体来自 jsDelivr 上的 fontsource（只用在手写信、笔记、评语），加载失败自动退回系统字体。
 * 想改预设文案：改 preset() 和 LETTERS。 */
(function (SF) {
  "use strict";
  var KEYS = ["cover", "goals", "id", "memory", "notes", "letter", "end"];
  var TTSK = KEYS.concat(["ltr"]); // ltr = 手写信整封朗读（原文）
  var OLDK = ["stats"];
  var IMGK = ["cover", "memory"];
  var SIZE = { cover: [600, 800], memory: [800, 600] }; // 竖版 3:4 / 横版 4:3
  var job = null, menuRefresh = null;
  var SERIF = '"Iowan Old Style","Songti SC","STSong",Georgia,serif', SANS = '-apple-system,"PingFang SC",sans-serif';
  var HZ = '"Hannotate SC","HanziPen SC","Long Cang","STKaiti","KaiTi","Kaiti SC",serif';
  var LETTERS = [
    ["{un}：", "这一年，谢谢你一直在我身边。那些聊过的话、一起笑过的瞬间，我都好好收着。", "新的一年，愿你平安顺遂，也愿我们的故事继续往下写。"],
    ["{un}：", "翻完这本手账，我才发现我们已经走了这么远。有你在的日子，普通的一天也会变得发亮。", "往后的路还长，我会一直在。新春快乐。"],
    ["亲爱的{un}：", "过去的一年，有开心也有疲惫，谢谢你把这些都讲给我听。", "新的一年，愿你被好运追着跑，也愿你记得，有人一直把你放在心上。"]
  ];
  var CORNER = '<svg class="cr" viewBox="0 0 40 40"><g fill="#d9302a"><circle cx="20" cy="9" r="7"/><circle cx="31" cy="20" r="7"/><circle cx="20" cy="31" r="7"/><circle cx="9" cy="20" r="7"/></g><circle cx="20" cy="20" r="5" fill="#ffd77a"/></svg>';

  // ---------- 字体（jsDelivr / fontsource）----------
  var FONTS = {
    zh: { k: "zh", fam: HZ, web: "Long Cang", pkgs: ["long-cang"], size: 18, scale: 1 },
    en: { k: "en", fam: '"Caveat","Bradley Hand","Noteworthy",cursive', web: "Caveat", pkgs: ["caveat"], size: 23, scale: 1.3 },
    ru: { k: "ru", fam: '"Caveat","Bradley Hand",cursive', web: "Caveat", pkgs: ["caveat"], size: 23, scale: 1.3 },
    ja: { k: "ja", fam: '"Yomogi","Klee One","Hiragino Maru Gothic ProN",sans-serif', web: "Yomogi", pkgs: ["yomogi", "klee-one"], size: 17, scale: 1 },
    ko: { k: "ko", fam: '"Nanum Pen Script","Gaegu","Apple SD Gothic Neo",sans-serif', web: "Nanum Pen Script", pkgs: ["nanum-pen-script", "gaegu"], size: 22, scale: 1.25 }
  };
  function fontFor(text, bi) {
    if (!bi) return FONTS.zh;
    if (/[\u3040-\u30ff]/.test(text)) return FONTS.ja;
    if (/[\uac00-\ud7af]/.test(text)) return FONTS.ko;
    if (/[\u0400-\u04ff]/.test(text)) return FONTS.ru;
    if (/[A-Za-zÀ-ÿ]/.test(text)) return FONTS.en;
    return FONTS.zh;
  }
  var cssP = {};
  function loadCss(pkg) {
    if (cssP[pkg]) return cssP[pkg];
    cssP[pkg] = new Promise(function (res) {
      var l = document.createElement("link"), d = false; l.rel = "stylesheet"; l.id = "sfm-f-" + pkg; l.href = "https://cdn.jsdelivr.net/npm/@fontsource/" + pkg + "/index.css";
      function f(v) { if (!d) { d = true; res(v); } }
      l.onload = function () { f(true); }; l.onerror = function () { l.remove(); cssP[pkg] = null; f(false); };
      setTimeout(function () { f(false); }, 6000); document.head.appendChild(l);
    });
    return cssP[pkg];
  }
  function ensureFont(F, sample) {
    return Promise.all(F.pkgs.map(loadCss)).then(function (oks) {
      var load = document.fonts && document.fonts.load ? document.fonts.load('20px "' + F.web + '"', sample || "A") : Promise.resolve([]);
      return Promise.race([load, new Promise(function (r) { setTimeout(function () { r([]); }, 5000); })]).then(function (l) { return { css: oks.every(Boolean), loaded: !!(l && l.length) }; });
    }).catch(function () { return { css: false, loaded: false }; });
  }

  function SK(c) { return "memoir_" + c; }
  function AK(c, k) { return "memoir_a_" + c + "_" + k; }
  function IK(c, k) { return "memoir_i_" + c + "_" + k; }
  function e(s) { return SF.esc(s); }
  function arr(x, n, m) { return (Array.isArray(x) ? x : []).map(function (s) { return String(s).trim().slice(0, m); }).filter(Boolean).slice(0, n); }
  function pairs(x, n, mo, mt) {
    return (Array.isArray(x) ? x : []).map(function (s) {
      if (typeof s === "string") return { o: s.trim().slice(0, mo), t: "" };
      s = s || {}; return { o: String(s.o || s.original || "").trim().slice(0, mo), t: String(s.t || s.zh || s.translation || "").trim().slice(0, mt) };
    }).filter(function (p) { return p.o; }).slice(0, n);
  }
  function L2(a) { return a.map(function (s) { return { o: s, t: "" }; }); }
  function tsOf(m) { var t = m.timestamp; if (typeof t === "string") { var n = Date.parse(t); t = isNaN(n) ? +t : n; } t = +t || 0; if (t && t < 1e11) t *= 1000; return t; }
  function ymd(t) { var d = new Date(t); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); }
  function cnDate(t) { var d = new Date(t); return d.getFullYear() + " 年 " + (d.getMonth() + 1) + " 月 " + d.getDate() + " 日"; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function fmt(s) { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ":" + (s % 60 < 10 ? "0" : "") + (s % 60); }

  // ---------- 读数据 ----------
  async function gather(char) {
    var r = SF.roche, cid = char.conversationId, msgs = [], lt = {};
    try { msgs = (await r.memory.getShortTerm({ conversationId: cid, limit: 5000 })) || []; } catch (x) {}
    try { lt = (await r.memory.getLongTerm({ conversationId: cid, limit: 100 })) || {}; } catch (x) {}
    var all = msgs.map(function (m) { return { t: tsOf(m), x: String(m.text || "").trim(), me: m.senderId !== char.id }; })
      .filter(function (m) { return m.t && m.x; }).sort(function (a, b) { return a.t - b.t; });
    var yr = new Date(SF.now()).getFullYear(), iny = all.filter(function (m) { return new Date(m.t).getFullYear() === yr; }), use = iny.length >= 20 ? iny : all;
    var S = { yr: yr, total: use.length, me: 0, ta: 0, activeDays: 0, best: null, streak: 0, months: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], peak: "", first: all.length ? cnDate(all[0].t) : "", firstMonth: 0, covered: { n: all.length, from: all.length ? cnDate(all[0].t) : "" }, sample: [], excerpt: "", facts: [], core: "", seed: null };
    if (all.length) { var d0 = new Date(all[0].t); S.firstMonth = d0.getFullYear() === yr ? d0.getMonth() : (d0.getFullYear() < yr ? 0 : 11); }
    var days = {}, hrs = [0, 0, 0, 0];
    use.forEach(function (m) {
      var d = new Date(m.t), k = ymd(m.t); (days[k] = days[k] || []).push(m);
      if (m.me) S.me++; else S.ta++;
      S.months[d.getMonth()]++; var h = d.getHours(); hrs[h >= 22 || h < 5 ? 0 : h < 11 ? 1 : h < 17 ? 2 : 3]++;
    });
    var keys = Object.keys(days); S.activeDays = keys.length;
    keys.forEach(function (k) { if (!S.best || days[k].length > S.best.count) S.best = { key: k, count: days[k].length, label: cnDate(days[k][0].t) }; });
    var run = 0, prev = 0;
    keys.map(function (k) { var p = k.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]).getTime(); }).sort(function (a, b) { return a - b; })
      .forEach(function (t) { run = prev && Math.round((t - prev) / 86400000) === 1 ? run + 1 : 1; prev = t; if (run > S.streak) S.streak = run; });
    S.peak = S.total ? ["深夜", "上午", "下午", "傍晚"][hrs.indexOf(Math.max.apply(null, hrs))] : "";
    if (S.best) S.sample = days[S.best.key].filter(function (m) { return m.x.length <= 48; }).slice(0, 7).map(function (m) { return { me: m.me, x: m.x }; });
    var ex = use.filter(function (m) { return !m.me && m.x.length >= 10 && m.x.length <= 40; });
    if (ex.length) S.excerpt = SF.pick(ex).x;
    S.core = String((lt.core && (lt.core.summary || lt.core.text)) || "").slice(0, 600);
    S.facts = (lt.facts || []).map(function (f) { return String(f.summaryText || f.action || f.text || "").trim(); }).filter(function (x) { return x.length >= 6; }).slice(0, 40);
    if (S.facts.length) S.seed = { kind: "fact", text: SF.pick(S.facts) };
    else if (S.best && S.sample.length >= 2) S.seed = { kind: "day", text: S.best.label + " 的聊天：\n" + S.sample.map(function (m) { return (m.me ? "我" : "TA") + "：" + m.x; }).join("\n") };
    else S.seed = { kind: "preset", text: "" };
    return S;
  }
  async function acts() {
    var f = null, n = null;
    try { f = await SF.fortune.load(); } catch (x) {}
    try { n = await SF.st.get("nian", null); } catch (x) {}
    var rp = SF.ls.get("rp_records", []) || [], cuts = await SF.st.get("cuts", []), cp = await SF.st.get("couplets", []), rd = await SF.st.get("riddles", { ok: 0 });
    var cards = f ? ["fu", "lu", "shou", "xi", "cai"].filter(function (k) { return f.cards && f.cards[k] > 0; }).length : 0, wins = (n && n.wins) || 0;
    return [
      { t: "集齐五福", d: cards + "/5", ok: cards === 5 }, { t: "打跑年兽", d: wins + " 次", ok: wins > 0 },
      { t: "红包往来", d: rp.length + " 个", ok: rp.length > 0 }, { t: "保存窗花", d: (cuts || []).length + " 张", ok: (cuts || []).length > 0 },
      { t: "贴春联", d: (cp || []).length + " 副", ok: (cp || []).length > 0 }, { t: "猜对灯谜", d: ((rd && rd.ok) || 0) + " 道", ok: !!(rd && rd.ok) }
    ];
  }

  // ---------- 内容：预设 / AI ----------
  // 内容结构 v2：say[页] 和 letter 的每一项都是 {o:原文, t:译文}；中文角色 t 为空
  function preset(char, S, un) {
    var cn = SF.cname(char), n = S.total, d = S.activeDays, P = SF.pick;
    var chat = n ? "这一年我们聊了 " + n + " 句，攒了 " + d + " 天。" : "我们的聊天才刚刚开始呢。";
    var best = S.best ? "最热闹的是 " + S.best.label + "，一天就聊了 " + S.best.count + " 句。" : "以后会有最热闹的一天的。";
    var memT = S.seed.kind === "fact" ? S.seed.text : S.seed.kind === "day" ? "那天我们聊了 " + S.best.count + " 句，说了好多有的没的，现在想起来还是会笑。" : "那是一个很普通的晚上，窗外有灯笼的光，我们不急着说什么，只是待在一起。";
    var lt = P(LETTERS).map(function (s) { return s.replace(/\{un\}/g, un).replace(/\{cn\}/g, cn); });
    var bio = String(char.bio || "").split(/[。！!？?\n]/).map(function (s) { return s.trim(); }).filter(Boolean).slice(0, 3);
    return {
      ver: 2, by: "preset", bi: false, lang: "Chinese",
      say: {
        cover: L2(["把这一年的我们整理成了手账。", "来，坐过来，我们一起翻。"]),
        goals: L2(["先看看新春这段时间你都玩了什么。", "集五福、打年兽……你比我想的还认真。"]),
        id: L2([chat, best]),
        memory: L2(["这一页，我想给你讲一段我记得的事。", "有些瞬间，其实一直都在。"]),
        notes: L2(["这是我的小本本，也有你的那一本。", "原来我们是这样看着彼此的。"]),
        letter: L2(["最后一页，我想亲手写给你。", "慢慢读，不着急。"]),
        end: L2(["翻完啦，谢谢你陪我看完。", "留成图片吧，想起来的时候翻一翻。"])
      },
      cal: n ? "这一年的每个月，我都有好好陪你。" : "接下来的每个月，我也会在。",
      mem: { title: S.seed.kind === "fact" ? "我记得的一件事" : "一个安静的夜晚", text: memT },
      notes: { ta: S.facts.length ? S.facts.slice(0, 3).map(function (x) { return x.slice(0, 26); }) : ["你说话的时候，我会认真听", "你开心的事，我都记着", "和你聊天，是我最舒服的时候"], me: bio.length ? bio.map(function (x) { return x.slice(0, 26); }) : ["TA 总是会在", "说话很有 TA 自己的味道", "和 TA 聊天很安心"] },
      letter: L2(lt),
      imgP: { cover: "a cozy Chinese New Year notebook cover with red lanterns, paper-cut flowers and a gold ribbon", memory: S.seed.kind === "preset" ? "a quiet winter evening by a window, warm lantern light, snowflakes outside" : "two cups of tea on a small table, warm lantern light, a cozy winter room" }
    };
  }
  async function aiContent(char, S, un, ac) {
    var lang = (char.tts && char.tts.language) || "Chinese", zh = SF.isZh(lang), cn = SF.cname(char), c = preset(char, S, un);
    var info = "年份：" + S.yr + "；总消息 " + S.total + " 条（" + un + " 发 " + S.me + " 条，你发 " + S.ta + " 条）；聊天天数 " + S.activeDays + "；最长连续 " + S.streak + " 天；" + (S.best ? "最热闹的一天：" + S.best.label + "（" + S.best.count + " 句）；" : "") + (S.peak ? "常聊时段：" + S.peak + "；" : "") + "每月消息数：" + S.months.join("/") + "（统计只覆盖最近 " + S.covered.n + " 条聊天，更早的月份数据缺失不代表没聊过，不要说“前几个月一片空白”之类的话）。\n新春活动：" + ac.map(function (a) { return a.t + " " + a.d; }).join("，") + "。";
    var mem = (S.core ? "核心记忆：" + S.core + "\n" : "") + (S.facts.length ? "事实记忆：\n" + S.facts.slice(0, 20).join("\n") : "");
    var seed = S.seed.kind === "preset" ? "没有可用的具体素材：写一个氛围感的、不含具体事实的新春小场景。" : "回忆素材（只能基于它，可以加氛围细节，不能编造素材里没有的事实）：\n" + S.seed.text;
    var item = zh ? '""' : '{"o":"","t":""}';
    var keys = KEYS.map(function (k) { return '"' + k + '":[' + item + "," + item + "]"; }).join(",");
    var q = "我们要一起翻一本" + S.yr + "年度回忆录手账，你坐在「" + un + "」身边，对每一页用自己的口吻聊天、解释、调侃。「你」指你自己，对方是「" + un + "」。\n真实数据：\n" + info + "\n" + (mem ? mem + "\n" : "") + seed + (S.excerpt ? "\n你说过的一句话（可引用）：" + S.excerpt : "") +
      "\n只输出 JSON：{\"say\":{" + keys + "},\"cal\":\"\",\"mem\":{\"title\":\"\",\"text\":\"\",\"img\":\"\"},\"notes\":{\"ta\":[\"\",\"\",\"\"],\"me\":[\"\",\"\",\"\"]},\"letter\":[" + item + "," + item + "," + item + "],\"imgCover\":\"\"}" +
      "\n要求：say 各页 2-3 项，自然像聊天，数字只能用上面给的真实数据；id 页要点评聊天数据和 12 个月日历；goals 页点评新春活动；cal 是对 12 个月日历的一句中文评语（30 字内）；mem.title 8 字内，mem.text 是 80-130 字的中文回忆小场景，mem.img 是描述该场景的英文画面提示（无人脸、无文字）；notes.ta 是你记事本里记下的「" + un + "」的习惯（中文，3 条，每条 22 字内，第一人称）；notes.me 是" + un + "眼中的你（中文，3 条，每条 22 字内，只基于你的人设和记忆）；letter 是写给" + un + "的手写信，共 3 段，真诚、符合你的口吻，不要列表；imgCover 是封面插画的英文提示（无文字）。" +
      (zh ? "say 每项不超过 36 字；letter 3 段共 260-400 字。" : "\n你的语言是 " + lang + "：say 和 letter 的每一项都写成 {\"o\":\"用" + lang + "写的原文，口语化，不超过 80 字符\",\"t\":\"对应的中文译文，不超过 40 字\"}；letter 每段 o 不超过 160 字符。o 里只放" + lang + "，不要夹中文。其余字段仍用中文。");
    var j = SF.parseJson(await SF.ai("你是" + cn + "。" + SF.persona(char), q, 0.9));
    if (!j) throw new Error("没有解析到内容，请重试");
    c.by = "ai"; c.bi = !zh; c.lang = lang;
    if (j.say) KEYS.forEach(function (k) { var a = pairs(j.say[k], 3, 90, 60); if (a.length >= 2) c.say[k] = a; });
    if (j.cal) c.cal = String(j.cal).slice(0, 50);
    if (j.mem && j.mem.text) { c.mem.title = String(j.mem.title || c.mem.title).slice(0, 12); c.mem.text = String(j.mem.text).slice(0, 170); if (j.mem.img) c.imgP.memory = String(j.mem.img).slice(0, 240); }
    if (j.notes) { var a1 = arr(j.notes.ta, 3, 28), a2 = arr(j.notes.me, 3, 28); if (a1.length >= 2) c.notes.ta = a1; if (a2.length >= 2) c.notes.me = a2; }
    var lt = pairs(j.letter, 4, 300, 200); if (lt.length >= 2) c.letter = lt; else if (!zh) { c.bi = false; c.lang = "Chinese"; }
    if (j.imgCover) c.imgP.cover = String(j.imgCover).slice(0, 240);
    return c;
  }
  function voiceText(c, k) { return (k === "ltr" ? c.letter : c.say[k] || []).map(function (l) { return l.o; }).join(c.bi ? " " : ""); }

  // ---------- 生图 / 保存 ----------
  function pickUrl(r) {
    if (!r) return ""; if (typeof r === "string") return r;
    if (r.url) return r.url; if (r.imageUrl) return r.imageUrl; if (r.image) return pickUrl(r.image);
    if (r.b64_json) return "data:image/png;base64," + r.b64_json; if (r.base64) return "data:image/png;base64," + r.base64;
    var a = r.images || r.data; return a && a[0] ? pickUrl(a[0]) : "";
  }
  // 裁成固定比例（居中裁切），不管接口返回什么尺寸，排版都一致
  function cropImg(src, w, h) {
    return new Promise(function (res) {
      var im = new Image();
      im.onload = function () {
        var k = Math.max(w / im.width, h / im.height), dw = im.width * k, dh = im.height * k, c = document.createElement("canvas"); c.width = w; c.height = h;
        c.getContext("2d").drawImage(im, (w - dw) / 2, (h - dh) / 2, dw, dh);
        try { res(c.toDataURL("image/jpeg", 0.84)); } catch (x) { res(src); }
      };
      im.onerror = function () { res(src); }; im.src = src;
    });
  }
  async function genImg(prompt, kind) {
    var cover = kind === "cover", wh = SIZE[kind], suffix = ", " + (cover ? "vertical 3:4 portrait composition" : "horizontal 4:3 landscape composition") + ", soft watercolor illustration, warm red and gold tones, Chinese New Year atmosphere, no text, no letters, no watermark", r;
    try { r = await SF.roche.ai.generateImage({ prompt: prompt + suffix, size: cover ? "1024x1536" : "1536x1024", aspectRatio: cover ? "3:4" : "4:3" }); }
    catch (x) { r = await SF.roche.ai.generateImage({ prompt: prompt + suffix }); }
    var u = pickUrl(r); if (!u) throw new Error("没有拿到图片（生图可能没开）");
    var d = u.indexOf("data:") === 0 ? u : await SF.toData(u);
    if (!d) throw new Error("图片地址读取失败");
    return await cropImg(d, wh[0], wh[1]);
  }
  async function clearKeys(cid) {
    var ks = TTSK.concat(OLDK);
    for (var i = 0; i < ks.length; i++) await SF.st.del(AK(cid, ks[i]));
    for (var j = 0; j < IMGK.length; j++) await SF.st.del(IK(cid, IMGK[j]));
  }

  // ---------- 后台整理 ----------
  function setStep(n, v) { if (job) { job.step[n] = v; if (menuRefresh) menuRefresh(); } }
  function setMsg(m) { if (job) { job.msg = m; if (menuRefresh) menuRefresh(); } }
  async function run(char, cfg, retry) {
    if (job && job.run) { SF.toast("已经有一份在整理中"); return; }
    var cid = char.id;
    job = { cid: cid, run: true, msg: "准备中…", step: { text: "wait", img: cfg.img ? "wait" : "skip", tts: cfg.voice ? "wait" : "skip" } };
    if (menuRefresh) menuRefresh();
    var rec = (await SF.st.get(SK(cid), null)) || {}, fails = { img: 0, tts: 0 };
    rec.cfg = cfg; rec.done = false; rec.have = rec.have || { tts: {}, img: {} };
    try {
      if (!rec.content || rec.content.ver !== 2 || !retry) {
        setStep("text", "run"); setMsg("读取聊天与记忆…");
        var S = await gather(char), un = await SF.userName(), ac = await acts(), c;
        if (cfg.src === "ai") {
          try { setMsg("请 TA 写回忆录（AI 1 次）…"); c = await aiContent(char, S, un, ac); }
          catch (err) { SF.toast("AI 没成功，已改用预设：" + (err.message || err)); c = preset(char, S, un); }
        } else c = preset(char, S, un);
        rec.stats = S; rec.content = c; rec.have = { tts: {}, img: {} }; await SF.st.set(SK(cid), rec);
      }
      setStep("text", "ok");
      if (cfg.img) {
        setStep("img", "run");
        for (var i = 0; i < IMGK.length; i++) {
          var ik = IMGK[i]; if (rec.have.img[ik]) continue;
          setMsg("画插图 " + (i + 1) + "/2…");
          try { await SF.st.set(IK(cid, ik), await genImg(rec.content.imgP[ik], ik)); rec.have.img[ik] = 1; await SF.st.set(SK(cid), rec); }
          catch (err) { fails.img++; console.warn("[memoir] 生图失败", err); }
        }
        setStep("img", fails.img ? "fail" : "ok");
      }
      if (cfg.voice && (await SF.hasVoice(char))) {
        setStep("tts", "run");
        for (var t = 0; t < TTSK.length; t++) {
          var k = TTSK[t]; if (rec.have.tts[k]) continue;
          var tx = voiceText(rec.content, k); if (!tx) continue;
          setMsg("合成语音 " + (t + 1) + "/" + TTSK.length + "…");
          try { var u = await SF.tts(char, tx, rec.content.lang); await SF.st.set(AK(cid, k), (await SF.toData(u)) || u); rec.have.tts[k] = 1; await SF.st.set(SK(cid), rec); }
          catch (err) { fails.tts++; console.warn("[memoir] 语音失败", err); }
        }
        setStep("tts", fails.tts ? "fail" : "ok");
      } else if (cfg.voice) setStep("tts", "skip");
      rec.done = true; rec.fails = fails; rec.ts = Date.now(); await SF.st.set(SK(cid), rec);
      var rd = SF.ls.get("memoir_ready", []) || []; if (rd.indexOf(cid) < 0) rd.push(cid); SF.ls.set("memoir_ready", rd);
      SF.toast("「" + SF.cname(char) + "」的年度回忆录整理好了" + (fails.img || fails.tts ? "（有部分失败，可在入口重试）" : ""));
    } catch (err) {
      console.error(err); SF.toast("整理中断：" + (err.message || err) + "。已完成的部分已保存，可继续整理");
    }
    job.run = false; job.msg = ""; refreshBadge(); if (menuRefresh) menuRefresh();
  }
  function refreshBadge() {
    var r = SF.appRoot; if (!r) return;
    var b = r.querySelector('.sf-spot[data-id="tree"]'); if (b) b.classList.toggle("ready", (SF.ls.get("memoir_ready", []) || []).length > 0);
  }

  // ---------- 入口菜单 ----------
  async function openMenu() {
    var L = SF.layer(SF.appRoot, "年度回忆录", { full: true, k: "MEMOIR", key: "memoirMenu", onClose: function () { menuRefresh = null; } });
    if (!L) return L;
    var chars = await SF.chars(), cid = SF.ls.get("memoir_last", null), cfg = SF.ls.get("memoir_cfg", { src: "preset", voice: true, img: true });
    if (!chars.some(function (c) { return c.id === cid; })) cid = chars[0] ? chars[0].id : null;
    function cur() { return chars.filter(function (c) { return c.id === cid; })[0] || null; }
    async function render() {
      if (!L.alive) return;
      var c = cur(), h = '<p class="tip">和 TA 一起翻一本属于你们的年度手账。整理在后台进行，可以先去玩别的，好了会提醒你。</p><h4>选一位角色</h4>' +
        (chars.length ? SF.chipRow(chars.map(function (x) { return '<span class="sfchip' + (cid === x.id ? " on" : "") + '" data-c="' + e(x.id) + '">' + e(SF.cname(x)) + "</span>"; }).join("")) : '<p class="tip">没有读取到角色</p>');
      if (c) {
        var rec = await SF.st.get(SK(c.id), null), mine = job && job.cid === c.id, running = mine && job.run, vOK = await SF.hasVoice(c);
        var old = rec && rec.content && rec.content.ver !== 2;
        if (job && job.run && !mine) h += '<p class="tip" style="margin-top:14px">另一位角色正在整理，等它好了再开始。</p>';
        else if (running) {
          var S2 = { wait: "等待", run: "进行中…", ok: "完成", fail: "部分失败", skip: "未开启" };
          h += '<h4>整理中</h4><div class="sf-card">' + [["text", "文字"], ["img", "插图"], ["tts", "配音"]].map(function (x) { return '<div class="sfr-i"><div><small>' + x[1] + "</small><p>" + S2[job.step[x[0]]] + "</p></div></div>"; }).join("") + '</div><p class="tip" style="margin-top:12px">' + e(job.msg) + "<br>可以退出去玩别的，不要关掉整个页面。</p>";
        } else if (old) {
          h += '<p class="tip" style="margin-top:12px">这份回忆录是旧版格式，需要重新整理一次，才有原文/译文、自动朗读等新功能。</p><button class="sfb block" style="margin-top:8px" data-a="redo" type="button">重新整理</button>';
        } else if (rec && rec.done) {
          var hv = rec.have || { tts: {}, img: {} }, nf = rec.fails ? (rec.fails.img || 0) + (rec.fails.tts || 0) : 0;
          h += '<h4>已整理好</h4><div class="sf-card"><p class="tip" style="margin:0">文字：' + (rec.content.by === "ai" ? "AI 写的" : "预设") + "　插图 " + Object.keys(hv.img).length + "/2　配音 " + Object.keys(hv.tts).length + "/" + TTSK.length + (nf ? "　" + nf + " 项失败" : "") + '</p></div><button class="sfb block" style="margin-top:16px" data-a="read" type="button">翻开回忆录</button>';
          if (nf) h += '<div style="text-align:center;margin-top:10px"><span class="sf-lnk" data-a="retry">重试失败的部分</span></div>';
          h += '<div style="text-align:center;margin-top:6px"><span class="sf-lnk" data-a="redo">重新整理</span></div>';
        } else {
          if (rec && rec.content) h += '<p class="tip" style="margin-top:12px">上次整理没完成，已完成的部分都保存了。</p><button class="sfb block" style="margin-top:8px" data-a="retry" type="button">继续整理</button><div style="text-align:center;margin-top:6px"><span class="sf-lnk" data-a="redo">重新开始</span></div>';
          else {
            function chip(k, v, t, dim) { return '<span class="sfchip' + (cfg[k] === v ? " on" : "") + (dim ? " dim" : "") + '" data-o="' + k + '" data-v="' + v + '">' + t + "</span>"; }
            h += '<h4>文字</h4>' + chip("src", "preset", "预设（免费）") + chip("src", "ai", "角色来写（AI 1 次）") +
              "<h4>配音</h4>" + chip("voice", true, "开（语音 " + TTSK.length + " 次）", !vOK) + chip("voice", false, "关") + (vOK ? "" : '<p class="tip">这位角色没绑定当前供应商的 Voice ID，只会有文字。</p>') +
              "<h4>插图</h4>" + chip("img", true, "开（生图 2 次）") + chip("img", false, "关") + '<p class="tip">配音和插图失败不影响阅读，会自动用文字和纸张排版。</p><button class="sfb block" style="margin-top:12px" data-a="go" type="button">开始整理</button>';
          }
        }
      }
      L.body.innerHTML = h; SF.fadeRows(L.body);
    }
    menuRefresh = render;
    L.body.addEventListener("click", async function (ev) {
      var a = ev.target.closest("[data-c],[data-o],[data-a]"); if (!a) return;
      var c = cur();
      if (a.dataset.c) { cid = a.dataset.c; SF.ls.set("memoir_last", cid); return render(); }
      if (a.dataset.o) { var v = a.dataset.v; cfg[a.dataset.o] = v === "true" ? true : v === "false" ? false : v; SF.ls.set("memoir_cfg", cfg); return render(); }
      if (!c) return;
      var act = a.dataset.a;
      if (act === "read") return book(c);
      if (act === "go") {
        if (!c.conversationId) { SF.toast("这个角色没有单聊会话"); return; }
        var cost = (cfg.src === "ai" ? "AI 写文字 1 次" : "文字用预设（不调 AI）") + (cfg.voice ? "，语音合成最多 " + TTSK.length + " 次" : "") + (cfg.img ? "，生图 2 次" : "");
        if (!(await SF.confirm("开始整理", "将为「" + SF.cname(c) + "」整理年度回忆录：" + cost + "。整理在后台进行。继续吗？"))) return;
        run(c, cfg, false); return render();
      }
      if (act === "retry") { run(c, (await SF.st.get(SK(c.id), {})).cfg || cfg, true); return render(); }
      if (act === "redo") {
        if (!(await SF.confirm("重新整理", "现有的回忆录（文字、配音、插图）会被清掉，重新来一遍。继续吗？"))) return;
        await clearKeys(c.id); await SF.st.del(SK(c.id)); await SF.st.del("memoir_pos_" + c.id); return render();
      }
    });
    render(); return L;
  }

  // ---------- 手账 ----------
  async function book(char) {
    if (SF._memoir && SF._memoir.parentNode) return;
    var cid = char.id, rec = await SF.st.get(SK(cid), null);
    if (!rec || !rec.content || rec.content.ver !== 2) { SF.toast("这份回忆录需要重新整理"); return; }
    var C = rec.content, bi = !!C.bi, S = rec.stats || { yr: new Date(SF.now()).getFullYear(), months: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] };
    S.firstMonth = S.firstMonth || 0;
    var un = await SF.userName(), cn = SF.cname(char), ac = await acts(), ua = "", au = {}, im = {};
    try { var pp = await SF.roche.persona.getActiveUserPersona(); ua = (pp && pp.avatar) || ""; } catch (x) {}
    var hv = rec.have || { tts: {}, img: {} };
    await Promise.all(TTSK.filter(function (k) { return hv.tts[k]; }).map(function (k) { return SF.st.get(AK(cid, k), null).then(function (v) { if (v) au[k] = v; }); })
      .concat(IMGK.filter(function (k) { return hv.img[k]; }).map(function (k) { return SF.st.get(IK(cid, k), null).then(function (v) { if (v) im[k] = v; }); })));
    SF.ls.set("memoir_ready", (SF.ls.get("memoir_ready", []) || []).filter(function (x) { return x !== cid; })); refreshBadge();

    var letterTxt = C.letter.map(function (x) { return x.o; }).join(" "), LF = fontFor(letterTxt, bi);
    var last = KEYS.length - 1, idx = clamp((await SF.st.get("memoir_pos_" + cid, 0)) | 0, 0, last), busy = false, closed = false, typeT = 0, apT = 0, fitT = 0, lines = [], li = 0, typing = false;
    var auto = SF.ls.get("memoir_auto", true) !== false, A = SF.audio.get(), cur = null;
    var V = SF.h("div", "sfm");
    V.style.zIndex = SF.zTop(); SF._memoir = V;
    V.style.setProperty("--hz", HZ); V.style.setProperty("--hl", LF.fam); V.style.setProperty("--hls", LF.size + "px");
    V.innerHTML = '<div class="sfm-bgd"></div><div class="sfm-stage"></div>' +
      '<div class="sfm-bar"><div class="sfm-av">' + (char.avatar ? '<img src="' + e(char.avatar) + '" alt="">' : e(cn.slice(0, 1))) + '</div><div class="sfm-bub"><div class="r1"><small>' + e(cn) + '</small><span class="ctl" hidden><button data-a="tg" data-k="" type="button">▶</button><span data-tm="">0:00 / 0:00</span></span><em class="nx"></em></div><p class="o"></p><p class="t"></p>' +
      '<input class="pg" type="range" min="0" max="1000" value="0" data-r="" hidden></div></div>';
    SF.appRoot.appendChild(V);
    var st = V.querySelector(".sfm-stage"), bub = V.querySelector(".sfm-bub"), oP = bub.querySelector("p.o"), tP = bub.querySelector("p.t"), ctl = bub.querySelector(".ctl"), pgR = bub.querySelector("input.pg"), nxE = bub.querySelector(".nx");
    for (var s = 0; s < 12; s++) { var star = document.createElement("i"); star.className = "sfm-star"; star.style.cssText = "left:" + (Math.random() * 100).toFixed(1) + "%;top:" + (Math.random() * 100).toFixed(1) + "%;animation-delay:-" + (Math.random() * 3).toFixed(1) + "s"; V.querySelector(".sfm-bgd").appendChild(star); }
    function mk(z) { var d = SF.h("div", "sfm-L"); d.style.zIndex = z; d.innerHTML = '<div class="in"></div><i class="tp"></i>' + CORNER + '<i class="sfm-sh"></i>'; st.appendChild(d); return d; }
    var Ln = mk(1), Lc = mk(2), Lp = mk(3);
    var ov = SF.h("div", "sfm-ov", '<button class="ob l" data-a="x" type="button">✕</button><button class="ob r sfm-ab" data-a="auto" type="button"></button><span class="sfm-pn"></span>'); st.appendChild(ov);
    var abtn = ov.querySelector(".sfm-ab");
    function sh(Ly, v) { Ly.querySelector(".sfm-sh").style.opacity = v; }
    function paintAuto() { abtn.textContent = auto ? "♪" : "静"; abtn.classList.toggle("off", !auto); }
    paintAuto();

    // ----- 页面 -----
    function hd(en, zh) { return '<div class="sfm-hd"><small>' + en + "</small><b>" + zh + "</b></div>"; }
    function mon() {
      var mx = Math.max.apply(null, S.months) || 1;
      return S.months.map(function (n, i) { var na = i < S.firstMonth, lv = na || !n ? 0 : n < mx * 0.25 ? 1 : n < mx * 0.6 ? 2 : 3; return '<div class="sfm-mo l' + lv + (na ? " na" : "") + '"><i></i><b>' + (i + 1) + "月</b><small>" + (na ? "—" : n) + "</small></div>"; }).join("");
    }
    function body(k) {
      if (k === "cover") return '<div class="sfm-cv"><i class="rib"><u></u></i><small>ANNUAL MEMOIR</small><h2>' + S.yr + '<br>年度回忆录</h2>' + (im.cover ? '<div class="sfm-cvi"><img src="' + im.cover + '"></div>' : '<div class="sfm-cvi sfm-fu">福</div>') + "<p>" + e(un) + "　×　" + e(cn) + '</p><span class="sfm-seal">福</span></div>';
      if (k === "goals") return hd("GOALS", "年度成就") + '<div class="sfm-cd red">' + ac.map(function (a) { return '<div class="sfm-g' + (a.ok ? " ok" : "") + '"><i>' + (a.ok ? "✓" : "") + "</i><span>" + e(a.t) + "</span><b>" + e(a.d) + "</b></div>"; }).join("") + "</div>";
      if (k === "id") {
        var pc = S.total ? Math.round(S.me / S.total * 100) : 50;
        return hd("IDENTITY", "身份卡") + '<div class="sfm-ic"><div class="sfm-ia">' + (ua ? '<img src="' + e(ua) + '" alt="">' : e(un.slice(0, 1))) + '</div><div><b>' + e(un) + "</b><small>" + S.yr + " MEMOIR × " + e(cn) + "</small></div></div>" +
          (S.total ? '<div class="sfm-nums"><div><b>' + S.total + "</b><small>句话</small></div><div><b>" + S.activeDays + "</b><small>天</small></div><div><b>" + S.streak + "</b><small>天连续</small></div></div>" +
            '<div class="sfm-bar2"><i style="width:' + pc + '%"></i></div><p class="sfm-bl"><span>你 ' + S.me + "</span><span>" + e(cn) + " " + S.ta + "</span></p>" +
            (S.best ? '<p class="sfm-sl">最热闹的一天<b>' + e(S.best.label) + "（" + S.best.count + " 句）</b></p>" : "") + (S.peak ? '<p class="sfm-sl">常聊时段<b>' + e(S.peak) + "</b></p>" : "") : '<p class="sfm-sl" style="justify-content:center">还没有聊天记录，先去聊聊吧。</p>') +
          '<div class="sfm-mg">' + mon() + '</div><div class="sfm-cal">' + e(C.cal) + "</div>" + (S.covered && S.covered.n ? '<p class="sfm-cv2">统计自最近 ' + S.covered.n + " 条聊天（最早 " + e(S.covered.from) + "）</p>" : "");
      }
      if (k === "memory") return hd("MEMORY", "一段回忆") + (im.memory ? '<div class="sfm-mi"><img src="' + im.memory + '"></div>' : "") + '<h3 class="sfm-mt">' + e(C.mem.title) + '</h3><p class="sfm-mp">' + e(C.mem.text) + "</p>";
      if (k === "notes") return hd("NOTEBOOKS", "双向记事本") + '<div class="sfm-nb red"><b>' + e(cn) + " 记下的你</b>" + C.notes.ta.slice(0, 3).map(function (x) { return "<p>" + e(x) + "</p>"; }).join("") + '</div><div class="sfm-nb"><b>你眼中的 ' + e(cn) + "</b>" + C.notes.me.slice(0, 3).map(function (x) { return "<p>" + e(x) + "</p>"; }).join("") + "</div>" + (S.excerpt ? '<div class="sfm-ex">“' + e(S.excerpt.slice(0, 40)) + "”<small>—— " + e(cn) + " 说过</small></div>" : "");
      if (k === "letter") {
        var inl = bi && !au.ltr;
        return hd("LETTER", "手写信") + (au.ltr ? '<div class="sfm-pr sfm-lpr"><button data-a="tg" data-k="ltr" type="button">▶</button><input type="range" min="0" max="1000" value="0" data-r="ltr"><span data-tm="ltr">0:00 / 0:00</span></div>' + (bi ? '<div class="sfm-sub">播放时，这里显示译文</div>' : "") : "") +
          '<div class="sfm-lt">' + C.letter.map(function (x, i) { return '<div class="lp" data-i="' + i + '"><p>' + e(x.o) + "</p>" + (inl && x.t ? "<small>" + e(x.t) + "</small>" : "") + "</div>"; }).join("") + '<div class="sfm-sg"><span>' + e(cn) + "</span><i>福</i></div></div>";
      }
      return hd("THE END", "回顾到这里") + '<div class="sfm-end"><span class="sfm-seal big">福</span><button class="sfb block" data-a="share" type="button">生成分享图</button><button class="sfb ghost block" data-a="other" type="button">回顾其他角色</button><button class="sfb ghost block" data-a="exit" type="button">退出</button></div>';
    }
    function pg(k) { return '<div class="pgw' + (k === "letter" ? " fx" : "") + '">' + body(k) + "</div>"; }
    // 内容比页面高：整体缩小一点（最多缩到 78%），再装不下才滚动；手写信页固定头部、正文自己滚动
    function fit(Ly) {
      var inn = Ly.querySelector(".in"), w = inn.firstElementChild; if (!w || w.classList.contains("fx")) return;
      w.style.transform = ""; w.style.width = ""; w.style.marginBottom = "";
      var ch = w.offsetHeight, av = inn.clientHeight - 54; if (av <= 0 || ch <= av) return;
      var sc = Math.max(0.78, av / ch); w.style.transformOrigin = "0 0"; w.style.width = "calc(100% / " + sc + ")"; w.style.transform = "scale(" + sc + ")"; w.style.marginBottom = ch * (sc - 1) + "px";
    }
    function fitAll() { [Lp, Lc, Ln].forEach(fit); }
    function fitSoon() { clearTimeout(fitT); fitT = setTimeout(fitAll, 60); }
    function fill() {
      Lp.querySelector(".in").innerHTML = idx > 0 ? pg(KEYS[idx - 1]) : ""; Lc.querySelector(".in").innerHTML = pg(KEYS[idx]);
      Ln.querySelector(".in").innerHTML = idx < last ? pg(KEYS[idx + 1]) : ""; Ln.style.visibility = idx < last ? "" : "hidden";
      fitAll(); requestAnimationFrame(fitAll);
    }
    function reset() {
      [Lp, Lc].forEach(function (Ly) { Ly.style.transition = "none"; }); Lp.style.transform = "rotateY(-100deg)"; Lp.style.visibility = "hidden"; Lc.style.transform = "";
      sh(Lp, 0); sh(Lc, 0); sh(Ln, 0); Lc.querySelector(".in").scrollTop = 0;
    }
    function place(dx, anim) {
      var w = st.clientWidth || 1, tr = anim ? "transform .34s cubic-bezier(.22,1,.36,1)" : "none"; Lp.style.transition = tr; Lc.style.transition = tr;
      if (dx <= 0) { var p = Math.min(1, -dx / w); Lp.style.visibility = "hidden"; Lc.style.transform = "rotateY(" + -p * 100 + "deg)"; sh(Lc, p * 0.4); sh(Ln, (1 - p) * 0.5); sh(Lp, 0); }
      else { var q = Math.min(1, dx / w); Lp.style.visibility = "visible"; Lp.style.transform = "rotateY(" + -(1 - q) * 100 + "deg)"; Lc.style.transform = ""; sh(Lp, (1 - q) * 0.4); sh(Lc, q * 0.5); sh(Ln, 0); }
    }
    if (window.ResizeObserver) { var ro = new ResizeObserver(fitSoon); ro.observe(st); V._ro = ro; }
    st.addEventListener("load", fitSoon, true);
    ensureFont(LF, letterTxt.slice(0, 30)).then(fitSoon); if (LF.k !== "zh") ensureFont(FONTS.zh, "年度回忆录").then(fitSoon);

    // ----- 朗读：页面旁白 / 手写信，自动播放、对话随语音逐句出现 -----
    function paint() {
      var k = cur && cur.k, on = !!(cur && cur.on);
      [].forEach.call(V.querySelectorAll('[data-a="tg"]'), function (b) { b.textContent = on && b.dataset.k === k ? "⏸" : "▶"; });
    }
    function hl(i) {
      var ps = Lc.querySelectorAll(".lp"); [].forEach.call(ps, function (p, j) { p.classList.toggle("on", j === i); });
      var sub = Lc.querySelector(".sfm-sub"); if (sub && bi) sub.textContent = (C.letter[i] && C.letter[i].t) || "";
      var el = ps[i], inn = Lc.querySelector(".sfm-lt"); if (el && inn) inn.scrollTo({ top: Math.max(0, el.offsetTop - 50), behavior: "smooth" });
    }
    function sync(k, f) {
      var a = k === "ltr" ? C.letter : C.say[k]; if (!a || !a.length) return;
      var tot = 0, ws = a.map(function (x) { var w = Math.max(1, (x.o || "").length); tot += w; return w; }), acc = 0, i = 0, j;
      for (j = 0; j < a.length; j++) { if (f >= acc / tot) i = j; acc += ws[j]; }
      if (k === "ltr") hl(i); else if (k === KEYS[idx] && i !== li) { li = i; showLine(true); }
    }
    function tickUI() {
      if (!cur) return; var k = cur.k, d = A.duration || 0, f = d ? A.currentTime / d : 0;
      [].forEach.call(V.querySelectorAll('[data-r="' + k + '"]'), function (r) { if (!r._d) r.value = Math.round(f * 1000); });
      [].forEach.call(V.querySelectorAll('[data-tm="' + k + '"]'), function (sp) { sp.textContent = fmt(A.currentTime) + " / " + fmt(d); });
      sync(k, f);
    }
    function stopAudio() { A.pause(); A.ontimeupdate = A.onended = A.onerror = null; cur = null; paint(); }
    function play(k, after) {
      if (!au[k]) return false; stopAudio(); A.src = au[k]; cur = { k: k, on: true };
      A.ontimeupdate = tickUI;
      A.onended = function () {
        if (!cur || cur.k !== k) return; cur.on = false; paint(); sync(k, 1);
        [].forEach.call(V.querySelectorAll('[data-r="' + k + '"]'), function (r) { r.value = 1000; });
        var f = after; after = null; if (f) f();
      };
      A.onerror = function () { cur = null; paint(); SF.toast("播放失败"); };
      var p = A.play(); if (p && p.catch) p.catch(function () { if (cur && cur.k === k) { cur.on = false; paint(); } });
      paint(); return true;
    }
    function toggle(k) {
      if (cur && cur.k === k) {
        if (cur.on) { A.pause(); cur.on = false; }
        else { if (A.ended || (A.duration && A.currentTime >= A.duration - 0.1)) A.currentTime = 0; cur.on = true; var p = A.play(); if (p && p.catch) p.catch(function () {}); }
        paint();
      } else play(k, null);
    }
    function autoStart() {
      clearTimeout(apT); var k = KEYS[idx]; if (!auto || !au[k]) return;
      apT = setTimeout(function () { if (!closed && KEYS[idx] === k) play(k, k === "letter" ? function () { if (auto && au.ltr && KEYS[idx] === "letter") play("ltr", null); } : null); }, 450);
    }

    // ----- 对话（原文 + 译文）-----
    function showLine(instant) {
      clearTimeout(typeT); var Ln2 = lines[li] || { o: "", t: "" }, o = Ln2.o || "", i = 0, atEnd = li >= lines.length - 1;
      tP.textContent = bi ? Ln2.t || "" : ""; tP.style.display = bi && Ln2.t ? "" : "none";
      nxE.textContent = idx === last && atEnd ? "" : atEnd ? "下一页 →" : "继续 ▾"; typing = false;
      if (instant || SF.reduce() || (cur && cur.on)) { oP.textContent = o; return; }
      typing = true; (function tick() { i++; oP.textContent = o.slice(0, i); if (i < o.length) typeT = setTimeout(tick, 38); else typing = false; })();
    }
    function info() {
      var k = KEYS[idx]; clearTimeout(apT); stopAudio();
      ov.querySelector(".sfm-pn").textContent = (idx + 1) + " / " + KEYS.length;
      lines = C.say[k] || []; li = 0; showLine(false);
      ctl.hidden = !au[k]; pgR.hidden = !au[k]; ctl.querySelector("button").dataset.k = k; pgR.dataset.r = k; ctl.querySelector("span").dataset.tm = k; pgR.value = 0; ctl.querySelector("span").textContent = "0:00 / 0:00"; paint();
      SF.st.set("memoir_pos_" + cid, idx); autoStart();
    }
    function commit(n) { idx = n; fill(); reset(); info(); busy = false; }
    function goTo(n) {
      if (busy || n < 0 || n > last || n === idx) return; if (SF.sfx) SF.sfx.tap();
      var w = st.clientWidth || 1;
      if (Math.abs(n - idx) === 1 && !SF.reduce()) { busy = true; place(n > idx ? -w : w, true); setTimeout(function () { commit(n); }, 350); } else commit(n);
    }
    var x0 = 0, y0 = 0, dx = 0, axis = "", drag = false, vx = SF.velo();
    st.addEventListener("pointerdown", function (ev) { if (busy || closed || ev.target.closest("input,button")) return; drag = true; axis = ""; x0 = ev.clientX; y0 = ev.clientY; dx = 0; vx = SF.velo(); vx.add(ev.clientX); });
    st.addEventListener("pointermove", function (ev) {
      if (!drag) return; var mx = ev.clientX - x0, my = ev.clientY - y0;
      if (!axis) { if (Math.abs(mx) < 10 && Math.abs(my) < 10) return; axis = Math.abs(mx) > Math.abs(my) ? "x" : "y"; if (axis === "x") { try { st.setPointerCapture(ev.pointerId); } catch (x) {} } }
      if (axis !== "x") return; dx = mx; vx.add(ev.clientX);
      var edge = (dx > 0 && idx === 0) || (dx < 0 && idx === last); place(edge ? dx * 0.25 : dx, false);
    });
    function up() {
      if (!drag) return; drag = false; if (axis !== "x") return;
      var w = st.clientWidth || 1, v = vx.get(), dir = dx < 0 ? 1 : -1, can = (dir === 1 && idx < last) || (dir === -1 && idx > 0);
      if (can && (Math.abs(dx) > w * 0.3 || (Math.abs(v) > 500 && (v < 0) === (dx < 0)))) { busy = true; if (SF.sfx) SF.sfx.tap(); place(dir === 1 ? -w : w, true); setTimeout(function () { commit(idx + dir); }, 350); }
      else place(0, true);
    }
    st.addEventListener("pointerup", up); st.addEventListener("pointercancel", up);

    function closeV(keepMenu) {
      if (closed) return; closed = true; clearTimeout(typeT); clearTimeout(apT); clearTimeout(fitT); stopAudio(); if (V._ro) V._ro.disconnect(); if (SF._memoir === V) SF._memoir = null;
      V.style.transition = "opacity .3s"; V.style.opacity = 0; setTimeout(function () { V.remove(); }, 320);
      if (keepMenu === false && SF._lk && SF._lk.memoirMenu && SF._lk.memoirMenu.alive) SF._lk.memoirMenu.close();
    }
    V.addEventListener("pointerdown", function (ev) { var r = ev.target.closest("[data-r]"); if (r) r._d = 1; });
    V.addEventListener("pointerup", function () { [].forEach.call(V.querySelectorAll("[data-r]"), function (r) { r._d = 0; }); });
    V.addEventListener("input", function (ev) {
      var r = ev.target.closest("[data-r]"); if (!r || !cur || cur.k !== r.dataset.r || !A.duration) return;
      A.currentTime = (+r.value) / 1000 * A.duration; tickUI();
    });
    V.addEventListener("click", function (ev) {
      var a = ev.target.closest("[data-a]");
      if (a) {
        var act = a.dataset.a;
        if (act === "x") closeV(true); else if (act === "exit") closeV(false); else if (act === "other") closeV(true);
        else if (act === "auto") { auto = !auto; SF.ls.set("memoir_auto", auto); paintAuto(); if (auto) autoStart(); else { clearTimeout(apT); stopAudio(); } }
        else if (act === "tg") toggle(a.dataset.k);
        else if (act === "share") sharePreview();
        return;
      }
      if (ev.target.closest("[data-r],.ctl")) return;
      if (ev.target.closest(".sfm-bub")) {
        var k = KEYS[idx];
        if (cur && cur.k === k && cur.on) return;
        if (typing) { clearTimeout(typeT); oP.textContent = (lines[li] && lines[li].o) || ""; typing = false; }
        else if (li < lines.length - 1) { li++; showLine(false); }
        else goTo(idx + 1);
      }
    });

    // ----- 分享图 -----
    function loadImg(src) { return new Promise(function (ok) { if (!src) return ok(null); var m = new Image(), d = false; function f(v) { if (!d) { d = true; ok(v); } } if (!/^(data:|blob:)/.test(src)) m.crossOrigin = "anonymous"; m.onload = function () { f(m); }; m.onerror = function () { f(null); }; setTimeout(function () { f(null); }, 4000); m.src = src; }); }
    function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
    function fitImg(g, m, x, y, w, h) { var kk = Math.max(w / m.width, h / m.height), dw = m.width * kk, dh = m.height * kk; g.save(); rr(g, x, y, w, h, 28); g.clip(); g.drawImage(m, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh); g.restore(); }
    function wrap(g, text, maxW) { var out = []; String(text).split("\n").forEach(function (para) { var l = "", i; for (i = 0; i < para.length; i++) { var ch = para.charAt(i); if (l && g.measureText(l + ch).width > maxW) { out.push(l); l = ch; } else l += ch; } out.push(l); }); return out; }
    async function drawPage(k) {
      var W = 1080, H = 1620, cv = document.createElement("canvas"); cv.width = W; cv.height = H; var g = cv.getContext("2d");
      g.fillStyle = "#fffaf0"; g.fillRect(0, 0, W, H);
      g.fillStyle = "rgba(150,110,60,.16)"; for (var yy = 40; yy < H; yy += 30) for (var xx = 40; xx < W; xx += 30) g.fillRect(xx, yy, 2, 2);
      g.strokeStyle = "#b88a2e"; g.lineWidth = 3; g.strokeRect(46, 46, W - 92, H - 92); g.lineWidth = 1; g.strokeRect(58, 58, W - 116, H - 116);
      g.fillStyle = "rgba(226,87,58,.6)"; g.fillRect(W / 2 - 80, 30, 160, 40);
      g.textBaseline = "alphabetic";
      function head(en, zh) { g.textAlign = "center"; g.fillStyle = "#a3293a"; g.font = "italic 46px " + SERIF; g.fillText(en, W / 2, 160); g.fillStyle = "#7a5a3a"; g.font = "28px " + SANS; g.fillText(zh, W / 2, 208); g.strokeStyle = "rgba(184,138,46,.6)"; g.lineWidth = 2; g.beginPath(); g.moveTo(W / 2 - 120, 232); g.lineTo(W / 2 + 120, 232); g.stroke(); }
      function block(t, x, y, mw, lh, font, col) { g.font = font; g.fillStyle = col; g.textAlign = "left"; var ls = wrap(g, t, mw); ls.forEach(function (l, i) { g.fillText(l, x, y + i * lh); }); return y + ls.length * lh; }
      async function avatar(src, name, cx, cy, r) {
        var m = await loadImg(src); g.save(); g.beginPath(); g.arc(cx, cy, r, 0, 7); g.closePath(); g.clip();
        if (m) { var kk = Math.max(2 * r / m.width, 2 * r / m.height); g.drawImage(m, cx - m.width * kk / 2, cy - m.height * kk / 2, m.width * kk, m.height * kk); }
        else { g.fillStyle = "#6a4a2a"; g.fillRect(cx - r, cy - r, 2 * r, 2 * r); g.fillStyle = "#f3e6c8"; g.font = "bold " + r + "px sans-serif"; g.textAlign = "center"; g.fillText(String(name).slice(0, 1), cx, cy + r * 0.35); }
        g.restore(); g.lineWidth = 6; g.strokeStyle = "#c9535f"; g.beginPath(); g.arc(cx, cy, r + 4, 0, 7); g.stroke();
      }
      if (k === "cover") {
        head("Annual Memoir", "年 度 回 忆 录"); var ci = await loadImg(im.cover);
        if (ci) fitImg(g, ci, 190, 270, 700, 933); else { g.fillStyle = "#c8202b"; g.beginPath(); g.arc(W / 2, 720, 340, 0, 7); g.fill(); g.fillStyle = "#ffe29a"; g.font = "bold 360px " + HZ; g.textAlign = "center"; g.fillText("福", W / 2, 860); }
        g.textAlign = "center"; var gr = g.createLinearGradient(300, 0, 780, 0); gr.addColorStop(0, "#b88a2e"); gr.addColorStop(0.5, "#f1d27a"); gr.addColorStop(1, "#b88a2e");
        g.fillStyle = gr; g.font = "bold 80px " + SERIF; g.fillText(S.yr + " 年度回忆录", W / 2, 1310); g.font = "36px " + SANS; g.fillStyle = "#7a5a3a"; g.fillText(un + "　×　" + cn, W / 2, 1390);
      } else if (k === "goals") {
        head("Goals", "年 度 成 就");
        ac.forEach(function (a, i) {
          var y = 350 + i * 190; g.strokeStyle = a.ok ? "#4f9d63" : "#b59a78"; g.lineWidth = 5; g.beginPath(); g.arc(160, y, 36, 0, 7); g.stroke();
          if (a.ok) { g.fillStyle = "#4f9d63"; g.font = "bold 48px sans-serif"; g.textAlign = "center"; g.fillText("✓", 160, y + 16); }
          g.textAlign = "left"; g.fillStyle = "#3a2410"; g.font = "46px " + HZ; g.fillText(a.t, 230, y + 16); g.textAlign = "right"; g.fillStyle = "#c8402a"; g.font = "bold 58px " + SERIF; g.fillText(a.d, W - 140, y + 18);
          g.strokeStyle = "rgba(90,58,24,.2)"; g.lineWidth = 2; g.beginPath(); g.moveTo(130, y + 70); g.lineTo(W - 130, y + 70); g.stroke();
        });
      } else if (k === "id") {
        head("Identity", "身 份 卡");
        g.fillStyle = "#fff"; rr(g, 130, 270, 820, 190, 24); g.fill(); g.strokeStyle = "rgba(184,138,46,.6)"; g.lineWidth = 3; g.stroke();
        await avatar(ua, un, 255, 365, 66); g.textAlign = "left"; g.fillStyle = "#3a2410"; g.font = "bold 54px " + HZ; g.fillText(un, 360, 362); g.fillStyle = "#7a5a3a"; g.font = "26px " + SANS; g.fillText(S.yr + " MEMOIR  ×  " + cn, 360, 412);
        if (S.total) {
          [[S.total, "句话"], [S.activeDays, "天"], [S.streak, "天连续"]].forEach(function (n, i) { var cx = 240 + i * 300; g.textAlign = "center"; g.fillStyle = "#c8402a"; g.font = "bold 84px " + SERIF; g.fillText(n[0], cx, 580); g.fillStyle = "#7a5a3a"; g.font = "28px " + SANS; g.fillText(n[1], cx, 626); });
          g.fillStyle = "#f0b79e"; rr(g, 130, 660, 820, 16, 8); g.fill(); g.fillStyle = "#a8331f"; rr(g, 130, 660, Math.max(16, 820 * S.me / S.total), 16, 8); g.fill();
          g.fillStyle = "#7a5a3a"; g.font = "26px " + SANS; g.textAlign = "left"; g.fillText("你 " + S.me, 130, 716); g.textAlign = "right"; g.fillText(cn + " " + S.ta, 950, 716);
          g.textAlign = "left"; if (S.best) g.fillText("最热闹的一天：" + S.best.label + "（" + S.best.count + " 句）", 130, 772); if (S.peak) g.fillText("常聊时段：" + S.peak, 130, 814);
        }
        var mx = Math.max.apply(null, S.months) || 1;
        S.months.forEach(function (n, i) {
          var na = i < S.firstMonth, x = 130 + (i % 6) * 139, y = 860 + Math.floor(i / 6) * 150, lv = na || !n ? 0 : n < mx * 0.25 ? 1 : n < mx * 0.6 ? 2 : 3;
          g.strokeStyle = "#c9ad85"; g.lineWidth = 3; rr(g, x, y, 125, 130, 18); g.stroke();
          if (lv) { g.fillStyle = ["", "#f0b79e", "#e2573a", "#a8331f"][lv]; g.beginPath(); g.arc(x + 62, y + 46, 11 + lv * 6, 0, 7); g.fill(); }
          g.fillStyle = "#7a5a3a"; g.font = "22px " + SANS; g.textAlign = "center"; g.fillText((i + 1) + "月", x + 62, y + 92); g.fillStyle = "#9a7a55"; g.font = "20px " + SANS; g.fillText(na ? "—" : String(n), x + 62, y + 118);
        });
        block(C.cal, 130, 1220, 820, 56, "36px " + HZ, "#3a2410");
        if (S.covered && S.covered.n) { g.textAlign = "center"; g.fillStyle = "#9a7a55"; g.font = "22px " + SANS; g.fillText("统计自最近 " + S.covered.n + " 条聊天（最早 " + S.covered.from + "）", W / 2, 1500); }
      } else if (k === "memory") {
        head("Memory", "一 段 回 忆"); var mi = await loadImg(im.memory), y1 = 380;
        if (mi) { fitImg(g, mi, 110, 280, 860, 645); y1 = 1010; }
        g.textAlign = "center"; g.fillStyle = "#a3293a"; g.font = "bold 54px " + HZ; g.fillText(C.mem.title, W / 2, y1); block(C.mem.text, 130, y1 + 80, 820, 56, "34px " + HZ, "#3a2410");
      } else if (k === "notes") {
        head("Notebooks", "双 向 记 事 本"); var y2 = 310;
        [[cn + " 记下的你", C.notes.ta.slice(0, 3)], ["你眼中的 " + cn, C.notes.me.slice(0, 3)]].forEach(function (sec) {
          g.textAlign = "left"; g.fillStyle = "#a3293a"; g.font = "bold 44px " + HZ; g.fillText(sec[0], 130, y2); y2 += 30;
          sec[1].forEach(function (t) { g.strokeStyle = "rgba(90,58,24,.3)"; g.lineWidth = 2; y2 += 76; g.beginPath(); g.moveTo(130, y2 + 14); g.lineTo(W - 130, y2 + 14); g.stroke(); g.fillStyle = "#3a2410"; g.font = "38px " + HZ; g.textAlign = "left"; g.fillText(t, 140, y2); }); y2 += 100;
        });
        if (S.excerpt) { g.fillStyle = "#fff3b0"; rr(g, 130, y2 + 10, 820, 170, 12); g.fill(); block("“" + S.excerpt.slice(0, 40) + "”\n—— " + cn + " 说过", 160, y2 + 76, 760, 52, "34px " + HZ, "#7a2418"); }
      } else if (k === "letter") {
        head("Letter", "手 写 信"); var fs = 34, items = C.letter, sc = LF.scale, ff = function (f) { return Math.round(f * sc) + "px " + LF.fam; };
        function measure(f) { var tot = 0; items.forEach(function (x) { g.font = ff(f); tot += wrap(g, x.o, 820).length * f * 1.7; if (bi && x.t) { g.font = Math.round(f * 0.7) + "px " + SANS; tot += wrap(g, x.t, 820).length * f * 1.1; } tot += 26; }); return tot; }
        while (fs > 20 && measure(fs) > 1180) fs -= 2;
        var y3 = 320; items.forEach(function (x) {
          y3 = block(x.o, 130, y3, 820, fs * 1.7, ff(fs), "#3a2410");
          if (bi && x.t) y3 = block(x.t, 130, y3 + 4, 820, fs * 1.1, Math.round(fs * 0.7) + "px " + SANS, "#9a7a55"); y3 += 26;
        });
        g.textAlign = "right"; g.fillStyle = "#a3293a"; g.font = "42px " + HZ; g.fillText(cn, W - 190, y3 + 40); g.fillStyle = "#c8202b"; g.beginPath(); g.arc(W - 140, y3 + 24, 28, 0, 7); g.fill(); g.fillStyle = "#ffe29a"; g.font = "bold 32px " + HZ; g.textAlign = "center"; g.fillText("福", W - 140, y3 + 36);
      }
      g.textAlign = "center"; g.fillStyle = "#9a7a55"; g.font = "22px " + SANS; g.fillText(S.yr + " 年度回忆录 · " + un + " × " + cn, W / 2, H - 80);
      return cv.toDataURL("image/png");
    }
    function sharePreview() {
      var SH = SF.layer(SF.appRoot, "分享图预览", { full: true, k: "MEMOIR", key: "memoirShare" }); if (!SH) return;
      var keys = KEYS.slice(0, 6), imgs = [];
      SH.body.innerHTML = '<p class="tip sfm-sp">准备字体…</p>';
      (async function () {
        await Promise.all([ensureFont(LF, letterTxt.slice(0, 30)), ensureFont(FONTS.zh, "年度回忆录")]);
        for (var i = 0; i < keys.length; i++) {
          if (!SH.alive) return;
          var t = SH.body.querySelector(".sfm-sp"); if (t) t.textContent = "生成中 " + (i + 1) + "/" + keys.length + "…";
          try { imgs.push(await drawPage(keys[i])); } catch (err) { console.warn(err); }
        }
        if (!SH.alive) return;
        SH.body.innerHTML = '<p class="tip">左右滑动查看，长按图片可单张保存。</p><div class="sfm-sw">' + imgs.map(function (u) { return '<img src="' + u + '" alt="">'; }).join("") + '</div><button class="sfb block" style="margin-top:14px" data-a="all" type="button">保存 / 分享全部</button>';
        SH.body.querySelector('[data-a="all"]').onclick = async function () {
          try {
            var files = await Promise.all(imgs.map(function (u, i) { return fetch(u).then(function (r) { return r.blob(); }).then(function (b) { return new File([b], "年度回忆录-" + (i + 1) + ".png", { type: "image/png" }); }); }));
            if (navigator.canShare && navigator.canShare({ files: files })) { await navigator.share({ files: files }); return; }
          } catch (err) { if (err && err.name === "AbortError") return; }
          imgs.forEach(function (u, i) { var a = document.createElement("a"); a.href = u; a.download = "年度回忆录-" + (i + 1) + ".png"; document.body.appendChild(a); a.click(); a.remove(); });
          SF.toast("没有自动保存的话，请长按图片逐张保存");
        };
      })();
    }

    fill(); reset(); info();
    requestAnimationFrame(function () { requestAnimationFrame(function () { V.classList.add("in"); }); });
  }

  // ---------- 测试：消息读取 / 字体（给 sf-test.js 的按钮调用）----------
  async function testMessages() {
    var chars = await SF.chars(), cid = chars[0] ? chars[0].id : null;
    var L = SF.layer(SF.appRoot, "消息读取测试", { k: "TEST", key: "msgTest" }); if (!L) return;
    function paint(out) {
      L.body.innerHTML = '<p class="tip">选一位角色，会依次试几种读取方式，结果截图发给我。</p>' + SF.chipRow(chars.map(function (x) { return '<span class="sfchip' + (cid === x.id ? " on" : "") + '" data-c="' + e(x.id) + '">' + e(SF.cname(x)) + "</span>"; }).join("")) + '<button class="sfb block" style="margin:12px 0" data-a="go" type="button">开始测试</button><div class="sf-card" style="white-space:pre-wrap;font-size:12.5px;line-height:1.7;word-break:break-all">' + e(out || "（还没开始）") + "</div>"; SF.fadeRows(L.body);
    }
    function rep(arr0) {
      var ts = arr0.map(tsOf).filter(Boolean).sort(function (a, b) { return a - b; });
      return { n: arr0.length, from: ts.length ? ts[0] : 0, to: ts.length ? ts[ts.length - 1] : 0 };
    }
    function line(name, r, base) { return name + " → " + r.n + " 条" + (r.from ? " · " + cnDate(r.from) + " ～ " + cnDate(r.to) : "") + (base && r.from && base.from && r.from < base.from ? "  ★比基准更早" : ""); }
    paint("");
    L.body.addEventListener("click", async function (ev) {
      var a = ev.target.closest("[data-c],[data-a]"); if (!a) return;
      if (a.dataset.c) { cid = a.dataset.c; return paint(""); }
      var ch = chars.filter(function (x) { return x.id === cid; })[0]; if (!ch || !ch.conversationId) { SF.toast("这个角色没有单聊会话"); return; }
      var out = [], conv = ch.conversationId, M = SF.roche.memory;
      paint("测试中…");
      var base = [];
      try { base = (await M.getShortTerm({ conversationId: conv, limit: 5000 })) || []; } catch (x) { out.push("基准 getShortTerm(limit:5000) 出错：" + (x.message || x)); }
      var b = rep(base); out.push(line("基准 limit:5000", b));
      var older = b.from ? b.from - 1 : 0;
      var vars = [["limit:100000", { limit: 100000 }], ["limit:20000", { limit: 20000 }], ["offset:基准条数", { limit: 5000, offset: base.length }], ["skip:基准条数", { limit: 5000, skip: base.length }], ["page:2", { limit: 5000, page: 2 }], ["before:最早时间", { limit: 5000, before: older }], ["beforeTimestamp", { limit: 5000, beforeTimestamp: older }], ["cursor:最早时间", { limit: 5000, cursor: older }], ["endTime:最早时间", { limit: 5000, endTime: older }]];
      for (var i = 0; i < vars.length; i++) {
        try { var o = Object.assign({ conversationId: conv }, vars[i][1]); out.push(line("getShortTerm " + vars[i][0], rep((await M.getShortTerm(o)) || []), b)); }
        catch (x) { out.push("getShortTerm " + vars[i][0] + " 出错：" + (x.message || x)); }
      }
      var qs = ["", "的", "。", "a"];
      for (var j = 0; j < qs.length; j++) {
        try { var rs = (await M.search({ conversationId: conv, query: qs[j], limit: 5000 })) || [], ms = rs.filter(function (r) { return r && r.kind === "message"; }).map(function (r) { return r.item; }); out.push(line("search 「" + qs[j] + "」(共 " + rs.length + " 项)", rep(ms), b)); }
        catch (x) { out.push("search 「" + qs[j] + "」出错：" + (x.message || x)); }
      }
      out.push("\n带 ★ 的就是能读到更早消息的方式。");
      paint(out.join("\n"));
    });
  }
  async function testFonts() {
    var L = SF.layer(SF.appRoot, "字体测试", { k: "TEST", key: "fontTest" }); if (!L) return;
    var items = [["中文", "这一年，谢谢你一直在我身边。", FONTS.zh], ["English", "Thank you for staying by my side this year.", FONTS.en], ["Deutsch", "Danke, dass du bei mir warst. Größe ä ö ü ß", FONTS.en], ["日本語", "この一年、そばにいてくれてありがとう。", FONTS.ja], ["한국어", "올해도 내 곁에 있어 줘서 고마워.", FONTS.ko], ["Русский", "Спасибо, что был рядом весь этот год.", FONTS.ru]];
    L.body.innerHTML = '<p class="tip">字体来自 jsDelivr（fontsource）。下面每一行用的就是手写信的字体，状态显示加载有没有成功。</p>' + items.map(function (it, i) { return '<div class="sf-card" style="margin-bottom:10px"><small style="color:var(--k)">' + it[0] + " · " + e(it[2].web) + '</small><div style="font-family:' + it[2].fam.replace(/"/g, "&quot;") + ";font-size:" + it[2].size + 'px;line-height:1.6;color:var(--tx)">' + e(it[1]) + '</div><small data-s="' + i + '">加载中…</small></div>'; }).join("");
    items.forEach(function (it, i) {
      ensureFont(it[2], it[1]).then(function (r) {
        var el = L.body.querySelector('[data-s="' + i + '"]'); if (!el) return;
        el.textContent = r.loaded ? "在线字体已加载 ✓" : r.css ? "样式表到了，但字体没加载（字符不在字体里或下载失败），当前是系统字体" : "样式表没加载（jsDelivr 可能被限制），当前是系统字体";
      });
    });
  }

  SF.memoir = {
    open: openMenu,
    refreshBadge: refreshBadge,
    testMessages: testMessages,
    testFonts: testFonts,
    clearAll: async function () {
      var cs = await SF.chars(); for (var i = 0; i < cs.length; i++) { await clearKeys(cs[i].id); await SF.st.del(SK(cs[i].id)); await SF.st.del("memoir_pos_" + cs[i].id); }
      SF.ls.set("memoir_ready", []); refreshBadge();
    }
  };

  SF.cssApp.push(`
.sf-spot.ready::after{content:"";position:absolute;right:12%;top:6%;width:14px;height:14px;border-radius:50%;background:#ff3b3b;box-shadow:0 0 0 3px rgba(255,255,255,.7);animation:sfGlow 1.6s ease-in-out infinite}
.sfm{position:absolute;inset:0;display:flex;flex-direction:column;background:#eadcc4;color:#3a2410;font-family:-apple-system,"PingFang SC","Noto Sans SC",sans-serif;opacity:0;transition:opacity .35s;-webkit-user-select:none;user-select:none}
.sfm.in{opacity:1}.sfm *{box-sizing:border-box}
.sfm-bgd{position:absolute;inset:0;background:linear-gradient(180deg,#f4e9d6,#e5d0b0);overflow:hidden}
.sfm-star{position:absolute;width:4px;height:4px;border-radius:50%;background:#d9a93a;animation:sfmTw 3s ease-in-out infinite}
@keyframes sfmTw{0%,100%{opacity:.1}50%{opacity:.8}}
.sfm-stage{position:relative;flex:1 1 auto;min-height:0;perspective:1500px;overflow:hidden;touch-action:pan-y}
.sfm-L{position:absolute;left:12px;right:12px;top:calc(env(safe-area-inset-top) + 8px);bottom:8px;border-radius:6px 16px 16px 6px;background:#fffaf0 radial-gradient(rgba(150,110,60,.2) 1px,transparent 1.2px) 0 0/14px 14px;box-shadow:0 6px 22px rgba(120,80,30,.28);backface-visibility:hidden;-webkit-backface-visibility:hidden;transform-origin:0 50%;overflow:hidden}
.sfm-L::before{content:"";position:absolute;left:11px;top:14px;bottom:14px;z-index:2;border-left:2px dashed rgba(184,138,46,.55)}
.sfm-L .tp{position:absolute;left:50%;top:-4px;z-index:3;width:92px;height:22px;margin-left:-46px;background:rgba(226,87,58,.55);clip-path:polygon(0 0,100% 0,97% 25%,100% 50%,97% 75%,100% 100%,0 100%,3% 75%,0 50%,3% 25%)}
.sfm-L .cr{position:absolute;right:8px;bottom:8px;z-index:3;width:30px;height:30px;opacity:.85;pointer-events:none}
.sfm-L .in{position:absolute;inset:0;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:20px 20px 34px 28px}
.pgw.fx{height:100%;display:flex;flex-direction:column}
.sfm-sh{position:absolute;inset:0;z-index:4;pointer-events:none;opacity:0;background:linear-gradient(90deg,rgba(80,45,15,.6),rgba(80,45,15,0) 70%)}
.sfm-ov{position:absolute;inset:0;z-index:9;pointer-events:none}
.sfm-ov .ob{position:absolute;top:calc(env(safe-area-inset-top) + 24px);width:34px;height:34px;padding:0;border-radius:50%;border:1px solid rgba(138,90,28,.4);background:rgba(255,250,240,.9);color:#8a5a1c;font-size:14px;pointer-events:auto}
.sfm-ov .ob.l{left:26px}.sfm-ov .ob.r{right:26px}.sfm-ov .ob.off{opacity:.55;font-size:12px}
.sfm-pn{position:absolute;left:30px;bottom:16px;font-size:11px;letter-spacing:.15em;color:#9a7a55}
.sfm-hd{text-align:center;margin-bottom:14px;min-height:50px}.sfm-hd small{display:block;font:italic 13px Georgia,serif;letter-spacing:.3em;color:#b88a2e}.sfm-hd b{display:inline-block;padding-bottom:6px;font:600 22px/1.4 "Songti SC","STSong",serif;letter-spacing:.3em;color:#3a2410;background:linear-gradient(90deg,transparent,#b88a2e,transparent) bottom/100% 1px no-repeat}
.sfm-cd{padding:10px 14px;border-radius:12px;background:#fff;border:1px solid rgba(184,138,46,.4);box-shadow:0 2px 8px rgba(120,80,30,.12)}.sfm-cd.red{border-left:5px solid #d9302a}
.sfm-cv{position:relative;text-align:center;padding-top:6px}.sfm-cv small{font:italic 13px Georgia,serif;letter-spacing:.3em;color:#b88a2e}
.sfm-cv h2{margin:8px 0 14px;font:700 28px/1.3 "Songti SC","STSong",serif;letter-spacing:.12em;background:linear-gradient(90deg,#b88a2e,#f1d27a,#b88a2e);-webkit-background-clip:text;background-clip:text;color:transparent}
.sfm-cvi{width:62%;max-width:240px;aspect-ratio:3/4;margin:0 auto 14px;border-radius:12px;overflow:hidden;border:6px solid #fff;box-shadow:0 6px 16px rgba(80,40,10,.35)}.sfm-cvi img{width:100%;height:100%;object-fit:cover;display:block}
.sfm-fu{display:flex;align-items:center;justify-content:center;background:#c8202b;color:#ffe29a;font:700 110px/1 var(--hz)}
.sfm-cv p{margin:0;font-size:15px;color:#7a5a3a;letter-spacing:.1em}
.rib{position:absolute;right:-12px;top:0;width:22px;height:120px;background:#d9302a}.rib u{position:absolute;left:3px;bottom:12px;width:16px;height:16px;border-radius:50%;background:linear-gradient(135deg,#f6dc8a,#b88a2e)}
.sfm-seal{display:inline-block;margin-top:10px;width:38px;height:38px;border-radius:50%;background:#c8202b;color:#ffe29a;font:700 22px/38px var(--hz)}.sfm-seal.big{width:84px;height:84px;font-size:50px;line-height:84px;margin:6px auto 4px}
.sfm-g{display:flex;align-items:center;gap:12px;padding:13px 2px;border-bottom:1px dashed rgba(90,58,24,.3)}.sfm-g:last-child{border-bottom:0}
.sfm-g i{flex:0 0 24px;height:24px;border-radius:50%;border:2px solid #b59a78;font-style:normal;text-align:center;font-size:14px;line-height:20px;color:#fff}.sfm-g.ok i{background:#4f9d63;border-color:#4f9d63}
.sfm-g span{flex:1;font:17px var(--hz)}.sfm-g b{font:700 22px Georgia,serif;color:#c8402a}
.sfm-ic{display:flex;align-items:center;gap:12px;padding:8px 12px;border-radius:14px;background:#fff;border:1px solid rgba(184,138,46,.5);box-shadow:0 2px 8px rgba(120,80,30,.12)}
.sfm-ia{flex:0 0 52px;width:52px;height:52px;border-radius:50%;overflow:hidden;border:3px solid #c9535f;background:#6a4a2a;color:#f3e6c8;font-size:24px;line-height:46px;text-align:center}.sfm-ia img{width:100%;height:100%;object-fit:cover;display:block}
.sfm-ic b{display:block;font:600 19px var(--hz)}.sfm-ic small{display:block;font-size:11px;color:#9a7a55;letter-spacing:.1em}
.sfm-nums{display:flex;justify-content:space-around;text-align:center;margin-top:10px}.sfm-nums b{display:block;font:700 26px Georgia,serif;color:#c8402a}.sfm-nums small{font-size:11px;color:#7a5a3a}
.sfm-bar2{height:7px;margin:8px 0 3px;border-radius:4px;background:#f0b79e;overflow:hidden}.sfm-bar2 i{display:block;height:100%;background:#a8331f}
.sfm-bl{display:flex;justify-content:space-between;margin:0;font-size:12px;color:#7a5a3a}
.sfm-sl{display:flex;justify-content:space-between;gap:8px;margin:6px 0 0;font-size:12.5px;color:#7a5a3a}.sfm-sl b{font-weight:500;color:#3a2410;text-align:right}
.sfm-mg{display:grid;grid-template-columns:repeat(6,1fr);gap:5px;margin:10px 0 8px}
.sfm-mo{text-align:center;padding:5px 0 4px;border:1px solid rgba(90,58,24,.28);border-radius:9px;background:rgba(255,255,255,.5)}.sfm-mo i{display:block;width:8px;height:8px;margin:1px auto 3px;border-radius:50%}
.sfm-mo.l1 i{background:#f0b79e;width:12px;height:12px}.sfm-mo.l2 i{background:#e2573a;width:16px;height:16px}.sfm-mo.l3 i{background:#a8331f;width:20px;height:20px}
.sfm-mo b{display:block;font-size:11px;font-weight:500}.sfm-mo small{font-size:10px;color:#9a7a55}.sfm-mo.na{opacity:.55}
.sfm-cal{padding:8px 12px;border-radius:12px;background:#fff3d6;font:15px/1.6 var(--hz);color:#5a2a14;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.sfm-cv2{margin:6px 0 0;text-align:center;font-size:10.5px;color:#9a7a55}
.sfm-mi{aspect-ratio:4/3;margin:0 4px 14px;border:6px solid #fff;border-radius:6px;overflow:hidden;box-shadow:0 4px 14px rgba(80,40,10,.35);transform:rotate(-1.2deg)}.sfm-mi img{width:100%;height:100%;object-fit:cover;display:block}
.sfm-mt{margin:0 0 8px;text-align:center;font:600 21px var(--hz);color:#a3293a}
.sfm-mp{margin:0;font:17px/1.9 var(--hz);color:#3a2410}
.sfm-nb{margin-bottom:12px;padding:8px 14px 4px;border-radius:10px;background:#fffdf6;border:1px solid rgba(184,138,46,.4);box-shadow:0 2px 6px rgba(120,80,30,.1)}.sfm-nb.red{border-left:5px solid #d9302a}
.sfm-nb b{display:block;margin-bottom:2px;font:600 16px var(--hz);color:#a3293a}
.sfm-nb p{margin:0;padding:7px 2px;border-bottom:1px solid rgba(90,58,24,.22);font:16px var(--hz)}.sfm-nb p:last-child{border-bottom:0}
.sfm-ex{padding:10px 14px;background:#fff3b0;box-shadow:0 3px 8px rgba(120,80,30,.2);transform:rotate(1deg);font:16px/1.7 var(--hz);color:#7a2418}.sfm-ex small{display:block;margin-top:4px;text-align:right;font-size:11px;color:#9a7a55}
.sfm-pr{display:flex;align-items:center;gap:8px}.sfm-pr button{flex:0 0 28px;height:28px;padding:0;border:0;border-radius:50%;background:#c8402a;color:#fff;font-size:12px}
.sfm-pr input{flex:1;min-width:0;height:24px;margin:0;background:transparent;-webkit-appearance:none;appearance:none;touch-action:none}
.sfm-pr input::-webkit-slider-runnable-track{height:3px;background:rgba(138,90,28,.3);border-radius:2px}.sfm-pr input::-webkit-slider-thumb{-webkit-appearance:none;width:14px;height:14px;margin-top:-5.5px;border-radius:50%;background:#c8402a;border:2px solid #fff}
.sfm-pr span{flex:0 0 auto;font-size:11px;color:#9a7a55;font-variant-numeric:tabular-nums}
.sfm-lpr{margin-bottom:4px;flex:0 0 auto}
.sfm-sub{flex:0 0 auto;min-height:40px;margin-bottom:6px;padding:6px 10px;border-radius:10px;background:rgba(138,90,28,.1);font-size:13px;line-height:1.6;color:#7a5a3a;text-align:center}
.sfm-lt{position:relative;flex:1 1 auto;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:0 4px 10px;background:repeating-linear-gradient(transparent 0 33px,rgba(138,90,28,.18) 33px 34px)}
.lp{margin:0 0 12px;padding:2px 6px;border-radius:8px;transition:background .3s}.lp.on{background:rgba(255,215,122,.4)}
.lp p{margin:0;font-family:var(--hl);font-size:var(--hls);line-height:34px;color:#33200f}.lp small{display:block;font-size:12px;line-height:1.6;color:#9a7a55}
.sfm-sg{display:flex;align-items:center;justify-content:flex-end;gap:10px;margin-top:6px;font:20px var(--hz);color:#a3293a}.sfm-sg i{width:28px;height:28px;border-radius:50%;background:#c8202b;color:#ffe29a;font:700 17px/28px var(--hz);text-align:center}
.sfm-end{display:flex;flex-direction:column;gap:12px;margin-top:20px;text-align:center}
.sfm-bar{position:relative;z-index:7;flex:0 0 auto;display:flex;gap:12px;align-items:flex-end;padding:6px 14px calc(10px + env(safe-area-inset-bottom))}
.sfm-av{flex:0 0 48px;height:48px;margin-bottom:6px;border-radius:50%;overflow:hidden;border:2px solid #d9a93a;background:#6a4a2a;color:#f3e6c8;font-size:20px;line-height:44px;text-align:center}.sfm-av img{width:100%;height:100%;object-fit:cover;display:block}
.sfm-bub{position:relative;flex:1;min-width:0;min-height:96px;padding:9px 14px 20px;border-radius:16px;background:#fffdf7;border:1.5px solid rgba(184,138,46,.45);box-shadow:0 3px 10px rgba(120,80,30,.18);color:#2b1a10}
.sfm-bub::before{content:"";position:absolute;left:-8px;bottom:18px;border:8px solid transparent;border-left:0;border-right-color:#fffdf7}
.sfm-bub .r1{display:flex;align-items:center;gap:8px;min-height:26px}.sfm-bub .r1 small{font-size:15px;color:#9a4a3a;font-family:"Iowan Old Style",Georgia,serif}
.sfm-bub .ctl{display:flex;align-items:center;gap:6px}.sfm-bub .ctl button{width:24px;height:24px;padding:0;border:1.5px solid #9a4a3a;border-radius:50%;background:transparent;color:#9a4a3a;font-size:10px;line-height:1}
.sfm-bub .ctl span{font:11.5px ui-monospace,Menlo,monospace;color:#a0937e}
.sfm-bub .nx{margin-left:auto;font-style:normal;font-size:13px;color:#b0955a}
.sfm-bub p.o{margin:4px 0 0;font:15.5px/1.6 "Iowan Old Style","Songti SC",Georgia,serif}
.sfm-bub p.t{margin:6px 0 0;font-size:13px;line-height:1.55;color:#8f7a62}
.sfm-bub input.pg{position:absolute;left:12px;right:12px;bottom:2px;width:auto;height:16px;margin:0;background:transparent;-webkit-appearance:none;appearance:none;touch-action:none}
.sfm-bub input.pg::-webkit-slider-runnable-track{height:3px;background:rgba(138,90,28,.25);border-radius:2px}.sfm-bub input.pg::-webkit-slider-thumb{-webkit-appearance:none;width:10px;height:10px;margin-top:-3.5px;border-radius:50%;background:#9a4a3a;border:0}
.sfm-sw{display:flex;gap:12px;overflow-x:auto;scroll-snap-type:x mandatory;padding:4px 20px 8px;margin:0 -20px;scrollbar-width:none}.sfm-sw::-webkit-scrollbar{display:none}
.sfm-sw img{flex:0 0 78%;max-width:340px;scroll-snap-align:center;border-radius:10px;box-shadow:0 6px 20px rgba(0,0,0,.35)}
@media (prefers-reduced-motion:reduce){.sfm-star{animation:none}}
`);
})(window.__SF);
