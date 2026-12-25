// Всё, что знает об устройстве animejoy.ru. Если сайт поменяет вёрстку, чинить здесь.
var Site = (function () {
  var BASE = window.ANIMEJOY_BASE || 'https://animejoy.ru';
  var SERVICE = 'luna://ru.ezhario.animejoy.service/request';

  function load(key, dflt) { try { var v = JSON.parse(localStorage.getItem(key)); return v === null ? dflt : v; } catch (e) { return dflt; } }
  function save(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) {} }

  var bridges = [];
  function call(params, service) {
    return new Promise(function (resolve, reject) {
      if (!window.PalmServiceBridge) return reject(new Error('Служба телевизора недоступна'));
      var b = new window.PalmServiceBridge();
      bridges.push(b); // иначе мост может собрать сборщик мусора
      var timer = setTimeout(function () { end(); reject(new Error('Служба приложения не отвечает')); }, 45000);
      function end() { clearTimeout(timer); bridges.splice(bridges.indexOf(b), 1); }
      b.onservicecallback = function (raw) {
        end();
        var r; try { r = JSON.parse(raw); } catch (e) { return reject(new Error('Непонятный ответ службы')); }
        if (r.returnValue === false) reject(new Error(r.errorText || 'Ошибка службы')); else resolve(r);
      };
      b.call(service || SERVICE, JSON.stringify(params));
    });
  }

  // referer задают только для фоновых (ajax) запросов
  // Ответ, начатый до входа или выхода, не должен менять куки новой сессии.
  var session = 0;
  function request(path, form, referer) {
    var mine = session;
    return call({
      url: new URL(path, BASE + '/').href, form: form || undefined, referer: referer, ajax: !!referer,
      cookies: load('cookies', {}), userAgent: navigator.userAgent
    }).then(function (r) {
      if (mine !== session) throw new Error('Сессия сменилась');
      save('cookies', r.cookies);
      if (r.status >= 400) throw new Error('Сайт ответил ошибкой ' + r.status);
      return r;
    });
  }

  function openBrowser(url) {
    return call({ id: 'com.webos.app.browser', params: { target: url } }, 'luna://com.webos.applicationManager/launch');
  }

  function parse(html) { return new DOMParser().parseFromString(html, 'text/html'); }
  function text(el) { return el ? el.textContent.replace(/\s+/g, ' ').trim() : ''; }
  // Со страниц сайта берём только веб-адреса: ссылка вида javascript: выполнилась бы внутри приложения, рядом с ключами.
  function web(u) { return /^https?:\/\//i.test(u); }
  function abs(u) { try { var x = new URL(u, BASE + '/').href; return web(x) || x.indexOf(BASE) === 0 ? x : ''; } catch (e) { return ''; } }

  // Гость видит форму входа, вошедший нет.
  function isGuest(doc) { return !!doc.querySelector('input[name="login_password"]'); }

  function note(doc) {
    var guest = isGuest(doc);
    if (guest && load('user', null)) { session++; localStorage.removeItem('user'); if (Site.onSessionLost) Site.onSessionLost(); }
    return doc;
  }

  function poster(root) {
    var s = root.querySelector('picture source');
    var i = root.querySelector('picture img') || root.querySelector('.text img');
    var u = (s && (s.getAttribute('srcset') || s.getAttribute('data-srcset'))) ||
            (i && (i.getAttribute('data-src') || i.getAttribute('src'))) || '';
    return u ? abs(u.trim().split(/\s+/)[0]) : '';
  }

  // В заголовках сайта кириллица перемешана с похожими латинскими буквами, чистое имя лежит в alt постера.
  function names(root) {
    var img = root.querySelector('picture img') || root.querySelector('.text img');
    var raw = text(root.querySelector('.ntitle'));
    var alt = img ? (img.getAttribute('alt') || '').replace(/\s*постер аниме\s*$/i, '') : '';
    var cut = alt.indexOf(' / ');
    var count = raw.match(/\[([^\]]+)\]\s*$/);
    return {
      title: cut > 0 ? alt.slice(0, cut) : raw.replace(/\s*\[[^\]]+\]\s*$/, ''),
      original: cut > 0 ? alt.slice(cut + 3) : text(root.querySelector('.romanji')),
      count: count ? count[1] : ''
    };
  }

  // В списках сайт отдаёт оценку только целыми звёздами: ширина 60% значит 3 из 5.
  function stars(a) { var c = a.querySelector('.current-rating'), m = c && (c.getAttribute('style') || '').match(/width:\s*([\d.]+)%/); return m ? Math.round(m[1] / 2) / 10 : 0; }

  function parseList(doc) {
    var items = [];
    doc.querySelectorAll('article.shortstory').forEach(function (a) {
      var link = a.querySelector('.ntitle a');
      if (!link || /\/news\//.test(link.getAttribute('href'))) return;
      var m = link.getAttribute('href').match(/\/(\d+)-[^\/]*\.html/);
      if (!m) return;
      var n = names(a);
      items.push({ id: m[1], url: abs(link.getAttribute('href')), title: n.title, original: n.original, count: n.count, full: !!a.querySelector('.full_tv'), rate: stars(a), poster: poster(a) });
    });
    return items;
  }

  // Колонка справа: вкладки «Популярные» и «Случайные» (вторая есть только у тайтла и на деле показывает похожее).
  function sidebar(doc, id) {
    return [].map.call(doc.querySelectorAll('#' + id + ' .story_line a[href]'), function (a) {
      var href = a.getAttribute('href'), m = href.match(/\/(\d+)-[^\/]*\.html/), i = a.querySelector('i'), s = a.querySelector('.title');
      if (!m || /\/news\//.test(href)) return null;
      var raw = (a.getAttribute('title') || '').trim(), count = raw.match(/\[([^\]]+)\]\s*$/), full = text(s);
      var bg = ((i && i.getAttribute('style')) || '').match(/url\(["']?([^"')]+)/);
      return { id: m[1], url: abs(new URL(href, BASE + '/').pathname), title: raw.replace(/\s*\[[^\]]+\]\s*$/, ''),
        original: full.indexOf(raw) === 0 ? full.slice(raw.length).trim() : '', count: count ? count[1] : '',
        poster: bg ? abs(bg[1]) : i && i.getAttribute('data-src') ? abs(i.getAttribute('data-src')) : '' };
    }).filter(Boolean);
  }
  function popular() {
    return request('').then(function (r) { return { items: sidebar(note(parse(r.body)), 'news_top'), more: false }; });
  }

  // Случайное: страницы каталога наугад. Сколько их всего, видно в навигации.
  var pages = load('pages', 0);
  function countPages(doc) {
    var n = Math.max.apply(null, [0].concat([].map.call(doc.querySelectorAll('.navigation .pages a'), function (a) { return parseInt(text(a), 10) || 0; })));
    if (n) { pages = n; save('pages', n); }
  }
  function random() {
    var known = pages ? Promise.resolve() : request('').then(function (r) { countPages(note(parse(r.body))); });
    return known.then(function () { return catalog('', 1 + Math.floor(Math.random() * Math.max(1, pages)), true); }).then(function (r) {
      r.items.sort(function () { return Math.random() - .5; });
      return { items: r.items, more: true };
    });
  }

  function hasNext(doc) { return !!doc.querySelector('.page_next a'); }

  function catalog(section, page, any) {
    return request(section + (page > 1 ? 'page/' + page + '/' : '')).then(function (r) {
      var d = note(parse(r.body));
      if (!section && !any) countPages(d);
      return { items: parseList(d), more: hasNext(d) };
    });
  }

  // Все онгоинги для счётчика новых серий: страницы по очереди, не чаще раза в три часа.
  var ongoingBusy = null;
  function ongoing() {
    if (ongoingBusy) return ongoingBusy;
    if (Date.now() - load('ongoing', { at: 0 }).at < 3 * 3600000) return Promise.resolve();
    var all = [];
    function page(n) { return catalog('ongoing/', n).then(function (r) { all = all.concat(r.items); return r.more && r.items.length && n < 15 ? page(n + 1) : null; }, function (e) { if (n === 1 || !load('user', null)) throw e; }); }
    ongoingBusy = page(1).then(function () { save('ongoing', { at: Date.now(), items: all }); });
    var done = function () { ongoingBusy = null; };
    ongoingBusy.then(done, done);
    return ongoingBusy;
  }

  function search(q, page) {
    var p = 'index.php?do=search&subaction=search&story=' + encodeURIComponent(q);
    if (page > 1) p += '&search_start=' + page;
    return request(p).then(function (r) {
      var d = note(parse(r.body));
      return { items: parseList(d), more: hasNext(d) };
    });
  }

  // Звёзды нажимаются, только пока сайт готов принять голос; ключ голосования лежит в скрипте страницы.
  function parseRating(doc, a) {
    var code = [].map.call(doc.querySelectorAll('script:not([src])'), function (s) { return s.textContent; }).join('\n');
    var hash = (code.match(/dle_login_hash\s*=\s*'([0-9a-f]+)'/) || [])[1], skin = (code.match(/dle_skin\s*=\s*'([^']*)'/) || [])[1] || '';
    return { avg: text(a.querySelector('.rtcifra')), can: !!hash && !!a.querySelector('.unit-rating a[onclick*="doRate"]'), hash: hash, skin: skin };
  }
  function rate(t, stars) {
    var p = 'engine/ajax/rating.php?' + new URLSearchParams({ go_rate: stars, news_id: t.id, skin: t.rating.skin, user_hash: t.rating.hash });
    return request(p, null, t.url).then(function (r) {
      var j; try { j = JSON.parse(r.body); } catch (e) { throw new Error('сайт прислал непонятный ответ'); }
      if (!j.success) throw new Error(text(parse(String(j.errorinfo || 'сайт не принял оценку')).body));
    });
  }

  // Куда ведёт ссылка в деталях тайтла: поиск по сайту или список по тегу. Остальное показываем текстом.
  // animejoya.ru: второй адрес того же сайта, на него ведут жанры. Сами запросы всё равно идут на основной.
  function ours(u) { return u.origin === new URL(BASE).origin || /(^|\.)animejoya?\.ru$/.test(u.hostname); }
  function target(href) {
    var u; try { u = new URL(href, BASE + '/'); } catch (e) { return null; }
    if (!ours(u)) return null;
    if (u.searchParams.get('do') === 'search' && u.searchParams.get('story')) return { search: u.searchParams.get('story') };
    if (/^\/tags\/[^\/]+\/?$/.test(u.pathname)) return { section: u.pathname.replace(/^\//, '').replace(/\/?$/, '/') };
    return null;
  }
  // Жанры: ссылки со страницы «По жанрам»; если их там не видно, те, что встретились на карточках каталога.
  function genres() {
    // Вид ссылок на странице жанров заранее не известен: берём любой раздел сайта, кроме общих и отдельных страниц.
    function section(href) {
      var u; try { u = new URL(href, BASE + '/'); } catch (e) { return null; }
      if (!ours(u)) return null;
      if (u.search || /\.\w+$/.test(u.pathname) || /^\/($|(tv-serialy|ongoing|full_tv|ova|anime-films|anons|news|user|page|tags)\/?$|user\/|page\/|engine\/)/.test(u.pathname)) return null;
      return { section: u.pathname.replace(/^\//, '').replace(/\/?$/, '/') };
    }
    function label(a) { var i = a.querySelector('img'); return text(a) || (a.getAttribute('title') || '').trim() || (i ? (i.getAttribute('alt') || i.getAttribute('title') || '').trim() : ''); }
    function pick(links) {
      var seen = {}, out = [];
      [].forEach.call(links, function (a) {
        var to = target(a.getAttribute('href')) || section(a.getAttribute('href')), name = label(a).replace(/\s*\(?\d+\)?$/, ''), key = to && (to.section || to.search);
        if (!to || !name || name.length > 40 || seen[key]) return;
        seen[key] = 1; out.push({ name: name, to: to });
      });
      return out;
    }
    return request('zhanry-anime.html').then(function (r) {
      return pick(note(parse(r.body)).querySelectorAll('#dle-content a[href], #content a[href], article a[href]'));
    }, function (e) { if (e.lost) throw e; return []; }).then(function (l) {
      if (l.length >= 5) return l;
      return request('').then(function (r) {
        var links = [];
        [].forEach.call(note(parse(r.body)).querySelectorAll('article .zerop'), function (p) { if (/^Жанр/.test(text(p))) links = links.concat([].slice.call(p.querySelectorAll('a[href]'))); });
        return pick(links).sort(function (a, b) { return a.name.localeCompare(b.name, 'ru'); });
      });
    });
  }
  // Значение детали по кусочкам: [{text, to}] в том порядке, как на странице.
  function factParts(p, label) {
    var out = [];
    (function walk(node) {
      [].forEach.call(node.childNodes, function (n) {
        if (n === label) return;
        if (n.nodeType === 1 && n.tagName === 'A') { if (text(n)) out.push({ text: text(n), to: target(n.getAttribute('href')) }); }
        else if (n.nodeType === 1) walk(n);
        else if (n.nodeType === 3) { var s = n.textContent.replace(/\s+/g, ' ').replace(/^[\s,]+|[\s,]+$/g, ''); if (s) out.push({ text: s, to: null }); }
      });
    })(p);
    return out;
  }
  function list(to, page) { return to.search ? search(to.search, page) : catalog(to.section, page); }

  function parseTitle(doc) {
    var a = doc.querySelector('article.fullstory') || doc.body;
    var n = names(a), facts = [];
    a.querySelectorAll('.blkdesc p').forEach(function (p) {
      var k = p.querySelector('.timpact');
      if (!k) return;
      var key = text(k).replace(/:$/, '');
      var parts = factParts(p, k);
      if (parts.length) facts.push([key, parts]);
    });
    var descr = [].map.call(a.querySelectorAll('.pcdescrf p, .pcdescr p'), text).join('\n\n').replace(/^Описание:\s*/, '');
    var shots = [].map.call(a.querySelectorAll('.photo-row a[href]'), function (l) {
      var i = l.querySelector('img'), full = abs(l.getAttribute('href'));
      return { full: full, thumb: i ? abs(i.getAttribute('data-src') || i.getAttribute('src')) : full };
    }).filter(function (x) { return /^https?:.*\.(webp|jpe?g|png)(\?|$)/i.test(x.full); });
    var pl = doc.querySelector('.playlists-ajax');
    return {
      title: n.title, original: n.original, count: n.count, full: !!a.querySelector('.full_tv'), poster: poster(a), facts: facts, descr: descr, shots: shots, similar: sidebar(doc, 'news_rel'), rating: parseRating(doc, a),
      updated: text(a.querySelector('.editdate b')), newsId: pl ? pl.getAttribute('data-news_id') : null,
      xfield: pl ? pl.getAttribute('data-xfname') || 'playlist' : null,
      groups: parsePlaylists(doc)
    };
  }

  // "[1080p]https://a,[720p]https://b" -> [{q, url}]
  function parseSources(fileUrl) {
    var m = fileUrl.match(/playerjs\.html\?(.*)$/);
    if (!m) return null;
    var out = { sources: [], skip: null };
    m[1].split('&').forEach(function (part) {
      var eq = part.indexOf('='), k = part.slice(0, eq), v = part.slice(eq + 1);
      try { v = decodeURIComponent(v); } catch (e) {}
      if (k === 'skip') {
        var s = v.match(/^(\d+)-(\d+)$/);
        if (s) out.skip = [Number(s[1]), Number(s[2])];
      }
      if (k === 'file') v.split(/,(?=\[|https?:|\/\/)/).forEach(function (one) {
        var x = one.match(/^(?:\[([^\]]*)\])?(.+)$/);
        if (x) out.sources.push({ q: x[1] || 'Авто', url: x[2].split(' or ')[0].replace(/^\/\//, 'https://') });
      });
    });
    return out.sources.length ? out : null;
  }

  // Уровней выбора бывает несколько (например, озвучка, потом плеер): data-id "0_1", "0_1_2".
  function parsePlaylists(root) {
    var labels = {}, groups = [], byId = {};
    root.querySelectorAll('.playlists-lists li[data-id]').forEach(function (li) { labels[li.getAttribute('data-id')] = text(li); });
    root.querySelectorAll('.playlists-videos li[data-file]').forEach(function (li) {
      var id = li.getAttribute('data-id') || '0', file = li.getAttribute('data-file');
      if (!file || !web(file.trim().replace(/^\/\//, 'https://'))) return;
      if (!byId[id]) {
        var path = [], parts = id.split('_');
        for (var i = 1; i <= parts.length; i++) { var l = labels[parts.slice(0, i).join('_')]; if (l) path.push(l); }
        byId[id] = { id: id, name: path.join(' · ') || 'Плеер ' + (groups.length + 1), team: path.slice(0, -1).join(' · '), player: path[path.length - 1] || 'Плеер ' + (groups.length + 1), episodes: [] };
        groups.push(byId[id]);
      }
      var name = text(li);
      var url = file.trim().replace(/^\/\//, 'https://');
      byId[id].episodes.push({ name: /^[~\s]*$/.test(name) ? 'Все серии' : name, url: url, direct: parseSources(url) });
    });
    // Kodik отдаёт весь сериал одной кнопкой с подписью «TV» или «~».
    var many = groups.some(function (g) { return g.episodes.length > 1; });
    groups.forEach(function (g) { if (many && g.episodes.length === 1 && !/^\d/.test(g.episodes[0].name)) g.episodes[0].name = 'Все серии'; });
    groups.forEach(function (g) { g.direct = g.episodes.every(function (e) { return !!e.direct; }); });
    return groups;
  }

  function title(url) {
    return request(url).then(function (r) {
      var t = parseTitle(note(parse(r.body)));
      if (t.groups.length || !t.newsId) return t;
      // Так же, как это делает player.js сайта.
      return request('engine/ajax/playlists.php?news_id=' + encodeURIComponent(t.newsId) + '&xfield=' + encodeURIComponent(t.xfield), null, url).then(function (p) {
        var j; try { j = JSON.parse(p.body); } catch (e) { throw new Error('сайт прислал не список серий'); }
        if (!j.success) throw new Error(j.message || 'сайт не отдал список серий');
        t.groups = parsePlaylists(parse(j.response));
        return t;
      }).catch(function (e) { t.playlistError = e.message; return t; });
    });
  }

  function login(name, password) {
    return request('', { login_name: name, login_password: password, login: 'submit' }).then(function (r) {
      var d = parse(r.body);
      if (isGuest(d)) throw new Error(text(d.querySelector('.alert')) || 'Сайт не принял логин или пароль');
      session++;
      save('user', name);
    });
  }

  function logout() { session++; localStorage.removeItem('cookies'); localStorage.removeItem('user'); }

  return { call: call, openBrowser: openBrowser, catalog: catalog, search: search, rate: rate, popular: popular, random: random, genres: genres, ongoing: ongoing, list: list, title: title, login: login, logout: logout,
    user: function () { return load('user', null); }, load: load, save: save, onSessionLost: null, _playlists: function (s) { return parsePlaylists(parse(s)); } };
})();
