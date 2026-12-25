(function () {
  // Если внутри чужого плеера не загрузилась хоть одна вложенная страница, webOS закрывает весь экран табличкой
  // (у Kodik это ls.kodikres.com с негодным сертификатом). Просим сообщать об ошибке событием, без таблички.
  // Проверка сертификатов остаётся: негодная страница всё равно не загружается.
  try { (window.webOSSystem || window.PalmSystem).setLoadErrorPolicy('event'); } catch (e) {}

  var SECTIONS = [['Новое', ''], ['Популярное', null, Site.popular, 'popular'], ['Случайное', null, Site.random], ['Онгоинги', 'ongoing/'], ['Сериалы', 'tv-serialy/'], ['Завершённые', 'full_tv/'], ['OVA', 'ova/'], ['Фильмы', 'anime-films/']];

  var LOST = 'Сайт завершил сессию, войди заново.';

  // history: {id: {title..., group, episode, pos, dur, at}}, positions: {"id|серия": [pos, dur]}
  function remember(t, group, ep, pos, dur) {
    var hist = Site.load('watch', {}), old = hist[t.id] || {};
    // У Kodik одна кнопка на все серии: номер серии, выбранной раньше в другом плеере, не затираем.
    var last = ep.name === 'Все серии' ? old.last || (old.episode !== ep.name && old.episode) || '' : ep.name;
    hist[t.id] = { id: t.id, url: t.url, title: t.title, original: t.original, count: t.count, poster: t.poster, group: group.name, episode: ep.name, last: last, at: Date.now() };
    var ids = Object.keys(hist).sort(function (a, b) { return hist[b].at - hist[a].at; });
    ids.slice(60).forEach(function (i) { delete hist[i]; });
    Site.save('watch', hist);
    if (dur) {
      var p = Site.load('pos', {}), key = t.id + '|' + ep.name, before = watched(p[key]), num = epNo(group, ep);
      if (!before && pos / dur > 0.9) Shiki.watched(t, Number(num));
      p[key] = [Math.floor(pos), Math.floor(dur)]; Site.save('pos', p); paintSeen(t.id);
    }
  }
  function epNo(group, ep) { return Number((ep.name.match(/^(\d+)\s*сери/) || [])[1] || (group.episodes.length === 1 && ep.name !== 'Все серии' ? 1 : 0)); }
  function position(id, ep) { return Site.load('pos', {})[id + '|' + ep.name] || null; }
  function watched(p) { return !!p && p[0] / p[1] > 0.9; }

  // Сколько серий досмотрено: {id тайтла: число}
  var ICONS = {
    film: '<rect x="3" y="4.5" width="18" height="15" rx="2"/><path d="M8 4.5v15M16 4.5v15M3 9.5h5M3 14.5h5M16 9.5h5M16 14.5h5"/>',
    eye: '<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    mark: '<path fill="currentColor" d="M6.5 3h11v18L12 16.5 6.5 21z"/>',
    done: '<path d="M4.5 12.5 10 18 20 6.5"/>'
  };
  function icon(name) {
    var s = h('span', { class: 'ico' });
    s.innerHTML = '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' + ICONS[name] + '</svg>';
    return s;
  }
  var seenCount = null;
  function countSeen() {
    var p = Site.load('pos', {}), out = {};
    Object.keys(p).forEach(function (k) {
      var cut = k.indexOf('|');
      if (k.slice(cut + 1) !== 'Все серии' && watched(p[k])) out[k.slice(0, cut)] = (out[k.slice(0, cut)] || 0) + 1;
    });
    return out;
  }
  function progress(item) {
    if (!seenCount) seenCount = countSeen();
    var n = seenCount[item.id] || 0, m = (item.count || '').match(/из\s*(\d+)/), total = m ? Number(m[1]) : 0;
    var rate = Shiki.find(item); // если тайтл есть в списке Shikimori, верим ему
    if (rate) { total = rate.total || total; n = rate.status === 'completed' ? total || rate.episodes || 1 : rate.episodes; }
    return { n: n, total: total, all: n > 0 && ((total > 0 && n >= total) || !!(rate && rate.status === 'completed')) };
  }
  function fillSeen(box, item) {
    var p = progress(item), n = p.n, total = p.total, all = p.all;
    box.textContent = ''; box.hidden = !n;
    if (!n) return;
    box.classList.toggle('all', all);
    box.appendChild(icon(all ? 'done' : 'eye'));
    box.appendChild(h('span', { text: total ? Math.min(n, total) + ' из ' + total : String(n) }));
  }
  // Обновляет глазики на уже показанных карточках, когда досмотрена серия.
  function paintSeen(id) {
    var now = countSeen();
    if (seenCount && seenCount[id] === now[id]) return;
    seenCount = now;
    [].forEach.call(document.querySelectorAll('.seen-n[data-of="' + id + '"]'), function (b) { fillSeen(b, b.item); });
  }
  Shiki.onChange(function () {
    [].forEach.call(document.querySelectorAll('.seen-n'), function (b) { fillSeen(b, b.item); });
    [].forEach.call(document.querySelectorAll('.count'), fillCount);
    [].forEach.call(document.querySelectorAll('.avgs'), fillAvg);
    [].forEach.call(document.querySelectorAll('.card'), function (c) { if (c.sift && c !== document.activeElement) c.sift(); });
    [].forEach.call(document.querySelectorAll('.who'), paintWho);
  });
  // Что прятать в разделах: настройки «Вид».
  function notPlanned(item) { return Site.load('onlyPlan', false) && Shiki.linked() && !planned(item); }
  function hiding(item) { return notPlanned(item) || (Site.load('hideOut', false) && finished(item)) || (Site.load('hideSeen', false) && progress(item).all); }
  function hidingSeen(item) { return notPlanned(item) || Site.load('hideSeen', false) && progress(item).all; }

  // Тайтлы со статусом «смотрю», у которых на сайте вышло больше серий, чем просмотрено.
  function unseen() {
    if (!Shiki.linked()) return [];
    var ids = {};
    return Site.load('ongoing', { items: [] }).items.concat(Site.load('list:', { items: [] }).items).filter(function (it) {
      var m = (it.count || '').match(/(\d+)\s*из/), x;
      if (!m || ids[it.id]) return false;
      ids[it.id] = 1; x = Shiki.find(it);
      return !!x && x.status === 'watching' && Number(m[1]) > x.episodes;
    });
  }
  function paintWho(b) {
    var n = unseen().length;
    b.textContent = ''; b.appendChild(h('span', { class: 'nick', text: Site.user() || '' }));
    if (n) b.appendChild(h('i', { class: 'pill', 'aria-label': 'Есть новые серии', text: String(n) }));
  }

  // «12 из 12» и подобное: вышло всё. Число без «из» ничего не обещает, такое не отмечаем.
  function finished(item) { if (item.full) return true; var m = (item.count || '').match(/(\d+)\s*из\s*(\d+)/); return !!m && Number(m[2]) > 0 && Number(m[1]) >= Number(m[2]); }
  function planned(item) { return (Shiki.find(item) || {}).status === 'planned'; }
  function countBadge(item) { var b = h('div', { class: 'badge count' }); b.item = item; fillCount(b); return b; }
  function fillCount(b) {
    var item = b.item, ico = icon('film'), out = finished(item), plan = planned(item);
    b.textContent = ''; b.hidden = !item.count && !plan;
    if (out) { var dot = h('i', { class: 'out', 'aria-label': 'Все серии вышли' }); dot.innerHTML = '<svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="#10301c" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 6.4 5 8.8 9.5 3.6"/></svg>'; ico.appendChild(dot); }
    if (plan) { var tag = icon('mark'); tag.className = 'plan'; tag.setAttribute('aria-label', 'В планах на Shikimori'); ico.appendChild(tag); }
    b.appendChild(ico); if (item.count) b.appendChild(h('span', { text: item.count }));
  }

  // Метки на постере: сколько вышло и сколько просмотрено.
  function badges(item) {
    var seen = h('div', { class: 'badge seen-n', 'data-of': item.id });
    seen.item = item;
    fillSeen(seen, item);
    return h('div', { class: 'badges' }, countBadge(item), seen);
  }

  // Оценки на карточке: сверху AnimeJoy, под ней Shikimori. Точная оценка AnimeJoy известна, только если тайтл открывали.
  var LOGO = { joy: 'largeIcon.png', shiki: 'https://img.shikiimg.com/static/favicons/ms-icon-144x144.png' }, joyAvg = null;
  function exact(id) { if (!joyAvg) joyAvg = Site.load('joyAvg', {}); return joyAvg[id] || 0; }
  function learn(t) {
    var v = parseFloat(String(t.rating.avg).replace(',', '.')) || 0;
    if (!v || exact(t.id) === v) return;
    joyAvg[t.id] = v; var ids = Object.keys(joyAvg); if (ids.length > 1000) delete joyAvg[ids[0]];
    Site.save('joyAvg', joyAvg); paintAvg(t.id);
  }
  function fillAvg(box) {
    var it = box.item;
    box.textContent = ''; box.classList.toggle('lift', (it.count || '').length > 8); // «110 из 120» занимает всю строку
    [['joy', exact(it.id) || it.rate], ['shiki', Shiki.avg(it)]].forEach(function (x) {
      if (!x[1]) return;
      box.appendChild(h('div', { class: 'badge avg by-' + x[0] }, h('span', { class: 'site' }, h('img', { src: LOGO[x[0]], alt: '', on: { error: function () { this.replaceWith(h('b', { text: 'S' })); } } }), h('i', { text: '★' })), h('span', { text: String(x[1]) })));
    });
  }
  function paintAvg(id) { [].forEach.call(document.querySelectorAll('.avgs[data-of="' + id + '"]'), fillAvg); }
  // Оценку Shikimori спрашиваем только для карточек, которые попали на экран.
  var eyes = window.IntersectionObserver ? new IntersectionObserver(function (l) {
    l.forEach(function (e) { if (e.isIntersecting) { eyes.unobserve(e.target); if (Shiki.linked()) Shiki.want(e.target.item, paintAvg); } });
  }) : null;
  function averagesOf(item) { var b = h('div', { class: 'avgs', 'data-of': item.id }); b.item = item; fillAvg(b); return b; }

  function card(item, sub) {
    var img = h('img', { src: item.poster, alt: '', loading: 'lazy', on: { error: function () { this.style.visibility = 'hidden'; } } });
    var el = h('button', { class: 'card f', on: { click: function () { openTitle(item); } } },
      h('div', { class: 'poster' }, img, averagesOf(item), badges(item)),
      h('div', { class: 'c-title', text: item.title }), h('div', { class: 'c-sub', text: sub || item.original }));
    if (eyes) { el.item = item; eyes.observe(el); }
    return el;
  }

  // Сетка с подгрузкой страниц. С cacheKey сначала показывает сохранённое, а свежее подмешивает фоном.
  var CACHE_MAX = 60, STALE = 5 * 60 * 1000;
  function feed(grid, status, fetchPage, emptyText, cacheKey, onSync, hide) {
    var cached = cacheKey ? Site.load(cacheKey, null) : null;
    var order = cached ? cached.items : [], fresh = [], nodes = {};
    var budget = 0, reveal = false, page = 0, busy = false, more = true, dead = false, at = cached ? cached.at : 0;

    function same(a, b) { return a.title === b.title && a.count === b.count && a.rate === b.rate && a.poster === b.poster && a.url === b.url; }
    // Приводит карточки на экране к списку order, не трогая лишнего и не теряя фокус.
    function draw() {
      var focused = grid.contains(document.activeElement) ? document.activeElement.dataset.id : null, moved = false;
      order.forEach(function (it, i) {
        var n = nodes[it.id];
        if (!n || !same(n.item, it)) {
          var el = card(it); el.dataset.id = it.id;
          if (hide) { el.sift = sift.bind(null, el, it); el.sift(); }
          if (n) n.el.remove();
          n = nodes[it.id] = { item: it, el: el };
        }
        if (grid.children[i] !== n.el) { grid.insertBefore(n.el, grid.children[i] || null); moved = true; }
      });
      if (moved && focused && nodes[focused] && document.activeElement !== nodes[focused].el) Nav.focus(nodes[focused].el);
    }
    function sift(el, it) { el.hidden = !reveal && !!hide(it); }
    function shown() { return [].filter.call(grid.children, function (c) { return !c.hidden; }); }
    function merge(items) {
      var ids = {};
      fresh.forEach(function (x) { ids[x.id] = 1; });
      var added = items.filter(function (x) { return !ids[x.id] && (ids[x.id] = 1); });
      fresh = fresh.concat(added);
      order = fresh.concat(order.filter(function (x) { return !ids[x.id]; }));
      draw();
      return added.length;
    }
    function sync(on) { if (onSync) onSync(on); }
    // Когда многое скрыто, за один заход просматриваем не больше шести страниц, дальше по кнопке.
    function next() { if (!busy) { budget = 6; pull(); } }
    // Внизу списка пишем, сколько спрятали настройки «Вид», иначе короткий список выглядит как ошибка.
    function tell(few) {
      var off = grid.children.length - few;
      status.textContent = !order.length ? emptyText : off && (!more || few < 18) ? (few ? 'Ещё ' + off + ' скрыто' : 'Здесь всё скрыто') + ' настройками вида. ' : '';
      if (order.length && off && (!more || few < 18)) status.appendChild(h('button', { class: 'btn f', text: 'Показать', on: { click: function () {
        var first = [].filter.call(grid.children, function (c) { return c.hidden; })[0];
        reveal = true; [].forEach.call(grid.children, function (c) { if (c.sift) c.sift(); });
        tell(shown().length); Nav.focus(first);
      } } }));
    }
    function pull() {
      if (busy || !more || dead) return;
      var background = page === 0 && order.length > 0;
      busy = true;
      if (background) sync(true); else spin(status);
      fetchPage(page + 1).then(function (r) {
        if (dead) return;
        page++; busy = false; sync(false);
        var added = merge(r.items);
        more = r.more && (added > 0 || page === 1);
        if (page === 1) at = Date.now();
        if (cacheKey) Site.save(cacheKey, { at: at, items: order.slice(0, CACHE_MAX) });
        var few = shown().length;
        tell(few);
        if (more && few < 18) {
          if (--budget > 0) pull();
          else status.appendChild(h('button', { class: 'btn f', text: 'Искать дальше', on: { click: next } }));
        }
      }).catch(function (e) {
        if (dead) return;
        busy = false; sync(false);
        if (background) { toast('Не удалось обновить: ' + e.message); return; }
        status.textContent = '';
        status.appendChild(h('span', { text: e.message + '. ' }));
        status.appendChild(h('button', { class: 'btn f', text: 'Повторить', on: { click: next } }));
      });
    }
    grid.addEventListener('focusin', function (e) {
      if (dead) return;
      var l = shown(), i = l.indexOf(e.target);
      if (i >= l.length - 12) next();
    });
    draw();
    next();
    return {
      stop: function () { dead = true; sync(false); }, next: next,
      sift: function () { var n = shown().length; [].forEach.call(grid.children, function (c) { if (c.sift) c.sift(); }); var now = shown().length; if (now < n && now < 18 && more) next(); else if (now !== n && !busy) tell(now); },
      refresh: function () { if (!busy && Date.now() - at > STALE) { page = 0; fresh = []; more = true; next(); } }
    };
  }

  function home() {
    var grid = h('div', { class: 'grid' }), status = h('div', { class: 'status' }), cur = null, active = null;
    var who = h('button', { class: 'btn who f', on: { click: account } });
    var sync = h('i', { class: 'spinner sync', 'aria-label': 'Обновляю список' });
    var find = h('button', { class: 'btn icon f', 'aria-label': 'Поиск', on: { click: searchScreen } });
    find.innerHTML = '<svg viewBox="0 0 24 24" width="36" height="36" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></svg>';
    var gear = h('button', { class: 'btn icon f', 'aria-label': 'Настройки', on: { click: settings } });
    gear.innerHTML = '<svg viewBox="0 0 24 24" width="38" height="38" fill="currentColor" fill-rule="evenodd" stroke="currentColor" stroke-width="1" stroke-linejoin="round"><path d="M10.02 4.35L10.19 1.76L13.81 1.76L13.98 4.35A7.9 7.9 0 0 1 16.01 5.19L16.01 5.19L17.97 3.48L20.52 6.03L18.81 7.99A7.9 7.9 0 0 1 19.65 10.02L19.65 10.02L22.24 10.19L22.24 13.81L19.65 13.98A7.9 7.9 0 0 1 18.81 16.01L18.81 16.01L20.52 17.97L17.97 20.52L16.01 18.81A7.9 7.9 0 0 1 13.98 19.65L13.98 19.65L13.81 22.24L10.19 22.24L10.02 19.65A7.9 7.9 0 0 1 7.99 18.81L7.99 18.81L6.03 20.52L3.48 17.97L5.19 16.01A7.9 7.9 0 0 1 4.35 13.98L4.35 13.98L1.76 13.81L1.76 10.19L4.35 10.02A7.9 7.9 0 0 1 5.19 7.99L5.19 7.99L3.48 6.03L6.03 3.48L7.99 5.19A7.9 7.9 0 0 1 10.02 4.35ZM8.0 12a4.0 4.0 0 1 0 8.0 0a4.0 4.0 0 1 0 -8.0 0Z"/></svg>';
    var tabs = h('nav', { class: 'tabs' });
    function select(btn, start) {
      if (active) active.classList.remove('on');
      active = btn; btn.classList.add('on');
      if (cur) cur.stop();
      grid.textContent = ''; status.textContent = '';
      cur = start();
    }
    function continued() {
      var w = Site.load('watch', {});
      var list = Object.keys(w).map(function (k) { return w[k]; }).sort(function (a, b) { return b.at - a.at; });
      list.forEach(function (it) { grid.appendChild(card(it, it.episode + ' · ' + it.group)); });
      status.textContent = list.length ? '' : 'Здесь появится то, что ты начал смотреть.';
      return { stop: function () {}, next: function () {}, sift: function () {}, refresh: function () {} };
    }
    SECTIONS.forEach(function (s, i) {
      var b = h('button', { class: 'tab f', text: s[0], 'data-first': i === 0, 'data-block': 'end', on: { click: function () { select(b, function () {
        return feed(grid, status, s[2] || function (p) { return Site.catalog(s[1], p); }, 'Пусто', s[2] ? s[3] : 'list:' + s[1], function (on) { sync.classList.toggle('on', on); }, s[1] === 'full_tv/' ? hidingSeen : hiding);
      }); } } });
      tabs.appendChild(b);
    });
    var bc = h('button', { class: 'tab f', text: 'Продолжить', 'data-block': 'end', on: { click: function () { select(bc, continued); } } });
    tabs.insertBefore(bc, tabs.children[1]);
    var el = h('section', { class: 'screen' },
      h('header', {}, h('img', { class: 'mark', src: 'largeIcon.png', alt: 'AnimeJoy' }), tabs,
        h('div', { class: 'right' }, sync, find, who, gear)), grid, status);
    el.addEventListener('scroll', function () { if (cur && el.scrollTop + el.clientHeight > el.scrollHeight - 900) cur.next(); });
    function show() {
      if (!Site.user()) return gate(LOST);
      paintWho(who);
      Shiki.sync().catch(function () {});
      if (Shiki.linked()) Site.ongoing().then(function () { paintWho(who); }).catch(function () {});
      if (active === bc) select(bc, continued); else if (cur) { cur.sift(); cur.refresh(); }
    }
    document.addEventListener('visibilitychange', function () { if (!document.hidden && Nav.top() === screen) show(); });
    var screen = { el: el, show: show, close: function () { if (cur) cur.stop(); } };
    show();
    Nav.reset(screen);
    tabs.children[0].click();
  }

  function searchScreen() {
    var grid = h('div', { class: 'grid' }), status = h('div', { class: 'status' }), cur = null;
    var input = h('input', { class: 'field f', type: 'text', placeholder: 'Название аниме', 'data-first': true, 'data-block': 'end' });
    function run() {
      var q = input.value.trim();
      if (!q) return Nav.focus(input); // открывает клавиатуру
      if (q.length < 3) { status.textContent = 'Введи хотя бы три буквы.'; return; }
      input.blur();
      if (cur) cur.stop();
      grid.textContent = ''; genres.hidden = true;
      cur = feed(grid, status, function (p) { return Site.search(q, p); }, 'Ничего не нашлось. Попробуй короче или на ромадзи.');
      Nav.focus(go);
    }
    var go = h('button', { class: 'btn f', text: 'Найти', 'data-first': true, 'data-block': 'end', on: { click: run } });
    input.addEventListener('keydown', function (e) { if (e.keyCode === 13) run(); });
    // Жанры видны, пока ничего не ищем: сначала сохранённые, потом свежие с сайта.
    var chips = h('div', { class: 'chips' }), wait = h('div', { class: 'status' }), genres = h('div', { class: 'genres' }, h('h2', { text: 'Жанры' }), chips, wait), shown = '';
    function paint(l) {
      if (JSON.stringify(l) === shown) return;
      shown = JSON.stringify(l);
      var at = [].indexOf.call(chips.children, document.activeElement);
      chips.textContent = '';
      l.forEach(function (g) { chips.appendChild(h('button', { class: 'chip f', text: g.name, on: { click: function () { listScreen(g.name, g.to); } } })); });
      if (at >= 0 && chips.children.length) Nav.focus(chips.children[Math.min(at, chips.children.length - 1)], true);
    }
    input.addEventListener('input', function () { if (!input.value) { genres.hidden = false; grid.textContent = ''; status.textContent = ''; if (cur) cur.stop(); cur = null; } });
    Nav.push({ el: h('section', { class: 'screen' }, h('header', {}, h('h1', { text: 'Поиск' }), input, go), genres, grid, status) });
    var old = Site.load('genres', []);
    if (old.length) paint(old); else spin(wait);
    Site.genres().then(function (l) {
      wait.textContent = l.length || old.length ? '' : 'Жанры на сайте не нашлись.';
      if (l.length) { Site.save('genres', l); paint(l); }
    }).catch(function (e) { wait.textContent = old.length ? '' : 'Жанры не загрузились: ' + e.message; });
  }

  function settings() {
    var scenes = h('div', { class: 'chips' });
    Waves.list.forEach(function (x) {
      var b = h('button', { class: 'chip f' + (x[0] === Waves.current() ? ' on' : ''), text: x[1], on: { click: function () {
        Waves.set(x[0]); [].forEach.call(scenes.children, function (c) { c.classList.toggle('on', c === b); });
      } } });
      scenes.appendChild(b);
    });
    // Кэш: сохранённые списки. Вход, просмотренное и привязка Shikimori сюда не входят и при сбросе остаются.
    function cacheKeys() { return Object.keys(localStorage).filter(function (k) { return /^list:/.test(k) || k === 'popular' || k === 'pages' || k === 'genres' || k === 'ongoing' || k === 'shikiAvg' || k === 'shikiRates'; }); }
    var size = h('p', {});
    function weigh() {
      var n = cacheKeys().reduce(function (s, k) { return s + (k.length + localStorage.getItem(k).length) * 2; }, 0) / 1048576;
      size.textContent = 'Кэш приложения: ' + n.toFixed(2).replace('.', ',') + ' МБ';
    }
    weigh();
    var drop = h('button', { class: 'btn f', text: 'Сбросить кэш', on: { click: function () { cacheKeys().forEach(function (k) { localStorage.removeItem(k); }); weigh(); toast('Кэш сброшен'); Shiki.sync(true).then(weigh, weigh); } } });
    function toggle(name, key) {
      var b = h('button', { class: 'btn f', on: { click: function () { Site.save(key, !Site.load(key, false)); say(); } } });
      function say() { b.textContent = name + ': ' + (Site.load(key, false) ? 'да' : 'нет'); }
      say(); return b;
    }
    var bar = h('nav', { class: 'tabs' }), body = h('div', { class: 'form' });
    [['Фон', [scenes]],
      ['Вид', [toggle('Скрывать полностью вышедшие', 'hideOut'), toggle('Скрывать просмотренные', 'hideSeen'), Shiki.linked() ? toggle('Показывать только закладки', 'onlyPlan') : null,  h('p', { class: 'dim', text: 'Закладки: то, что на Shikimori «в планах». Действует в разделах, жанрах и списках. В поиске и «Продолжить» видно всё. В «Завершённых» вышедшие не скрываются.' })]],
      ['Память', [size, drop, h('p', { class: 'dim', text: 'Вход и просмотренные серии останутся.' })]]].forEach(function (t, i) {
      var b = h('button', { class: 'tab f', text: t[0], 'data-first': i === 0, on: { click: function () {
        [].forEach.call(bar.children, function (c) { c.classList.toggle('on', c === b); });
        body.textContent = ''; t[1].forEach(function (x) { if (x) body.appendChild(x); });
      } } });
      bar.appendChild(b);
    });
    bar.children[0].click();
    Nav.push({ el: h('section', { class: 'screen center' }, h('div', { class: 'form' }, h('h1', { text: 'Настройки' }), bar, body)) });
  }

  function account() {
    var box = h('div', { class: 'form' });
    var out = h('button', { class: 'btn f', text: 'Выйти', on: { click: function () { Site.logout(); gate('Ты вышел из аккаунта.'); } } });
    Nav.push({ el: h('section', { class: 'screen center' }, h('div', { class: 'form' }, h('h1', { text: 'Аккаунт' }), h('p', { text: 'Ты вошёл как ' + Site.user() }), out, h('h1', { class: 'h-shiki', text: 'Shikimori' }), box)) });
    paint();
    function paint() {
      box.textContent = '';
      if (!Shiki.linked()) return box.appendChild(h('p', { class: 'dim', text: 'Не привязан. На Маке, в папке animejoy-tv, запусти: bash install.sh --shikimori' }));
      var news = unseen();
      if (news.length) box.appendChild(h('button', { class: 'btn f', text: 'Новые серии: ' + news.length, on: { click: function () {
        var grid = h('div', { class: 'grid' }); unseen().forEach(function (it) { grid.appendChild(card(it)); });
        Nav.push({ el: h('section', { class: 'screen' }, h('header', {}, h('h1', { text: 'Новые серии' })), grid) });
      } } }));
      var wait = Shiki.waiting();
      box.appendChild(h('p', { text: 'Привязан: ' + Shiki.user() + '. В списке ' + Shiki.count() + (wait ? ', ждут отправки: ' + wait : '') }));
      var go = h('button', { class: 'btn f', text: 'Синхронизировать', on: { click: function () {
        go.textContent = 'Синхронизирую…';
        Shiki.sync(true).then(function () { toast('Список обновлён'); paint(); }, function (e) { toast(e.message, 8000); paint(); }).then(function () { if (document.activeElement === document.body) Nav.focus(box.querySelector('.f')); });
      } } });
      box.appendChild(go);
      box.appendChild(h('button', { class: 'btn f', text: 'Отвязать', on: { click: function () { Shiki.unlink(); paint(); Nav.focus(out); } } }));
    }
  }

  // Без входа на сайт дальше этого экрана не пускаем.
  function gate(why) {
    var name = h('input', { class: 'field f', type: 'text', placeholder: 'Логин', autocomplete: 'off', 'data-first': true });
    var pass = h('input', { class: 'field f', type: 'password', placeholder: 'Пароль', autocomplete: 'off' });
    var msg = h('p', { class: 'msg', text: why || '' });
    var EYE = '<svg viewBox="0 0 24 24" width="36" height="36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>';
    var eye = h('button', { class: 'eye f', on: {
      mousedown: function (e) { e.preventDefault(); }, // фокус остаётся в поле, клавиатура не прячется
      click: function () { reveal(pass.type === 'password'); }
    } });
    function reveal(on) {
      pass.type = on ? 'text' : 'password';
      eye.innerHTML = EYE + (on ? '<path d="M4 20 20 4"/>' : '') + '</svg>';
      eye.setAttribute('aria-label', on ? 'Скрыть пароль' : 'Показать пароль');
    }
    reveal(false);
    var btn = h('button', { class: 'btn f', text: 'Войти', disabled: true, on: { click: submit } });
    var busy = false;
    function ready() { btn.disabled = busy || !pass.value; }
    pass.addEventListener('input', ready);
    function submit() {
      if (busy) return;
      if (!name.value.trim() || !pass.value) { msg.textContent = 'Нужны и логин, и пароль.'; return; }
      msg.textContent = 'Вхожу…'; busy = true;
      Site.login(name.value.trim(), pass.value).then(function () { home(); toast('Вход выполнен'); })
        .catch(function (e) { busy = false; ready(); msg.textContent = e.message; Nav.focus(pass); });
      pass.value = ''; reveal(false); ready();
    }
    name.addEventListener('keydown', function (e) { if (e.keyCode === 13) { e.preventDefault(); Nav.focus(pass); } });
    pass.addEventListener('keydown', function (e) { if (e.keyCode === 13) { e.preventDefault(); submit(); } });
    Nav.reset({ el: h('section', { class: 'screen center' }, h('div', { class: 'form' }, h('h1', { text: 'Вход на AnimeJoy' }), name, h('div', { class: 'pass' }, pass, eye), btn, msg,
      h('p', { class: 'dim', text: 'Пароль уходит только на сайт и не сохраняется. На телевизоре остаются куки сессии.' }))) });
  }

  function listScreen(name, to) {
    var grid = h('div', { class: 'grid' }), status = h('div', { class: 'status' }), cur;
    Nav.push({ el: h('section', { class: 'screen' }, h('header', {}, h('h1', { text: name })), grid, status), show: function () { if (!Site.user()) gate(LOST); }, close: function () { cur.stop(); } });
    cur = feed(grid, status, function (p) {
      return Site.list(to, p).then(function (r) {
        // Экран пустой до первого ответа: выделяем первую карточку, как только появится.
        setTimeout(function () { if (document.activeElement === document.body && grid.firstChild && grid.offsetParent) Nav.focus(grid.firstChild, true); }, 0);
        return r;
      });
    }, 'На сайте ничего не нашлось.', null, null, hiding);
  }

  function web(name, url) {
    return h('button', { class: 'btn f', text: name, on: { click: function () { Site.openBrowser(url).catch(function (e) { toast('Браузер не открылся: ' + e.message); }); } } });
  }

  function pickShiki(t) {
    var list = h('div', { class: 'form wide' }), status = h('div', { class: 'status' });
    var input = h('input', { class: 'field f', type: 'text', placeholder: 'Название', 'data-block': 'end' }); input.value = t.original || t.title;
    function choose(id) { Shiki.choose(t, id).catch(function (e) { toast(e.message, 6000); }).then(function () {}); Nav.back(); }
    function run() {
      input.blur(); list.textContent = ''; spin(status);
      Shiki.search(input.value.trim()).then(function (l) {
        status.textContent = l.length ? '' : 'Ничего не нашлось, попробуй короче.';
        l.forEach(function (a) { list.appendChild(h('button', { class: 'btn f row', text: (a.russian || a.name) + ' · ' + a.name + (a.episodes ? ' · серий: ' + a.episodes : '') + (a.aired_on ? ' · ' + a.aired_on.slice(0, 4) : ''), on: { click: function () { choose(a.id); } } })); });
        list.appendChild(h('button', { class: 'btn f row', text: 'Этого тайтла на Shikimori нет', on: { click: function () { choose(0); } } }));
        Nav.focus(list.firstChild);
      }).catch(function (e) { status.textContent = e.message; Nav.focus(go); });
    }
    var go = h('button', { class: 'btn f', text: 'Найти', 'data-first': true, on: { click: run } });
    input.addEventListener('keydown', function (e) { if (e.keyCode === 13) run(); });
    Nav.push({ el: h('section', { class: 'screen' }, h('header', {}, h('h1', { text: 'Какой это тайтл?' }), input, go), status, list) });
    run();
  }

  function gallery(shots, i) {
    var img = h('img', { alt: '' }), num = h('div', { class: 'g-num' });
    function step(d) {
      i = (i + d + shots.length) % shots.length;
      img.src = shots[i].full; num.textContent = (i + 1) + ' / ' + shots.length;
    }
    step(0);
    Nav.push({ el: h('section', { class: 'player gallery', on: { click: function () { step(1); } } }, img, num), dark: true, key: function (e) {
      if (e.keyCode === 37) { step(-1); return true; }
      if (e.keyCode === 39 || e.keyCode === 13) { step(1); return true; }
      return e.keyCode === 38 || e.keyCode === 40;
    } });
  }

  function openTitle(item) {
    var box = h('div', { class: 'title-body' });
    var screen = { el: h('section', { class: 'screen' }, box) }, refresh = null;
    screen.show = function () { if (!Site.user()) return gate(LOST); if (refresh) refresh(); };
    Nav.push(screen);
    function fail(e) {
      box.textContent = '';
      box.appendChild(h('div', { class: 'status' }, h('span', { text: e.message + '. ' }), h('button', { class: 'btn f', text: 'Повторить', on: { click: load } })));
      Nav.focus(box.querySelector('.f'));
    }
    function load() {
      var wait = h('div', { class: 'status' });
      box.textContent = ''; box.appendChild(wait); spin(wait);
      Site.title(item.url).then(render).catch(fail);
    }
    function render(t) {
      t.id = item.id; t.url = item.url;
      if (!t.poster) t.poster = item.poster;
      learn(t);
      var last = Site.load('watch', {})[t.id];
      var group = t.groups.filter(function (g) { return last && g.name === last.group; })[0] || t.groups.filter(function (g) { return g.direct; })[0] || t.groups[0];
      var players = h('div', { class: 'chips' }), eps = h('div', { class: 'eps' });

      function play(i) {
        var ep = group.episodes[i], g = group;
        remember(t, g, ep);
        if (!g.episodes.every(Player.supports)) return Player.frame(ep.url);
        Player.open({ title: t.title, episodes: g.episodes, index: i,
          startAt: function (x) { var p = position(t.id, x); return p && !watched(p) ? p[0] : 0; },
          onProgress: function (x, pos, dur) { remember(t, g, x, pos, dur); },
          // Кнопка «Просмотрено»: только пока серия не отмечена на Shikimori.
          canMark: function (x) { var r = Shiki.find(t), n = epNo(g, x); return Shiki.linked() && n > 0 && !Shiki.asks(t) && !(r && (r.status === 'completed' || r.episodes >= n)); },
          mark: function (x) {
            return Shiki.mark(t, epNo(g, x)).then(function (ok) { toast(ok ? 'Shikimori: ' + x.name + ' отмечена' : 'На странице тайтла выбери, какой это тайтл на Shikimori', ok ? 0 : 8000); },
              function (e) { toast('Отмечу позже: ' + e.message, 8000); });
          } });
      }
      function lastEp() { var l = Site.load('watch', {})[t.id]; return l ? l.last || l.episode : null; }
      function drawEps() {
        eps.textContent = '';
        if (!group) return;
        var was = lastEp();
        var rate = Shiki.find(t);
        group.episodes.forEach(function (ep, i) {
          var no = parseInt(ep.name, 10), there = rate && no && (rate.status === 'completed' || no <= rate.episodes);
          var p = position(t.id, ep), b = h('button', { class: 'ep f' + (watched(p) || there ? ' seen' : '') + (ep.name === was ? ' last' : ''), text: ep.name, on: { click: function () { play(i); } } });
          if (p) { var line = h('i', {}); line.style.width = Math.min(100, p[0] / p[1] * 100) + '%'; b.appendChild(line); }
          eps.appendChild(b);
        });
      }
      // Если сайт делит плееры по командам, команды становятся вкладками, а под ними плееры выбранной.
      var teams = h('nav', { class: 'tabs teams' }), names = [];
      t.groups.forEach(function (g) { if (names.indexOf(g.team) < 0) names.push(g.team); });
      teams.hidden = !names.some(Boolean);
      names.forEach(function (n) {
        var b = h('button', { class: 'tab f' + (group && group.team === n ? ' on' : ''), text: n || 'Другие', on: { click: function () {
          if (group.team === n) return;
          var l = t.groups.filter(function (g) { return g.team === n; });
          group = l.filter(function (g) { return g.player === group.player; })[0] || l.filter(function (g) { return g.direct; })[0] || l[0];
          [].forEach.call(teams.children, function (c) { c.classList.toggle('on', c === b); });
          drawPlayers(); drawEps();
        } } });
        teams.appendChild(b);
      });
      function drawPlayers() {
        players.textContent = '';
        t.groups.filter(function (g) { return g.team === group.team; }).forEach(function (g) {
          var b = h('button', { class: 'chip f' + (g === group ? ' on' : ''), text: g.player, on: { click: function () {
            group = g; [].forEach.call(players.children, function (c) { c.classList.toggle('on', c === b); }); drawEps();
          } } });
          players.appendChild(b);
        });
      }
      // Две независимые оценки: пять больших звёзд для AnimeJoy, десять маленьких для Shikimori.
      // Первое нажатие выбирает, второе отправляет: голос на AnimeJoy не отменить.
      var stars = h('div', { class: 'rates' }), shikiAvg = '', WORDS = ['', 'плохо', 'приемлемо', 'средне', 'хорошо', 'отлично'];
      function shikiMine() { return (Shiki.find(t) || {}).score || 0; }
      var joy = scale({ css: 'big', name: 'AnimeJoy', max: 5, avg: function () { return t.rating.avg; }, mine: function () { return t.rating.can ? 0 : Site.load('myRates', {})[t.id] || 0; },
        can: function () { return t.rating.can; }, word: function (n) { return WORDS[n]; },
        send: function (n) {
          return Site.rate(t, n).then(function () {
            t.rating.can = false; var m = Site.load('myRates', {}); m[t.id] = n; Site.save('myRates', m);
            return 'AnimeJoy: ' + n + ' из 5';
          }, function (e) { return 'AnimeJoy не принял: ' + e.message; });
        } });
      var shk = scale({ css: 'little', name: 'Shikimori', max: 10, avg: function () { return shikiAvg; }, mine: shikiMine,
        can: function () { return Shiki.linked(); }, word: function (n) { var m = shikiMine(); return n + ' из 10' + (m && m !== n ? ' вместо ' + m : ''); },
        send: function (n) {
          return Shiki.rate(t, n).then(function (ok) { drawShiki(); return ok ? 'Shikimori: ' + n + ' из 10' : 'Для Shikimori выбери тайтл ниже'; },
            function (e) { return 'Shikimori: ' + e.message + ', отправлю позже'; });
        } });
      stars.appendChild(joy.el); stars.appendChild(shk.el);
      function drawStars() { joy.draw(); shk.draw(); }
      function loadAvg() { Shiki.score(t).then(function (s) { if (s !== shikiAvg) { shikiAvg = s; shk.draw(); } }).catch(function () {}); }
      function scale(o) {
        var el = h('div', { class: 'stars ' + o.css }), chosen = 0, busy = false;
        function draw() {
          var had = el.contains(document.activeElement) ? [].indexOf.call(el.children, document.activeElement) : -1;
          var mine = o.mine(), can = o.can(), avg = parseFloat(String(o.avg()).replace(',', '.')) || 0, full = chosen || mine || avg;
          el.textContent = ''; el.hidden = !can && !mine && !avg;
          for (var n = 1; n <= o.max; n++) el.appendChild(star(n, Math.min(1, Math.max(0, full - n + 1)), can, chosen || mine));
          el.appendChild(h('span', { class: 'dim', text: chosen ? 'Ещё раз ОК, чтобы поставить: ' + o.word(chosen) : 'На ' + o.name + (avg ? ' ' + o.avg() : '') + (mine ? (avg ? ' · твоя ' : ' твоя ') + mine : '') }));
          if (had >= 0) Nav.focus(can ? el.children[had] : stars.querySelector('.star.f') || eps.querySelector('.f') || box.querySelector('.f'), true);
        }
        // Яркие звёзды: твоя оценка. Приглушённые, с долями: средняя по сайту.
        function star(n, part, can, own) {
          var ink = h('span', { text: '★' }); ink.style.setProperty('--f', Math.round(part * 100) + '%');
          return h(can ? 'button' : 'div', { class: 'star' + (can ? ' f' : '') + (own ? ' mine' : ''), 'aria-label': o.name + ': ' + n, on: can ? { click: function () {
            if (busy) return;
            if (chosen !== n) { chosen = n; return draw(); }
            busy = true;
            o.send(n).then(function (msg) { busy = false; chosen = 0; draw(); toast(msg, 6000); });
          } } : null }, ink);
        }
        return { el: el, draw: draw };
      }
      // Досмотрел всё: один раз предлагаем оценить.
      function offerRate() {
        var list = group ? group.episodes : [], asked = Site.load('askedRate', {});
        if (!(t.rating.can || (Shiki.linked() && !shikiMine())) || asked[t.id] || !list.length || !list.every(function (e) { return e.name !== 'Все серии' && watched(position(t.id, e)); })) return false;
        asked[t.id] = 1; Site.save('askedRate', asked);
        toast('Досмотрено! Поставь оценку', 6000);
        return true;
      }
      var shiki = h('span', { class: 'shiki' });
      function drawShiki() {
        shiki.textContent = '';
        if (!Shiki.linked()) return;
        var r = Shiki.find(t), names = { planned: 'в планах', watching: 'смотрю', rewatching: 'пересматриваю', completed: 'просмотрено', on_hold: 'отложено', dropped: 'брошено' };
        if (r) shiki.appendChild(web('Открыть на Shikimori', 'https://shikimori.io/animes/' + r.anime));
        shiki.appendChild(h('span', { text: 'Shikimori: ' + (r ? names[r.status] + (r.status === 'completed' ? '' : ', ' + r.episodes + (r.total ? ' из ' + r.total : '')) + (r.score ? ', оценка ' + r.score : '') : Shiki.asks(t) ? 'не понял, какой это тайтл' : 'нет в списке') }));
        shiki.appendChild(h('button', { class: 'btn small f', text: r ? 'Другой тайтл' : 'Выбрать тайтл', on: { click: function () { pickShiki(t); } } }));
      }
      drawStars(); drawShiki(); drawPlayers(); drawEps(); loadAvg();
      box.textContent = '';
      box.appendChild(h('div', { class: 't-side' }, h('div', { class: 't-poster' }, h('img', { src: t.poster, alt: '' }), badges(t)), h('button', { class: 'btn small f', 'data-side': true, text: '‹ Назад', on: { click: function () { Nav.back(); } } })));
      box.appendChild(h('div', { class: 't-main' },
        h('h1', { text: t.title }), h('div', { class: 't-orig', text: t.original + (t.count ? ' · ' + t.count : '') }),
        t.updated ? h('div', { class: 'dim', text: t.updated }) : null, stars,
        t.groups.length ? [h('h2', { text: 'Плеер' }), teams, players, h('h2', { text: 'Серии' }), eps] : (t.playlistError
          ? h('div', { class: 'noeps' }, h('p', { class: 'msg', text: 'Серии не загрузились: ' + t.playlistError }), h('button', { class: 'btn f', text: 'Повторить', on: { click: load } }))
          : h('p', { class: 'msg', text: 'На странице нет серий: возможно, это анонс.' })),
        h('div', { class: 'outside' }, web('Открыть на AnimeJoy', t.url), shiki),
        t.shots.length ? [h('h2', { text: 'Скриншоты' }), h('div', { class: 'shots' }, t.shots.map(function (x, i) {
          return h('button', { class: 'shot f', 'aria-label': 'Скриншот ' + (i + 1), on: { click: function () { gallery(t.shots, i); } } },
            h('img', { src: x.thumb, alt: '', on: { error: function () { if (this.src !== x.full) this.src = x.full; } } }));
        }))] : null,
        h('h2', { text: 'Описание' }), h('p', { class: 'descr f', tabindex: 0, text: t.descr || 'Описания нет.' }),
        h('dl', {}, t.facts.reduce(function (acc, f) { return acc.concat(h('dt', { text: f[0] }), h('dd', {}, f[1].map(function (x) {
          return x.to ? h('button', { class: 'tag f', text: x.text, on: { click: function () { listScreen(f[0] + ': ' + x.text, x.to); } } }) : h('span', { text: x.text });
        }))); }, [])),
        t.similar.length ? [h('h2', { text: 'Похожее' }), h('div', { class: 'similar' }, t.similar.map(function (x) { return card(x); }))] : null));
      function currentEp() {
        var was = lastEp(), i = group ? group.episodes.findIndex(function (e) { return e.name === was; }) : 0;
        return eps.children[Math.max(0, i)];
      }
      refresh = function () { drawShiki(); drawStars(); loadAvg(); var keep = screen.last && !screen.last.classList.contains('ep') && document.contains(screen.last); drawEps(); if (!keep) screen.last = currentEp(); if (offerRate()) screen.last = stars.querySelector('.star.f'); };
      if (Nav.top() === screen) Nav.focus(currentEp() || box.querySelector('.f')); else screen.last = currentEp();
      screen.el.scrollTop = 0;
    }
    load();
  }

  // Во время просмотра не выгоняем: экран входа появится, когда плеер закроют.
  Site.onSessionLost = function () { if (!Nav.top().player) gate(LOST); };
  if (Site.user()) home(); else gate();
})();
