/* 肉牛ベンチマーク 成績表（J系）
   画面は data/farms.json の中身だけから描く。数字・農場名・区分名をこのファイルに書かない。
   手元用の1ファイル版（scripts/build_single.mjs）では window.BENCH_DATA に同じ JSON が入る。 */
(function () {
  'use strict';

  var view = document.getElementById('view');
  var tabs = { farm: document.getElementById('tab-farm'), office: document.getElementById('tab-office') };
  var DATA, FARMS, INDS;

  /* ---------- 共通 ---------- */
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function has(v) { return typeof v === 'number' && isFinite(v); }
  function fmt(v, ind) {
    return (ind.pct ? v * 100 : v).toLocaleString('ja-JP',
      { minimumFractionDigits: ind.dec, maximumFractionDigits: ind.dec });
  }
  function noteOf(farm, ind) { return farm['note' + ind.no]; }
  function groups() {
    return FARMS.reduce(function (a, f) { return a.indexOf(f.group) < 0 ? a.concat(f.group) : a; }, []);
  }
  function inGroup(g) { return FARMS.filter(function (f) { return f.group === g; }); }

  /* 農場名を画面に出すのはこの関数だけ（J-4。匿名化はここを差し替える） */
  function farmLabel(farm) { return farm.name; }

  /* 向きの一文。ラベルにだけ使い、並べ替え・色・判定には使わない */
  function dirText(ind) {
    if (ind.better === 'high') return '右へ行くほど良い';
    if (ind.better === 'low') return '左へ行くほど良い';
    return ind.dir_text || 'どちらが良いとは決めていません';
  }

  /* ---------- 帯 ---------- */
  /* ほかの農場は数値だけを受け取る。名前・コードはここまで来ない */
  function bandScale(values) {
    var lo = Math.min.apply(null, values), hi = Math.max.apply(null, values);
    var width = hi - lo;
    var pad = width === 0 ? (Math.abs(hi) * 0.1 || 1) * 0.18 : width * 0.18;
    var from = lo - pad, range = hi + pad - from;
    return { lo: lo, hi: hi, pos: function (v) { return (v - from) / range * 100; } };
  }
  function bandHtml(mine, others, ind) {
    var s = bandScale(others.concat(mine));
    var placed = [s.pos(mine)];
    var dots = others.map(function (v) {
      var p = s.pos(v);
      var near = placed.filter(function (q) { return Math.abs(q - p) < 3; }).length;
      placed.push(p);
      /* 値が重なる点は上へずらし、農場の数だけ点が見えるようにする */
      return '<div class="pt" style="left:' + p.toFixed(2) + '%;--lift:' + near * 17 + 'px" title="ほかの農場"></div>';
    }).join('');
    var ends = s.lo === s.hi
      ? '<span style="left:50%">' + fmt(s.lo, ind) + '</span>'
      : '<span style="left:' + s.pos(s.lo).toFixed(2) + '%">' + fmt(s.lo, ind) + '</span>'
        + '<span style="left:' + s.pos(s.hi).toFixed(2) + '%">' + fmt(s.hi, ind) + '</span>';
    return '<div class="band"><div class="track"><div class="rail"></div>'
      + '<div class="span" style="left:' + s.pos(s.lo).toFixed(2) + '%;width:' + (s.pos(s.hi) - s.pos(s.lo)).toFixed(2) + '%"></div>'
      + dots + '<div class="pt me" style="left:' + s.pos(mine).toFixed(2) + '%" title="あなたの農場"></div></div>'
      + '<div class="ends num">' + ends + '</div>'
      + '<div class="legend"><span><i class="key me"></i>あなたの農場</span>'
      + '<span><i class="key"></i>同じ区分のほかの農場（' + others.length + '）</span>'
      + '<span class="dir">' + esc(dirText(ind)) + '</span></div></div>';
  }

  /* ---------- 生産者向け ---------- */
  function drawChooser() {
    view.innerHTML = '<h2 class="lead">農場を選んでください</h2>' + groups().map(function (g) {
      return '<div class="choose-group">' + esc(g) + '</div><div class="choose">' + inGroup(g).map(function (f) {
        return '<button type="button" data-farm="' + esc(f.code) + '">' + esc(farmLabel(f)) + '</button>';
      }).join('') + '</div>';
    }).join('');
  }
  function cardHtml(farm, ind) {
    var mine = farm[ind.k], note = noteOf(farm, ind), body;
    var noteHtml = note ? '<div class="note">' + esc(note) + '</div>' : '';
    if (!has(mine)) {
      body = '<div class="na">' + esc(note || 'この指標の元になる数字がありません。') + '</div>';
    } else {
      var others = inGroup(farm.group).filter(function (o) { return o !== farm && has(o[ind.k]); })
        .map(function (o) { return o[ind.k]; });
      body = (others.length < 1
        ? '<div class="na">同じ区分で数字が出ている農場がほかにないため、並べられません。</div>'
        : bandHtml(mine, others, ind)) + noteHtml;
    }
    return '<section class="ind" data-ind="' + esc(ind.k) + '"><div class="ind-top"><span class="ind-no num">' + ind.no + '</span>'
      + '<h3>' + esc(ind.name) + '</h3>'
      + (has(mine)
        ? '<span class="val num">' + fmt(mine, ind) + '<span class="u">' + esc(ind.unit) + '</span></span>'
        : '<span class="val none">この期は出せません</span>')
      + '</div><div class="desc">' + esc(ind.desc) + '</div>' + body + '</section>';
  }
  function drawSheet(farm) {
    view.innerHTML = '<button type="button" class="back" data-farm="">農場を選び直す</button>'
      + '<div class="farmhead"><h2>' + esc(farmLabel(farm)) + '</h2><dl class="meta">'
      + '<div><dt>区分</dt><dd>' + esc(farm.group) + '</dd></div>'
      + '<div><dt>対象期間</dt><dd>' + esc(farm.period) + '</dd></div>'
      + (has(farm.head) ? '<div><dt>出荷頭数</dt><dd class="num">' + farm.head.toLocaleString('ja-JP') + '頭</dd></div>' : '')
      + '<div><dt>出所</dt><dd>' + esc(farm.src) + '</dd></div></dl>'
      + [farm.note_period, farm.note_head].filter(Boolean).map(function (n) {
        return '<div class="note">' + esc(n) + '</div>';
      }).join('') + '</div>'
      + INDS.map(function (i) { return cardHtml(farm, i); }).join('');
  }

  /* ---------- 事務局向け ---------- */
  function drawOffice() {
    var problems = check();
    var head = '<thead><tr><th class="namecol" scope="col">農場<small>対象期間</small></th><th scope="col">出荷頭数<small>頭</small></th>'
      + INDS.map(function (i) {
        return '<th scope="col">' + i.no + ' ' + esc(i.name) + '<small>' + esc(i.unit) + '</small></th>';
      }).join('') + '</tr></thead>';
    var body = groups().map(function (g) {
      var rows = inGroup(g);
      return '<tr class="grp"><th colspan="' + (INDS.length + 2) + '"><span>' + esc(g) + '（' + rows.length + '）</span></th></tr>'
        + rows.map(function (f) {
          return '<tr data-code="' + esc(f.code) + '"><th class="namecol" scope="row">' + esc(farmLabel(f)) + '<small>' + esc(f.period) + '</small></th>'
            + '<td class="num">' + (has(f.head) ? f.head.toLocaleString('ja-JP') : '—') + '</td>'
            + INDS.map(function (i) {
              var note = noteOf(f, i);
              return '<td data-ind="' + esc(i.k) + '" class="num' + (has(f[i.k]) ? '' : ' dash') + '">'
                + (has(f[i.k]) ? fmt(f[i.k], i) : '—')
                + (note ? '<span class="flag" title="' + esc(note) + '">▲</span>' : '') + '</td>';
            }).join('') + '</tr>';
        }).join('');
    }).join('');
    var notes = [];
    FARMS.forEach(function (f) {
      [['対象期間', f.note_period], ['農場全体', f.note_head]].forEach(function (n) {
        if (n[1]) notes.push([farmLabel(f) + '／' + n[0], n[1]]);
      });
      INDS.forEach(function (i) {
        if (noteOf(f, i)) notes.push([farmLabel(f) + '／' + i.no + ' ' + i.name, noteOf(f, i)]);
      });
    });
    view.innerHTML = (problems.length
      ? '<div class="error" role="alert">farms.json に直すところがあります<ul>' + problems.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul></div>' : '')
      + '<h2 class="lead">全農場 × ' + INDS.length + '指標</h2>'
      + '<div class="desc">対象期間は農場ごとに違います。— は数字を出せない指標、▲ は注記つきです（カーソルを合わせるか、下の一覧で読めます）。</div>'
      + '<div class="tablewrap" tabindex="0" aria-label="全農場の指標一覧"><table>' + head + '<tbody>' + body + '</tbody></table></div>'
      + '<h2 class="sec">注記</h2><ul class="notes">'
      + notes.map(function (n) { return '<li><b>' + esc(n[0]) + '</b>' + esc(n[1]) + '</li>'; }).join('') + '</ul>';
  }

  /* 手で差し替えたときの書き間違いを事務局の画面で知らせる。値は直さない */
  function check() {
    var out = [], seen = {};
    INDS.forEach(function (i) {
      if (['high', 'low', 'balance'].indexOf(i.better) < 0) out.push('指標' + i.no + ' ' + i.name + '：better は high / low / balance のどれかにしてください');
    });
    FARMS.forEach(function (f) {
      var who = f.name || f.code || '名前のない農場';
      ['code', 'name', 'group', 'src', 'period'].forEach(function (k) { if (!f[k]) out.push(who + '：' + k + ' がありません'); });
      if (seen[f.code]) out.push(who + '：code が ' + seen[f.code] + ' と重複しています');
      seen[f.code] = who;
      INDS.forEach(function (i) {
        if (f[i.k] !== null && !has(f[i.k])) out.push(who + '：' + i.k + ' は数字か null にしてください');
      });
      if (has(f.i3) && has(f.i4) && has(f.i5) && Math.abs(f.i3 / f.i4 - f.i5) > 0.00051) {
        out.push(who + '：i5 が i3 ÷ i4 と合いません');
      }
    });
    return out;
  }

  /* ---------- 画面の切り替え：表示していない側は DOM に残さない ---------- */
  function route() {
    var h = decodeURIComponent(location.hash.slice(1));
    var office = h === 'office';
    tabs.farm.setAttribute('aria-selected', String(!office));
    tabs.office.setAttribute('aria-selected', String(office));
    view.setAttribute('aria-labelledby', office ? 'tab-office' : 'tab-farm');
    document.body.classList.toggle('wide', office);
    if (office) return drawOffice();
    var farm = FARMS.filter(function (f) { return f.code === h; })[0];
    if (farm) drawSheet(farm); else drawChooser();
  }
  function go(h) {
    if (location.hash.slice(1) === h) return;
    location.hash = h;
    window.scrollTo(0, 0);
  }

  function start(data) {
    DATA = data; FARMS = data.farms; INDS = data.indicators;
    var m = data.meta, ym = String(m.asof || '').split('-');
    document.title = m.title;
    document.getElementById('title').textContent = m.title;
    document.getElementById('status').textContent = m.status;
    /* 既定文は index.html にある。meta.policy があるときだけ差し替える */
    if (m.policy) document.getElementById('policy').textContent = m.policy;
    document.getElementById('sub').textContent = m.edition + '　' + FARMS.length + '区分'
      + (ym.length > 1 ? '　' + ym[0] + '年' + Number(ym[1]) + '月' : '');
    tabs.farm.addEventListener('click', function () { go(''); });
    tabs.office.addEventListener('click', function () { go('office'); });
    view.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-farm]');
      if (b) go(b.getAttribute('data-farm'));
    });
    window.addEventListener('hashchange', route);
    route();
  }

  if (window.BENCH_DATA) {
    var d = window.BENCH_DATA;
    delete window.BENCH_DATA;
    start(d);
  } else {
    fetch('data/farms.json', { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(start).catch(function (e) {
      view.innerHTML = '<div class="error" role="alert">data/farms.json を読み込めませんでした（' + esc(e.message) + '）。</div>';
    });
  }
})();
