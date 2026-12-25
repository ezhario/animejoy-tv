// Подключается к приложению на телевизоре и показывает, какие адреса не загрузились и почему.
// node diag.js            запускает ares-inspect и слушает две минуты
// node diag.js <ws-адрес> подключается к готовому отладчику (для проверки)
var net = require('net'), crypto = require('crypto'), cp = require('child_process');
var SECONDS = Number(process.env.DIAG_SECONDS || 120), child = null, ended = false;

function finish(code) {
  if (ended) return; ended = true;
  if (child) try { process.kill(-child.pid); } catch (e) {}
  process.exit(code);
}
process.on('SIGINT', function () { finish(0); });

function short(u) { try { var x = new URL(u); return x.origin + (x.pathname.length > 60 ? x.pathname.slice(0, 60) + '…' : x.pathname); } catch (e) { return String(u).slice(0, 80); } }

function connect(address) {
  var u = new URL(address), sock = net.connect(Number(u.port) || 80, u.hostname), buf = Buffer.alloc(0), open = false, id = 0, parts = [];
  function send(method, params, sessionId) {
    var data = Buffer.from(JSON.stringify({ id: ++id, method: method, params: params || {}, sessionId: sessionId })), mask = crypto.randomBytes(4);
    var head = data.length < 126 ? Buffer.from([0x81, 0x80 | data.length]) : Buffer.from([0x81, 0x80 | 126, data.length >> 8, data.length & 255]);
    for (var i = 0; i < data.length; i++) data[i] ^= mask[i % 4];
    sock.write(Buffer.concat([head, mask, data]));
  }
  function start(sessionId) {
    send('Network.enable', {}, sessionId);
    send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true }, sessionId);
  }
  var urls = {}, seen = {}, count = 0;
  var policyId = -1;
  function on(m) {
    if (m.id === policyId && !m.sessionId && m.result && m.result.result) console.log('отключение таблички | браузер: ' + m.result.result.value);
    var p = m.params || {};
    if (m.method === 'Target.attachedToTarget') start(p.sessionId);
    if (m.method === 'Network.requestWillBeSent') {
      if (p.type === 'Document') console.log('страница  ' + short(p.request.url) + (p.redirectResponse ? '  (перенаправление с ' + short(p.redirectResponse.url) + ')' : ''));
      urls[p.requestId] = p.request.url;
    }
    if (m.method === 'Network.responseReceived' && p.type === 'Document' && p.response.securityDetails) console.log('  сертификат в порядке: ' + p.response.securityDetails.subjectName + ', выдал ' + p.response.securityDetails.issuer);
    if (m.method === 'Network.loadingFailed' && !p.canceled) {
      var line = p.errorText + '  ' + p.type + '  ' + short(urls[p.requestId]);
      if (!seen[line]) { seen[line] = 1; count++; console.log((/CERT|SSL/.test(p.errorText) ? 'СЕРТИФИКАТ  ' : 'ошибка  ') + line); }
    }
  }
  sock.on('connect', function () {
    sock.write('GET ' + u.pathname + u.search + ' HTTP/1.1\r\nHost: ' + u.host + '\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ' + crypto.randomBytes(16).toString('base64') + '\r\nSec-WebSocket-Version: 13\r\n\r\n');
  });
  sock.on('data', function (d) {
    buf = Buffer.concat([buf, d]);
    if (!open) {
      var e = buf.indexOf('\r\n\r\n'); if (e < 0) return;
      if (!/^HTTP\/1\.1 101/.test(buf.toString('latin1', 0, 20))) { console.log('Отладчик отказал: ' + buf.toString('latin1', 0, 60)); return finish(1); }
      buf = buf.slice(e + 4); open = true; start();
      policyId = id + 1;
      send('Runtime.evaluate', { expression: '[typeof (window.webOSSystem || window.PalmSystem || {}).setLoadErrorPolicy, navigator.userAgent].join(" | ")', returnByValue: true });
      console.log('\nПодключилась. Теперь на телевизоре открой Kodik и дождись таблички. Слушаю ' + SECONDS + ' секунд…\n');
      setTimeout(function () { console.log('\nВсё. Ошибок: ' + count + '. Скопируй этот вывод в чат.'); finish(0); }, SECONDS * 1000);
    }
    while (buf.length >= 2) {
      var len = buf[1] & 127, at = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); at = 4; }
      else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); at = 10; }
      if (buf.length < at + len) return;
      var fin = buf[0] & 128, op = buf[0] & 15, body = buf.slice(at, at + len);
      buf = buf.slice(at + len);
      if (op === 8) { console.log('Приложение закрылось.'); return finish(0); }
      if (op > 2) continue;
      parts.push(body);
      if (fin) { var text = Buffer.concat(parts).toString(); parts = []; try { on(JSON.parse(text)); } catch (x) {} }
    }
  });
  sock.on('error', function (e) { console.log('Не подключилась: ' + e.message); finish(1); });
  sock.on('close', function () { if (!ended) { console.log('Соединение закрылось. Ошибок: ' + count + '.'); finish(0); } });
}

if (process.argv[2]) connect(process.argv[2]);
else {
  console.log('Подключаюсь к телевизору, приложение откроется само…');
  child = cp.spawn('npx', ['-y', '-p', '@webos-tools/cli@3.2.6', 'ares-inspect', '-d', 'animejoytv', '-a', 'ru.ezhario.animejoy'], { detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
  var out = '', done = false;
  var read = function (d) {
    out += d;
    var m = out.match(/https?:\/\/([^\s\/]+)\/\S*[?&]ws=([^\s&"]+)/);
    if (m && !done) { done = true; connect('ws://' + m[2].replace(/^localhost/, '127.0.0.1')); }
  };
  child.stdout.on('data', read); child.stderr.on('data', read);
  setTimeout(function () { if (!done) { console.log('Не удалось подключиться. Вот что ответили инструменты LG:\n' + out); finish(1); } }, 60000);
}
