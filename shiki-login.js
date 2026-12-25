// Привязка Shikimori. Запускается на компьютере: bash install.sh --shikimori
// Пароль Shikimori сюда не вводится: вход и разрешение на сайте, скрипт получает только ключ доступа.
var http = require('http'), https = require('https'), crypto = require('crypto'), fs = require('fs'), path = require('path'), cp = require('child_process');
var ask = require('readline').createInterface({ input: process.stdin, output: process.stdout });
var BASE = process.env.SHIKI_BASE || 'https://shikimori.io', OUT = path.join(__dirname, 'app', 'shikimori-token.js'), CONF = path.join(__dirname, '.shikimori');
var PORT = 8917, LOCAL = 'http://127.0.0.1:' + PORT + '/callback', OOB = 'urn:ietf:wg:oauth:2.0:oob';
var q = function (t) { return new Promise(function (ok) { ask.question(t, function (a) { ok(a.trim()); }); }); };
// readline стирает строку с курсором, поэтому вопрос печатаем строкой выше.
// Секрет при вводе не показываем, чтобы он не попал в чат вместе с выводом Терминала.
var hidden = function (t) {
  process.stdout.write(t + '\n'); var show = ask._writeToOutput; ask._writeToOutput = function () {};
  return q('').then(function (a) { ask._writeToOutput = show; process.stdout.write(a ? 'принят, ' + a.length + ' знаков\n' : 'пусто\n'); return a; });
};
var b64 = function (b) { return b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };

function send(method, url, token, form, name) {
  return new Promise(function (ok, no) {
    var u = new URL(url), body = form ? new URLSearchParams(form).toString() : null, h = { 'User-Agent': name, Accept: 'application/json' };
    if (token) h.Authorization = 'Bearer ' + token;
    if (body) { h['Content-Type'] = 'application/x-www-form-urlencoded'; h['Content-Length'] = Buffer.byteLength(body); }
    var r = (u.protocol === 'https:' ? https : http).request(u, { method: method, headers: h }, function (s) {
      var t = ''; s.on('data', function (c) { t += c; }); s.on('end', function () {
        var j = null; try { j = JSON.parse(t); } catch (e) {}
        if (s.statusCode >= 300 || !j) return no(new Error('Shikimori ответил ' + s.statusCode + ': ' + ((j && (j.error_description || j.error || j.message)) || t.slice(0, 200))));
        ok(j);
      });
    });
    r.on('error', no); if (body) r.write(body); r.end();
  });
}

function waitCode(state) {
  return new Promise(function (ok, no) {
    var srv = http.createServer(function (rq, rs) {
      var u = new URL(rq.url, LOCAL);
      if (u.pathname !== '/callback') { rs.statusCode = 404; return rs.end(); }
      rs.setHeader('content-type', 'text/html; charset=utf-8');
      var good = u.searchParams.get('state') === state && u.searchParams.get('code');
      rs.end(good ? 'Готово, вернись в Терминал.' : 'Не получилось, посмотри в Терминал.');
      srv.close();
      if (good) ok(good); else no(new Error(u.searchParams.get('error_description') || u.searchParams.get('error') || 'ответ не от нашего запроса'));
    });
    srv.on('error', no); srv.listen(PORT, '127.0.0.1');
  });
}

function save(c) { fs.writeFileSync(CONF, JSON.stringify(c), { mode: 0o600 }); }

(async function () {
  var conf = {}; try { conf = JSON.parse(fs.readFileSync(CONF, 'utf8')); } catch (e) {}
  if (!conf.client_id) {
    console.log('\n1. Открой ' + BASE + '/oauth/applications и создай приложение.');
    console.log('   Название: AnimeJoy WebOS');
    console.log('   Redirect URI: ' + LOCAL + '\n   Если сайт его не примет, впиши: ' + OOB);
    console.log('   Права: user_rates (список аниме).\n');
    conf.redirect_uri = (await q('Приняли адрес с 127.0.0.1? (да/нет): ')).toLowerCase()[0] === 'н' ? OOB : LOCAL;
    conf.name = (await q('Название приложения (Enter, если AnimeJoy WebOS): ')) || 'AnimeJoy WebOS';
    while (!conf.client_id) conf.client_id = await q('Client ID: ');
    save(conf);
  } else console.log('\nПриложение ' + conf.name + ' уже записано.');
  // Пустой ответ не принимаем: лишний перевод строки после вставленного Client ID проскакивал этот вопрос.
  while (!conf.client_secret) conf.client_secret = await hidden('\nClient Secret (вставь и нажми Enter, на экране он не появится; если сайт его не дал, напиши нет): ');
  if (conf.client_secret.toLowerCase() === 'нет') conf.client_secret = '';
  var verifier = b64(crypto.randomBytes(48)), state = b64(crypto.randomBytes(16));
  var url = BASE + '/oauth/authorize?' + new URLSearchParams({ response_type: 'code', client_id: conf.client_id, redirect_uri: conf.redirect_uri, scope: 'user_rates', state: state,
    code_challenge: b64(crypto.createHash('sha256').update(verifier).digest()), code_challenge_method: 'S256' });
  var local = conf.redirect_uri === LOCAL, wait = local ? waitCode(state) : null;
  console.log('\nОткрываю Shikimori, разреши доступ. Если браузер не открылся, вот адрес:\n' + url + '\n');
  if (process.platform === 'darwin') cp.spawn('open', [url], { stdio: 'ignore' });
  var code = local ? await wait : await q('Код с сайта: ');
  var form = { grant_type: 'authorization_code', client_id: conf.client_id, redirect_uri: conf.redirect_uri, code: code, code_verifier: verifier };
  if (conf.client_secret) form.client_secret = conf.client_secret;
  var t = await send('POST', BASE + '/oauth/token', null, form, conf.name);
  var me = await send('GET', BASE + '/api/users/whoami', t.access_token, null, conf.name);
  save(conf);
  fs.writeFileSync(OUT, '// Личный ключ доступа к Shikimori. Никому не отправлять, в git не попадает.\nwindow.SHIKI_TOKEN = ' + JSON.stringify({
    client_id: conf.client_id, client_secret: conf.client_secret || '', name: conf.name, access: t.access_token, refresh: t.refresh_token,
    expires: Date.now() + (t.expires_in || 86400) * 1000, issued: Date.now(), user: { id: me.id, nickname: me.nickname }
  }) + ';\n', { mode: 0o600 });
  console.log('Готово, привязан аккаунт ' + me.nickname + '.');
  process.exit(0);
})().catch(function (e) {
  console.log('\nНе получилось: ' + e.message);
  if (/401/.test(e.message)) console.log('Проверь Client Secret. Если ошибка в Client ID, удали файл .shikimori и запусти снова.');
  process.exit(1); });
