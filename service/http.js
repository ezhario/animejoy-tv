// Запросы к сайту с куками. Состояние (куки) хранит приложение и передаёт в каждом запросе.
var http = require('http');
var https = require('https');
var zlib = require('zlib');
var URL = require('url').URL;

var HOSTS = ['animejoy.ru', 'www.animejoy.ru'];
var MAX_BODY = 6 * 1024 * 1024;

function allowed(u) {
  if (process.env.ANIMEJOY_TEST_ORIGIN && u.origin === process.env.ANIMEJOY_TEST_ORIGIN) return true;
  return u.protocol === 'https:' && HOSTS.indexOf(u.hostname) >= 0;
}

function mergeCookies(jar, list) {
  (list || []).forEach(function (line) {
    var parts = line.split(';');
    var eq = parts[0].indexOf('=');
    if (eq < 1) return;
    var name = parts[0].slice(0, eq).trim();
    var value = parts[0].slice(eq + 1).trim();
    var dead = value === '' || value === 'deleted';
    parts.slice(1).forEach(function (p) {
      var kv = p.trim().split('=');
      var k = kv[0].toLowerCase();
      var v = kv.slice(1).join('=');
      if (k === 'max-age' && Number(v) <= 0) dead = true;
      if (k === 'expires' && Date.parse(v) < Date.now()) dead = true;
    });
    if (dead) delete jar[name]; else jar[name] = value;
  });
}

// opts: {url, form?: {}, cookies?: {}, userAgent?, referer?, ajax?}  cb(err, {status, url, body, cookies})
function request(opts, cb) {
  var jar = Object.assign({}, opts.cookies);
  var done = false;
  function finish(err, res) { if (!done) { done = true; cb(err, res); } }

  function step(target, form, hops) {
    var u;
    try { u = new URL(target); } catch (e) { return finish(new Error('Неверный адрес')); }
    if (!allowed(u)) return finish(new Error('Адрес не разрешён: ' + u.hostname));
    var body = form ? new URLSearchParams(form).toString() : null;
    var headers = {
      'User-Agent': opts.userAgent || 'Mozilla/5.0',
      'Accept': 'text/html,application/xhtml+xml,*/*',
      'Accept-Language': 'ru',
      'Accept-Encoding': 'gzip, deflate',
      'Referer': opts.referer || u.origin + '/'
    };
    if (opts.ajax) headers['X-Requested-With'] = 'XMLHttpRequest';
    var cookie = Object.keys(jar).map(function (k) { return k + '=' + jar[k]; }).join('; ');
    if (cookie) headers.Cookie = cookie;
    if (body !== null) {
      headers['Content-Type'] = 'application/x-www-form-urlencoded';
      headers['Content-Length'] = Buffer.byteLength(body);
      headers.Origin = u.origin;
    }
    var req = (u.protocol === 'https:' ? https : http).request(u, {
      method: body === null ? 'GET' : 'POST', headers: headers
    }, function (res) {
      mergeCookies(jar, res.headers['set-cookie']);
      if ([301, 302, 303, 307, 308].indexOf(res.statusCode) >= 0 && res.headers.location) {
        res.resume();
        if (hops >= 5) return finish(new Error('Слишком много перенаправлений'));
        var keep = res.statusCode === 307 || res.statusCode === 308;
        return step(new URL(res.headers.location, u).href, keep ? form : null, hops + 1);
      }
      var stream = res;
      var enc = res.headers['content-encoding'];
      if (enc === 'gzip') stream = res.pipe(zlib.createGunzip());
      else if (enc === 'deflate') stream = res.pipe(zlib.createInflate());
      var chunks = [], size = 0;
      stream.on('data', function (c) {
        size += c.length;
        if (size > MAX_BODY) { req.destroy(); return finish(new Error('Слишком большой ответ')); }
        chunks.push(c);
      });
      stream.on('end', function () {
        finish(null, { status: res.statusCode, url: u.href, body: Buffer.concat(chunks).toString('utf8'), cookies: jar });
      });
      stream.on('error', finish);
    });
    req.setTimeout(20000, function () { req.destroy(); finish(new Error('Сайт не ответил за 20 секунд')); });
    req.on('error', finish);
    if (body !== null) req.write(body);
    req.end();
  }
  step(opts.url, opts.form || null, 0);
}

// Shikimori: opts {method, url, json?, form?, token?, name, pick?}  cb(err, {status, json})
function shikimori(opts, cb) {
  var u, done = false;
  function finish(err, res) { if (!done) { done = true; cb(err, res); } }
  try { u = new URL(opts.url); } catch (e) { return finish(new Error('Неверный адрес')); }
  var test = process.env.SHIKI_TEST_ORIGIN;
  if (!(u.protocol === 'https:' && u.hostname === 'shikimori.io')) return finish(new Error('Адрес не разрешён: ' + u.hostname));
  if (test) u = new URL(u.pathname + u.search, test);
  var body = opts.json ? JSON.stringify(opts.json) : opts.form ? new URLSearchParams(opts.form).toString() : null;
  var headers = { 'User-Agent': opts.name || 'AnimeJoy WebOS', 'Accept': 'application/json' };
  if (opts.token) headers.Authorization = 'Bearer ' + opts.token;
  if (body !== null) {
    headers['Content-Type'] = opts.json ? 'application/json' : 'application/x-www-form-urlencoded';
    headers['Content-Length'] = Buffer.byteLength(body);
  }
  var req = (u.protocol === 'https:' ? https : http).request(u, { method: opts.method || 'GET', headers: headers }, function (res) {
    var chunks = [], size = 0;
    res.on('data', function (c) { size += c.length; if (size > 3 * MAX_BODY) { req.destroy(); return finish(new Error('Слишком большой ответ')); } chunks.push(c); });
    res.on('end', function () {
      var j = null; try { j = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch (e) {}
      // Большой список ужимаем здесь, чтобы не гонять мегабайты в приложение.
      if (opts.pick === 'rates' && Array.isArray(j)) j = j.filter(function (x) { return x.anime; }).map(function (x) {
        return [x.anime.id, x.id, x.status, x.episodes || 0, x.score || 0, x.anime.name, x.anime.russian || '', x.anime.episodes || 0, x.anime.score || ''];
      });
      if (res.statusCode < 300 && j === null) return finish(new Error('Shikimori прислал непонятный ответ'));
      finish(null, { status: res.statusCode, json: j });
    });
    res.on('error', finish);
  });
  req.setTimeout(30000, function () { req.destroy(); finish(new Error('Shikimori не ответил за 30 секунд')); });
  req.on('error', finish);
  if (body !== null) req.write(body);
  req.end();
}

module.exports = { shikimori: shikimori, request: request, mergeCookies: mergeCookies };
