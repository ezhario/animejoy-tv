// Shikimori: список пользователя, поиск соответствия тайтлов, отметка серий. На Shikimori данные всегда главнее наших.
var Shiki = (function () {
  var BASE = 'https://shikimori.io', gap = Promise.resolve(), index = null, onChange = [], refreshing = null;

  function token() {
    var own = Site.load('shikiToken', null), packed = window.SHIKI_TOKEN || null;
    if (packed && Site.load('shikiOff', 0) >= packed.issued) packed = null; // отвязан на телевизоре
    // Ключ из пакета берём, только если привязывали заново: после обновления старый уже недействителен.
    if (packed && (!own || own.issued < packed.issued)) { own = packed; Site.save('shikiToken', own); }
    return own;
  }
  function linked() { return !!token(); }

  function raw(o) { // не чаще трёх запросов в секунду
    var run = gap.then(function () { return Site.call(o, 'luna://ru.ezhario.animejoy.service/shikimori'); });
    gap = run.catch(function () {}).then(function () { return new Promise(function (ok) { setTimeout(ok, 350); }); });
    return run;
  }
  function renew() {
    if (refreshing) return refreshing;
    var t = token(), f = { grant_type: 'refresh_token', client_id: t.client_id, refresh_token: t.refresh };
    if (t.client_secret) f.client_secret = t.client_secret;
    refreshing = raw({ method: 'POST', url: BASE + '/oauth/token', form: f, name: t.name }).then(function (r) {
      if (r.status >= 400 || !r.json || !r.json.access_token) { var e = new Error('Shikimori просит привязать аккаунт заново'); e.auth = r.status < 500; throw e; }
      t.access = r.json.access_token; t.refresh = r.json.refresh_token || t.refresh; t.expires = Date.now() + (r.json.expires_in || 86400) * 1000;
      Site.save('shikiToken', t);
    });
    var done = function () { refreshing = null; };
    refreshing.then(done, done);
    return refreshing;
  }
  function api(method, path, json, pick, again) {
    var t = token();
    if (!t) return Promise.reject(new Error('Shikimori не привязан'));
    var ready = !again && t.expires - Date.now() < 60000 ? renew() : Promise.resolve();
    return ready.then(function () {
      return raw({ method: method, url: BASE + path, json: json, token: token().access, name: t.name, pick: pick });
    }).then(function (r) {
      if (r.status === 401 && !again) return renew().then(function () { return api(method, path, json, pick, true); });
      if (r.status === 429) throw new Error('Shikimori просит подождать');
      if (r.status >= 400) throw new Error('Shikimori ответил ошибкой ' + r.status);
      return r.json;
    });
  }

  // --- названия ---
  var LAT = 'aceopxykmtbhi', CYR = 'асеорхукмтвні';
  function swap(s, from, to) { return s.replace(/./g, function (c) { var i = from.indexOf(c); return i < 0 ? c : to[i]; }); }
  function orig(s) {
    s = swap(String(s || '').toLowerCase(), CYR, LAT).replace(/\b(\d)(st|nd|rd|th) season\b/g, ' $1 ').replace(/\bseason (\d)\b/g, ' $1 ');
    s = s.replace(/\bii\b/g, '2').replace(/\biii\b/g, '3').replace(/\biv\b/g, '4').replace(/[^a-z0-9а-я]+/g, ' ').trim();
    return s.replace(/ 1$/, '').replace(/ /g, '');
  }
  function rus(s) {
    s = swap(String(s || '').toLowerCase(), LAT, CYR).replace(/ё/g, 'е').replace(/(\d+)\s*сезон/g, '$1').replace(/[^a-z0-9а-я]+/g, ' ').trim();
    return s.replace(/ 1$/, '').replace(/ /g, '');
  }

  // Список: [id аниме, id записи, статус, серий, оценка, название, русское, всего серий]
  function rates() { return Site.load('shikiRates', { at: 0, list: [] }); }
  function build() {
    index = { byId: {}, o: {}, r: {} };
    function put(map, key, id) { if (key) map[key] = map[key] === undefined || map[key] === id ? id : null; } // null: одинаковые названия, не угадываем
    rates().list.forEach(function (x) { index.byId[x[0]] = x; put(index.o, orig(x[5]), x[0]); put(index.r, rus(x[6]), x[0]); });
  }
  function known(item) { return Site.load('shikiMap', {})[item.id]; }
  function find(item) {
    if (!linked()) return null;
    if (!index) build();
    var id = known(item);
    if (id === undefined) id = index.o[orig(item.original)] || index.r[rus(item.title)];
    var x = id ? index.byId[id] : null;
    return x ? { anime: x[0], rate: x[1], status: x[2], episodes: x[3], score: x[4], name: x[6] || x[5], total: x[7] } : null;
  }
  function changed() { index = null; onChange.forEach(function (f) { f(); }); }
  function put(r, info) {
    var all = rates(), row = [r.target_id, r.id, r.status, r.episodes || 0, r.score || 0, info.name, info.russian, info.episodes || 0, info.score || ''], at = -1;
    all.list.forEach(function (x, i) { if (x[0] === r.target_id) at = i; });
    if (at < 0) all.list.push(row); else all.list[at] = row;
    Site.save('shikiRates', all); changed();
  }

  var syncing = null;
  function sync(force) {
    if (!linked()) return Promise.resolve(false);
    if (syncing) return syncing;
    if (!force && Date.now() - rates().at < 10 * 60000) return flush();
    var out = [], seen = {};
    function page(n) {
      return api('GET', '/api/users/' + token().user.id + '/anime_rates?limit=1000&page=' + n, undefined, 'rates').then(function (l) {
        var fresh = l.filter(function (x) { return !seen[x[0]] && (seen[x[0]] = 1); });
        out = out.concat(fresh);
        return l.length >= 1000 && fresh.length && n < 20 ? page(n + 1) : null;
      });
    }
    syncing = flush().then(function () { return page(1); }).then(function () { Site.save('shikiRates', { at: Date.now(), list: out }); changed(); return true; });
    var done = function () { syncing = null; };
    syncing.then(done, done);
    return syncing;
  }

  function search(text) { return api('GET', '/api/animes?limit=10&search=' + encodeURIComponent(text)); }
  function resolve(item) { // -> {id, name, russian, episodes} или null, если уверенности нет
    var id = known(item), have = find(item);
    if (id === 0) return Promise.resolve(false);
    if (have) return Promise.resolve({ id: have.anime, name: index.byId[have.anime][5], russian: index.byId[have.anime][6], episodes: have.total });
    if (id) return api('GET', '/api/animes/' + id);
    return search(item.original || item.title).then(function (l) {
      var hit = l.filter(function (a) { return (item.original && orig(a.name) === orig(item.original)) || (a.russian && rus(a.russian) === rus(item.title)); });
      return hit.length === 1 ? hit[0] : null;
    });
  }

  // Общая оценка тайтла на Shikimori, строкой вида «8.31»; пусто, если тайтл не найден или оценок ещё нет.
  // Помним неделю: в каталоге их спрашивают для каждой карточки.
  var scores = null, WEEK = 7 * 86400000;
  function memo() { if (!scores) scores = Site.load('shikiAvg', {}); return scores; }
  function neat(x) { return Number(x) > 0 ? String(Math.round(x * 100) / 100) : ''; }
  function keep(id, v) {
    var m = memo(), ids; m[id] = [v, Date.now()]; ids = Object.keys(m);
    if (ids.length > 1000) ids.sort(function (a, b) { return m[a][1] - m[b][1]; }).slice(0, 200).forEach(function (k) { delete m[k]; });
    Site.save('shikiAvg', m); return v;
  }
  // Что известно без запроса; null: ещё не спрашивали.
  function avg(item) {
    if (!linked()) return '';
    if (!index) build();
    var f = find(item), row = f && index.byId[f.anime], c = memo()[item.id];
    if (row && Number(row[8]) > 0) return neat(row[8]);
    return c && Date.now() - c[1] < WEEK ? c[0] : null;
  }
  // Очередь для карточек на экране: не больше 80 в минуту, чтобы не упереться в ограничение Shikimori.
  var asking = [], timer = null, told = null;
  function want(item, cb) {
    told = cb;
    if (avg(item) !== null || asking.some(function (x) { return x.id === item.id; })) return;
    asking.push(item); if (asking.length > 300) asking.shift();
    if (!timer) timer = setTimeout(ask1, 300);
  }
  function ask1() {
    var top = Nav.top(); timer = null;
    if (document.hidden || (top && top.player)) { timer = setTimeout(ask1, 3000); return; }
    var it = asking.pop(); if (!it) return;
    var wait = 750;
    score(it).then(function () { told(it.id); }, function (e) { if (/подождать/.test(e.message)) wait = 60000; it.tries = (it.tries || 0) + 1; if (it.tries < 3) asking.unshift(it); }).then(function () { if (asking.length && !timer) timer = setTimeout(ask1, wait); });
  }
  function score(item) {
    if (!linked()) return Promise.resolve('');
    var a0 = avg(item); if (a0 !== null) return Promise.resolve(a0);
    return resolve(item).then(function (a) {
      if (!a) return keep(item.id, '');
      return (a.score === undefined ? api('GET', '/api/animes/' + a.id) : Promise.resolve(a)).then(function (x) { return keep(item.id, neat(x.score)); });
    });
  }

  // Очередь отметок: переживает перезапуск и отсутствие сети.
  function watched(item, ep) { return ep ? enqueue(item, ep, 0) : null; }
  function enqueue(item, ep, score) {
    if (!linked()) return Promise.resolve();
    var q = Site.load('shikiQueue', {}), old = q[item.id];
    q[item.id] = { id: item.id, title: item.title, original: item.original, ep: Math.max(ep, old ? old.ep : 0), score: score || (old && old.score) || 0 };
    Site.save('shikiQueue', q);
    return flush().then(flush);
  }
  // Пока отправляли, в очередь могло добавиться новое: такое оставляем.
  function drop(job) { var q = Site.load('shikiQueue', {}), x = q[job.id], id = job.id; if (x && x.ep <= job.ep && (x.score || 0) === (job.score || 0)) { delete q[id]; Site.save('shikiQueue', q); } }
  function rate(item, score) { // от 1 до 10; -> false, если надо выбрать тайтл вручную
    return enqueue(item, 0, score).then(function () { return !asks(item); });
  }
  var flushing = null;
  function flush() {
    if (flushing) return flushing;
    var q = Site.load('shikiQueue', {}), ids = linked() ? Object.keys(q).filter(function (k) { return !q[k].ask; }) : [];
    flushing = ids.reduce(function (p, k) { return p.then(function () { return push(q[k]); }); }, Promise.resolve());
    var done = function () { flushing = null; };
    flushing.then(done, done);
    return flushing;
  }
  function push(job) {
    return resolve(job).then(function (a) {
      if (a === false) return drop(job);
      if (!a) { var q = Site.load('shikiQueue', {}); if (q[job.id]) { q[job.id].ask = true; Site.save('shikiQueue', q); } onChange.forEach(function (f) { f(); }); return; }
      var me = token().user.id;
      return api('GET', '/api/v2/user_rates?user_id=' + me + '&target_id=' + a.id + '&target_type=Anime').then(function (l) {
        var r = l[0], total = a.episodes || 0, end = total > 0 && job.ep >= total;
        var body = {};
        // Уже просмотрено или там серий больше: серии не трогаем.
        if (job.ep && !(r && (r.status === 'completed' || r.status === 'rewatching' || (r.episodes || 0) >= job.ep))) {
          body.episodes = total ? Math.min(job.ep, total) : job.ep; body.status = end ? 'completed' : 'watching';
        }
        if (job.score && !(r && r.score === job.score)) body.score = job.score; // выбрана руками по десятибалльной шкале
        if (!Object.keys(body).length) return r || Promise.reject(new Error('нечего отправлять'));
        if (!r && !body.status) body.status = 'watching';
        if (r) return api('PATCH', '/api/v2/user_rates/' + r.id, { user_rate: body });
        body.user_id = me; body.target_id = a.id; body.target_type = 'Anime';
        return api('POST', '/api/v2/user_rates', { user_rate: body });
      }).then(function (r) { put(r, a); drop(job); });
    });
  }

  function choose(item, animeId) { // 0: на Shikimori такого нет, не спрашивать
    delete memo()[item.id];
    var m = Site.load('shikiMap', {}); m[item.id] = animeId; Site.save('shikiMap', m);
    var q = Site.load('shikiQueue', {}); if (q[item.id]) { delete q[item.id].ask; Site.save('shikiQueue', q); }
    changed();
    return flush();
  }
  function asks(item) { var j = Site.load('shikiQueue', {})[item.id]; return !!(j && j.ask); }
  function unlink() {
    if (window.SHIKI_TOKEN) Site.save('shikiOff', window.SHIKI_TOKEN.issued);
    ['shikiToken', 'shikiRates', 'shikiQueue'].forEach(function (k) { localStorage.removeItem(k); });
    changed();
  }

  return { linked: linked, user: function () { var t = token(); return t ? t.user.nickname : null; }, sync: sync, find: find, search: search, choose: choose, asks: asks,
    watched: function (i, e) { var p = watched(i, e); if (p) p.catch(function () {}); }, mark: function (i, e) { return enqueue(i, e, 0).then(function () { return !asks(i); }); }, rate: rate, score: score, avg: avg, want: want, unlink: unlink, count: function () { return rates().list.length; }, syncedAt: function () { return rates().at; }, onChange: function (f) { onChange.push(f); },
    waiting: function () { return Object.keys(Site.load('shikiQueue', {})).length; }, _norm: { orig: orig, rus: rus } };
})();
