// Проверка на двойнике сайта: node test/run.js <главная.html> <тайтл.html> <папка для скриншотов>
var http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert'), cp = require('child_process');
var chromium = require('playwright').chromium;
var A = process.argv, out = A[4];
var main = fs.readFileSync(A[2], 'utf8'), title = fs.readFileSync(A[3], 'utf8');
var i = title.indexOf('<div class="playlists-player">'), j = title.indexOf('</article>', i);
var playlists = title.slice(i, j);
// как отдаёт сайт: плейлисты приходят отдельным запросом
var rawTitle = title.slice(0, i) + '</div><ul class="unit-rating"></ul><div class="rtcifra">2.6</div>' + title.slice(j);
var form = /<form class="login_form"[\s\S]*?<\/form>/;
cp.execSync('ffmpeg -v error -y -f lavfi -i testsrc2=s=640x360:d=90 -c:v libvpx -b:v 200k ' + out + '/v.webm');
var clip = fs.readFileSync(out + '/v.webm'), log = [], failPl = false, delay = 60;
var srv = http.createServer(function (q, r) {
  var b = ''; q.on('data', function (c) { b += c; }); q.on('end', function () {
    log.push(q.method + ' ' + q.url); setTimeout(answer, log.length < 2 ? 900 : delay); function answer() {
    var inn = /dle_user_id=7/.test(q.headers.cookie || '');
    var send = function (s) { r.setHeader('content-type', 'text/html'); r.end(inn ? s.replace(form, '') : s); };
    if (q.method === 'POST') {
      if (/login_password=good/.test(b)) { r.writeHead(302, { 'set-cookie': ['dle_user_id=7; path=/', 'x=deleted; expires=Thu, 01 Jan 1970 00:00:00 GMT'], location: '/' }); return r.end(); }
      return send(main);
    }
    if (/^\/engine\/ajax\/playlists\.php\?news_id=5653&xfield=playlist$/.test(q.url) && q.headers['x-requested-with']) return r.end(failPl ? '{"success":false,"message":"тест"}' : JSON.stringify({ success: true, response: nested ? teamLists : playlists }));
    if (/engine\/ajax\/rating\.php/.test(q.url)) return r.end(JSON.stringify({ success: true, rating: '', votenum: '1' }));
    if (q.url === '/zhanry-anime.html' && A[5] && !noGenres) return send(fs.readFileSync(A[5], 'utf8'));
    if (q.url === '/zhanry-anime.html') return send(noGenres ? '<div id="dle-content"></div>' : '<div id="dle-content">' + ['Боевые искусства', 'Гарем', 'Детектив', 'Драма', 'Исекай', 'Комедия', 'Меха', 'Мистика', 'Повседневность', 'Приключения', 'Романтика', 'Спорт', 'Фантастика', 'Фэнтези', 'Школа', 'Экшен'].map(function (g) { if (g === 'Меха') return '<a href="/zhanr/meha/"><img alt="Меха"></a>'; return '<a href="https://animejoya.ru/tags/' + encodeURIComponent(g.toLowerCase()) + '/">' + g + '</a>'; }).join(' ') + '<a href="https://animejoy.ru/ova/">OVA</a></div>');
    if (/\/5653-/.test(q.url)) return send(inn ? rawTitle.replace(/dle_login_hash\s*=\s*'[^']*'/, "dle_login_hash = 'abc123'").replace(/(<ul class="unit-rating">)/, '$1<li><a onclick="doRate(5)">5</a></li>') : rawTitle);
    if (/^\/(ova\/|ongoing\/(?:page\/\d+\/)?|full_tv\/|tags\/[^\/]+\/|page\/\d+\/|index\.php.*search.*)?$/.test(q.url)) return send(main);
    r.statusCode = 404; r.end('no');
    }
  });
});
// двойник Shikimori
var noGenres = false, nested = false, teamLists = (function () {
  var P = ['Наш плеер', 'Kodik', 'AllVideo', 'VK', 'OK', 'Mail'], a = '', b = '', c = '';
  ['Команда А (12)', 'Команда Б (10)', 'Команда В (3)'].forEach(function (n, i) {
    a += '<li data-id="0_' + i + '">' + n + '</li>';
    P.forEach(function (p, j) { var id = '0_' + i + '_' + j; b += '<li data-id="' + id + '">' + p + '</li>'; for (var e = 1; e <= 12 - i * 4; e++) c += '<li data-id="' + id + '" data-file="//example.com/' + id + '/' + e + '">' + e + ' серия</li>'; });
  });
  return '<div class="playlists-player"><div class="playlists-lists"><ul>' + a + '</ul><ul>' + b + '</ul></div><div class="playlists-videos"><ul>' + c + '</ul></div></div>';
})();
var S = { rates: [{ id: 900, user_id: 7, target_id: 51, target_type: 'Anime', status: 'watching', episodes: 4, score: 0 }], log: [], tokens: 0, old: false };
var names = { 51: ['Hyouken no Majutsushi ga Sekai wo Suberu II', 'Волшебник ледяного клинка правит миром 2', 12], 60: ['Koori no Jouheki 2nd Season', 'Ледяная стена 2', 13] };
var shi = http.createServer(function (q, r) {
  var b = ''; q.on('data', function (c) { b += c; }); q.on('end', function () {
    var j = null; try { j = JSON.parse(b); } catch (e) {}
    S.log.push(q.method + ' ' + q.url + (j ? ' ' + b : ''));
    r.setHeader('content-type', 'application/json');
    if (/^\/oauth\/token/.test(q.url)) { S.tokens++; return r.end(JSON.stringify({ access_token: 'new', refresh_token: 'r2', expires_in: 86400 })); }
    if (q.headers.authorization !== 'Bearer new') { r.statusCode = 401; return r.end('{}'); }
    var full = function (x) { var n = names[x.target_id]; return Object.assign({ anime: { id: x.target_id, name: n[0], russian: n[1], episodes: n[2], score: x.target_id === 51 ? '7.94' : '0.0' } }, x); };
    if (/anime_rates/.test(q.url)) return r.end(JSON.stringify(S.rates.map(full)));
    var m = q.url.match(/target_id=(\d+)/);
    if (/v2\/user_rates\?/.test(q.url)) return r.end(JSON.stringify(S.rates.filter(function (x) { return x.target_id === Number(m[1]); })));
    if (q.method === 'PATCH') { var x = S.rates.filter(function (y) { return q.url.indexOf('/' + y.id) > 0; })[0]; Object.assign(x, j.user_rate); return r.end(JSON.stringify(x)); }
    if (q.method === 'POST') { var n = Object.assign({ id: 901, score: 0 }, j.user_rate); S.rates.push(n); return r.end(JSON.stringify(n)); }
    if (/animes\?/.test(q.url)) return r.end(JSON.stringify(Object.keys(names).map(function (k) { return { id: Number(k), name: names[k][0], russian: names[k][1], episodes: names[k][2], score: k === '60' ? '6.2100000001' : '7.94', aired_on: '2026-10-01' }; })));
    if (/\/api\/animes\/51$/.test(q.url)) return r.end('{"id":51,"name":"x","score":"7.9400000001"}');
    r.statusCode = 404; r.end('{}');
  });
});
shi.listen(0); process.env.SHIKI_TEST_ORIGIN = 'x';
srv.listen(0, async function () {
  var origin = 'http://127.0.0.1:' + srv.address().port;
  process.env.ANIMEJOY_TEST_ORIGIN = origin; process.env.SHIKI_TEST_ORIGIN = 'http://127.0.0.1:' + shi.address().port;
  var client = require('../service/http');
  var browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  var page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  var errs = []; page.on('pageerror', function (e) { errs.push(e.message); });
  var bad1080 = false, deafAll = false;
  await page.route(/^https?:\/\/(?!127)/, function (rt) {
    var u = rt.request().url();
    if (/\.mp4/.test(u)) return bad1080 && /1080/.test(u) ? rt.abort() : rt.fulfill({ status: 200, contentType: 'video/webm', headers: { 'accept-ranges': 'bytes' }, body: clip });
    if (/\.webp/.test(u)) return rt.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="250" height="354"><rect width="250" height="354" fill="#456"/></svg>' });
    if (/videoplayer\.js/.test(u)) return rt.fulfill({ contentType: 'text/javascript', body: 'window.VK={VideoPlayer:function(f){var L={},t=0,on=false,muted=true,p=window.vkP={unmute:function(){muted=false},on:function(n,c){L[n]=c},play:function(){L[on===false&&t===0?"started":"resumed"]({});on=true},pause:function(){on=false;L.paused({})},seek:function(x){t=x},destroy:function(){clearInterval(i)}};window.vkT=function(){return {t:t,on:on,muted:muted}};var i=setInterval(function(){if(on)t+=.1;L.timeupdate({time:t,duration:1400})},100);setTimeout(function(){L.inited({duration:1400})},200);return p}}' });
    if (/kodik/.test(u)) return rt.fulfill({ contentType: 'text/html', body: '<body><script>var t=0,on=false;function s(k,v){parent.postMessage({key:"kodik_player_"+({time:"time_update",dur:"duration_update"}[k]||k),value:v},"*")}onmessage=function(e){var d=e.data.value;if(d.method=="play"&&!on){on=true;s("play")}if(d.method=="pause"){on=false;s("pause")}if(d.method=="seek"){t=d.seconds;s("time",t)}};setInterval(function(){if(on){t+=.1;s("time",t);s("dur",1400)}},100)</script>' });
    if (/my\.mail\.ru|cda\.pl/.test(u)) return rt.fulfill({ contentType: 'text/html', body: '<body><script>setTimeout(function(){for(var i=0;i<4;i++)history.pushState({},"","#"+i)},400)</script>' });
    if (/ok\.ru/.test(u)) return rt.fulfill({ contentType: 'text/html', body: '<body><script>var t=0,on=false;function s(k,v){parent.postMessage({event:{time:"timeupdate",play:"started",pause:"paused"}[k],time:v,duration:1400},"*")}onmessage=function(e){var d=e.data;if(d.action=="volume"){window.n=(window.n||0)+1;window.vol=n>3?d.value:.4;parent.postMessage({event:"volumechange",volume:window.vol,muted:false},"*")}if(d.action=="play"&&!on){on=true;s("play")}if(d.action=="pause"){on=false;s("pause")}if(d.action=="seek"){t=d.time;s("time",t)}};setInterval(function(){if(on){t+=.1;s("time",t)}},100)</script>' });
    if (/fsst\.online/.test(u)) return rt.fulfill({ contentType: 'text/html', body: deafAll ? '<body>тишина' : '<body><script>var t=0,on=false;function s(e,a){parent.postMessage({event:e,answer:a},"*")}onmessage=function(e){var d=e.data;if(d.api=="play"){on=true;s("play")}if(d.api=="pause"){on=false;s("pause")}if(d.api=="time")s("time",t);if(d.api=="duration")s("duration",1400);if(d.api=="seek")t=d.set};setInterval(function(){if(on){t+=.1;s("time",t)}},100)</script>' });
    return rt.fulfill({ contentType: 'text/html', body: '<body style="background:#024;color:#fff">чужой плеер' });
  });
  await page.exposeFunction('__svc', function (u, p) { return new Promise(function (ok) { client[/shikimori$/.test(u) ? 'shikimori' : 'request'](JSON.parse(p), function (e, x) { ok(JSON.stringify(e ? { returnValue: false, errorText: e.message } : Object.assign({ returnValue: true }, x))); }); }); });
  await page.addInitScript(function (o) {
    window.ANIMEJOY_BASE = o.origin; window.webOSSystem = { setLoadErrorPolicy: function (p) { window.policy = p; }, platformBack: function () { window.exits = (window.exits || 0) + 1; } };
    window.PalmServiceBridge = function () { var s = this; s.call = function (u, p) { if (/applicationManager/.test(u)) { window.launched = p; return s.onservicecallback('{"returnValue":true}'); } window.__svc(u, p.split('https://animejoy.ru').join(o.origin)).then(function (r) { s.onservicecallback(r); }); }; };
  }, { origin: origin });
  var K = async function (s) { for (var k of s.split(' ')) { await page.keyboard.press(k); await page.waitForTimeout(60); } };
  var act = function () { return page.evaluate(function () { return document.activeElement.textContent; }); };
  var shot = function (n) { return page.screenshot({ path: out + '/' + n + '.png' }); };
  await page.goto('file://' + path.resolve(__dirname, '../app/index.html'));
  await page.waitForSelector('.form'); assert.equal(await page.evaluate(function () { return window.policy; }), 'event'); assert.equal(await page.locator('.card, .tab').count(), 0, 'без входа каталога нет');
  // вход: неверный, потом верный пароль
  var btn = page.locator('.form .btn'), type = function () { return page.evaluate(function () { return document.activeElement.type; }); };
  await page.focus('input[type=password]'); assert(await btn.isDisabled(), 'без пароля кнопка неактивна');
  await K('ArrowDown'); assert.equal(await type(), 'password'); await btn.hover({ force: true }); assert.equal(await type(), 'password');
  await page.keyboard.type('x'); assert(await btn.isEnabled()); await page.mouse.move(5, 5); await btn.hover(); assert.equal(await type(), 'password', 'указка не прячет клавиатуру');
  await K('ArrowDown'); assert.equal(await act(), 'Войти'); await K('ArrowUp Backspace'); assert(await btn.isDisabled());
  var pf = page.locator('.pass input');
  await pf.fill('sekret'); await page.click('.eye'); assert.equal(await pf.getAttribute('type'), 'text');
  assert(await pf.evaluate(function (x) { return x === document.activeElement && x.value === 'sekret'; }), 'фокус и текст на месте'); await shot('5-eye');
  await K('End ArrowRight'); assert.equal(await page.evaluate(function () { return document.activeElement.className; }), 'eye f');
  await K('Enter'); assert.equal(await pf.getAttribute('type'), 'password'); await pf.fill('');
  await page.fill('input[type=text]', 'tester'); await page.fill('input[type=password]', 'bad'); await K('Enter');
  await page.waitForFunction(function () { var m = document.querySelector('.msg'); return m && /Внимание|принял/.test(m.textContent); }); await shot('2-login');
  await page.fill('input[type=password]', 'good'); delay = 700; await K('Enter');
  await page.waitForFunction(function () { return /Вход выполнен/.test(document.getElementById('toast').textContent); });
  var ls = await page.evaluate(function () { return JSON.stringify(localStorage); });
  assert(/dle_user_id/.test(ls) && !/good/.test(ls), 'куки есть, пароля нет');
  await page.waitForSelector('.status .spinner'); delay = 60; await shot('7-spin'); await page.waitForSelector('.card'); await page.waitForTimeout(700); assert.equal(await page.locator('.status .spinner').count(), 0);
  console.log('карточек', await page.locator('.card').count());
  await K('ArrowDown'); await shot('1-home'); console.log('фокус:', await act());
  // ошибки: серии не пришли; страница 404
  failPl = true; await page.locator('.card').first().click(); await page.waitForSelector('.noeps'); failPl = false;
  await page.click('.noeps .btn'); await page.waitForSelector('.ep'); await page.evaluate(function () { history.back(); }); await page.waitForTimeout(300);
  await page.locator('.card').nth(1).click(); await page.waitForSelector('.title-body .status .btn'); await page.waitForTimeout(3200); await shot('6-404');
  var bx = await page.locator('.title-body .status').boundingBox(); assert(Math.abs(bx.x + bx.width / 2 - 960) < 2 && Math.abs(bx.y + bx.height / 2 - 540) < 2, 'ошибка по центру');
  await page.evaluate(function () { history.back(); }); await page.waitForTimeout(300);
  // тайтл
  await page.locator('.card').first().click(); await page.waitForSelector('.ep'); await page.waitForTimeout(300);
  assert.equal(await page.locator('.chip').count(), 8); assert.equal(await page.locator('.ep').count(), 12);
  assert.equal(await act(), '1 серия'); await shot('3-title');
  // детали тайтла
  assert.equal(await page.locator('.tag').count(), 6); assert.equal(await page.locator('dd >> text=Япония').evaluate(function (x) { return x.tagName; }), 'SPAN');
  await page.evaluate(function () { Nav.focus([].filter.call(document.querySelectorAll('.tag'), function (x) { return x.textContent === 'экшен'; })[0]); }); await shot('12-facts');
  await K('Enter'); await page.waitForSelector('.screen:not([hidden]) .card'); await page.waitForTimeout(200);
  assert(log.some(function (l) { return l === 'GET /tags/%D1%8D%D0%BA%D1%88%D0%B5%D0%BD/'; })); assert(/card/.test(await page.evaluate(function () { return document.activeElement.className; }))); await shot('13-tag');
  await page.evaluate(function () { history.back(); }); await page.waitForTimeout(300); assert.equal(await act(), 'экшен', 'вернулись на тот же тег');
  await page.click('.tag:has-text("Zero-G")'); await page.waitForSelector('.screen:not([hidden]) .card'); assert(log.some(function (l) { return /do=search.*story=Zero-G/.test(l); }));
  await page.evaluate(function () { history.back(); }); await page.waitForTimeout(300);
  await K('ArrowDown ArrowDown ArrowDown'); assert(await page.evaluate(function () { var e = Nav.top().el; return e.scrollTop + e.clientHeight >= e.scrollHeight - 2; }), 'страница долистывается до низа');
  // скриншоты
  assert.equal(await page.locator('.shot').count(), 3); await page.locator('.shot').nth(1).click(); await page.waitForTimeout(200);
  assert.equal(await page.textContent('.g-num'), '2 / 3'); await K('ArrowRight'); assert(/03\.webp$/.test(await page.getAttribute('.gallery img', 'src')));
  await page.evaluate(function () { history.back(); }); await page.waitForTimeout(300); assert(/shot/.test(await page.evaluate(function () { return document.activeElement.className; }))); await shot('10-shots');
  await page.evaluate(function () { Nav.focus(document.querySelector('.ep')); });
  await K('ArrowRight Enter'); await page.waitForFunction(function () { var v = document.querySelector('video'); return v && v.currentTime > 0.3; });
  var v = function () { return page.evaluate(function () { var x = document.querySelector('video'); return { t: x.currentTime, p: x.paused, s: x.src, d: x.duration }; }); };
  assert(/02-1080/.test((await v()).s)); console.log('видео', await v());
  assert(await page.locator('#waves').isHidden(), 'под видео фон выключен');
  await K('Enter'); assert((await v()).p, 'ОК = пауза'); await K('Enter'); assert(!(await v()).p, 'ОК = play');
  var before = (await v()).t; await K('ArrowRight ArrowRight'); await page.waitForTimeout(800); var after = (await v()).t;
  assert.equal(await page.locator('.p-state .spinner').count(), 0);
  console.log('перемотка', before, '->', after); await shot('4-player');
  await K('ArrowDown'); assert.equal(await act(), 'Следующая серия'); await K('Enter'); await page.waitForTimeout(1500); assert(/03-1080/.test((await v()).s));
  await page.evaluate(function () { history.back(); }); await page.waitForTimeout(400);
  assert.equal(await act(), '3 серия', 'фокус вернулся на серию'); 
  // переключение 1080 -> 720 -> 1080 с сохранением места
  await K('Enter'); await page.waitForFunction(function () { var v = document.querySelector('video'); return v && v.currentTime > 0.3; });
  await K('ArrowRight ArrowRight ArrowRight'); await page.waitForTimeout(900);
  for (var want of ['/03.mp4', '/03-1080.mp4', '/03.mp4']) { await K('ArrowDown'); await page.click('.p-row >> text=Качество');
    await page.waitForFunction(function (w) { var v = document.querySelector('video'); return v && v.src.indexOf(w) > 0 && v.currentTime > 25; }, want); }
  await page.evaluate(function () { history.back(); }); await page.waitForTimeout(400);
  await K('Enter'); await page.waitForFunction(function () { var v = document.querySelector('video'); return v && v.src; }); assert(/03-1080/.test((await v()).s), 'снова с 1080');
  await page.evaluate(function () { history.back(); }); await page.waitForTimeout(1200);
  // запасное качество
  bad1080 = true; await K('ArrowRight Enter'); await page.waitForFunction(function () { return /\/04\.mp4/.test(document.querySelector('video').src); });
  await page.evaluate(function () { history.back(); }); await page.waitForTimeout(300);
  // Kodik: одна кнопка, исходная ссылка, никаких добавок
  await page.click('.chip:has-text("Kodik")'); assert.equal(await page.locator('.ep').count(), 1); await page.locator('.ep').first().click(); await page.waitForSelector('.player iframe');
  assert(/\/720p$/.test(await page.getAttribute('.player iframe', 'src'))); assert.equal(await page.getAttribute('.player iframe', 'sandbox'), null);
  await page.evaluate(function () { history.back(); }); await page.waitForTimeout(300);
  await page.click('.chip:text-is("OK")'); await page.locator('.ep').nth(8).click(); await page.waitForTimeout(1500);
  var okf = page.frames().filter(function (f) { return /ok\.ru/.test(f.url()); })[0]; await okf.waitForFunction(function () { return window.vol === 1; });
  assert.equal(await page.evaluate(function () { return document.activeElement.tagName + document.querySelectorAll('.player.ui').length; }), 'IFRAME0', 'OK со своим интерфейсом');
  await page.waitForTimeout(500); await page.evaluate(function () { history.back(); }); await page.waitForTimeout(300);
  assert((await page.evaluate(function () { return JSON.parse(localStorage.pos)['5653|9 серия'][0]; })) >= 1, 'OK: место запомнено');
  // серия помнится между плеерами и после Kodik; кнопка «Назад» под постером
  assert.equal(await page.textContent('.ep.last'), '9 серия');
  await page.click('.chip:has-text("Kodik")'); await page.locator('.ep').first().click(); await page.waitForSelector('.player iframe'); await page.evaluate(function () { Nav.back(); }); await page.waitForTimeout(200);
  await page.click('.chip:has-text("Наш плеер")'); assert.equal(await page.textContent('.ep.last'), '9 серия'); await shot('15-title');
  await page.evaluate(function () { Nav.focus(document.querySelectorAll('.ep')[0]); }); await K('ArrowLeft'); assert.equal(await act(), '‹ Назад'); await K('ArrowRight'); assert.equal(await act(), '9 серия');
  await K('Home'); await page.click('.t-side .btn'); await page.waitForTimeout(300); assert.equal(await page.locator('.ep').count(), 0);
  await page.locator('.card').first().click(); await page.waitForSelector('.ep'); await page.waitForTimeout(200); assert.equal(await page.textContent('.chip.on'), 'Kodik');
  await page.click('.chip:has-text("Наш плеер")'); assert.equal(await page.textContent('.ep.last'), '9 серия', 'помнит серию при повторном открытии');
  await page.click('.outside .btn'); await page.waitForTimeout(200); assert(/app\.browser.*5653-/.test(await page.evaluate(function () { return window.launched; })));
  // чужой плеер
  var clk = function () { return page.evaluate(function () { return document.querySelector('.p-time').textContent; }); };
  var bk = async function () { await page.evaluate(function () { history.back(); }); await page.waitForTimeout(300); };
  var act2 = function () { return page.evaluate(function () { return document.activeElement.tagName + document.querySelectorAll('.player.ui').length; }); };
  var pos = function (n) { return page.evaluate(function (k) { return (JSON.parse(localStorage.pos)['5653|' + k] || [0])[0]; }, n); };
  await page.click('.chip:has-text("AllVideo")'); await page.locator('.ep').nth(4).click(); await page.waitForTimeout(3000);
  assert.equal(await act2(), 'IFRAME0', 'AllVideo сразу под указкой'); assert.equal(await page.locator('.p-state .spinner').count(), 0); await bk(); assert(await pos('5 серия') >= 1, 'место запомнено');
  await page.click('.chip:has-text("VK")'); await page.locator('.ep').nth(6).click(); await page.waitForFunction(function () { return window.vkT && vkT().on; });
  assert.equal(await act2(), 'IFRAME0', 'VK сразу под указкой'); assert.equal(await page.evaluate(function () { return vkT().muted; }), false, 'VK со звуком');
  await page.evaluate(function () { vkP.seek(300); }); await page.waitForTimeout(400); await bk(); assert(await pos('7 серия') >= 300);
  await page.locator('.ep').nth(6).click(); await page.waitForFunction(function () { return window.vkT && vkT().t >= 300; }); console.log('VK продолжил с места'); await bk();
  await page.locator('.ep').first().click(); await page.waitForSelector('iframe');
  assert(/vkvideo\.ru.*hash=.*&hd=3&js_api=1/.test(await page.getAttribute('iframe', 'src')));
  await page.waitForTimeout(300); await page.evaluate(function () { history.back(); }); await page.waitForTimeout(300);
  assert.equal(await page.locator('iframe').count(), 0);
  await page.evaluate(function () { history.back(); }); await page.waitForTimeout(300);
  await page.click('text=Продолжить'); assert.equal(await page.locator('.card').count(), 1);
  // жанры в поиске: стрелками до жанра, ОК, список, «Назад» на тот же жанр; запасной путь через карточки
  await page.click('[aria-label="Поиск"]'); await page.waitForSelector('.genres .chip'); if (A[5]) console.log('жанры с настоящей страницы:', await page.locator('.genres .chip').count(), (await page.locator('.genres .chip').allTextContents()).join(', ')); else assert.equal(await page.locator('.genres .chip').count(), 16);
  await K('ArrowDown'); await K('ArrowRight'); await page.waitForTimeout(100); await shot('28-genres'); var g1 = await page.evaluate(function () { return document.activeElement.className + '|' + document.activeElement.textContent; }); console.log('жанр под фокусом', g1); assert(/^chip/.test(g1));
  await K('Enter'); await page.waitForSelector('.screen:not([hidden]) .card'); assert(log.some(function (l) { return l === 'GET /tags/' + encodeURIComponent(g1.split('|')[1].toLowerCase()).replace(/%20/g, '+') + '/'; }));
  await page.evaluate(function () { Nav.back(); }); await page.waitForTimeout(300); assert.equal(await page.evaluate(function () { return document.activeElement.textContent; }), g1.split('|')[1]);
  await page.evaluate(function () { Nav.back(); }); await page.waitForTimeout(300); noGenres = true; await page.evaluate(function () { localStorage.removeItem('genres'); });
  await page.click('[aria-label="Поиск"]'); await page.waitForSelector('.genres .chip'); assert(await page.locator('.genres .chip:has-text("фэнтези")').count() === 1); await page.evaluate(function () { Nav.back(); }); await page.waitForTimeout(300);
  await page.click('[aria-label="Поиск"]'); await page.fill('input', 'клинок'); await K('Enter'); await page.waitForSelector('.screen:not([hidden]) .card');
  assert(log.some(function (l) { return /do=search.*story=%D0%BA/.test(l); }));
  await page.evaluate(function () { history.back(); }); await page.waitForTimeout(300);
  // «Назад» из плеера, который замусорил историю, и дальше до каталога
  var key461 = function () { return page.evaluate(function () { var e = new KeyboardEvent('keydown', { bubbles: true, cancelable: true }); Object.defineProperty(e, 'keyCode', { value: 461 }); (document.activeElement || document.body).dispatchEvent(e); }); };
  await page.click('.tab:has-text("Новое")'); await page.waitForTimeout(400); await page.locator('.card').first().click(); await page.waitForSelector('.ep');
  for (var pl of ['Mail', 'CDA']) {
    await page.click('.chip:has-text("' + pl + '")'); await page.locator('.ep').first().click(); await page.waitForSelector('.player iframe'); await page.waitForTimeout(900);
    await page.locator('.player iframe').click({ position: { x: 300, y: 300 } }); await page.waitForTimeout(500);
    assert.equal(await page.evaluate(function () { return document.activeElement.tagName; }), 'BODY', pl + ': фокус у нас');
    await key461(); await page.waitForTimeout(300); assert.equal(await page.locator('.player').count(), 0, pl + ': назад закрывает плеер');
  }
  await key461(); await page.waitForTimeout(300); assert.equal(await page.locator('.ep').count(), 0); assert(await page.locator('.card').count() > 0, 'назад из тайтла в каталог');
  await key461(); assert.equal(await page.evaluate(function () { return window.exits; }), 1, 'в корне отдаём системе');
  // кэш: старый список виден сразу, крутилка справа, новое встаёт на своё место, фокус не теряется
  var ids = function () { return page.evaluate(function () { return [].map.call(document.querySelectorAll('.grid .card'), function (c) { return c.dataset.id; }); }); };
  await page.click('.tab:has-text("Новое")'); await page.waitForTimeout(500); var full = await ids();
  await page.evaluate(function () { var c = JSON.parse(localStorage['list:']); c.items.shift(); c.items[0].count = 'старое'; c.items.push(Object.assign({}, c.items[1], { id: '1', title: 'Только в кэше' })); localStorage['list:'] = JSON.stringify(c); });
  delay = 1200; await page.reload(); await page.waitForSelector('.card'); assert.equal((await ids()).length, full.length); assert.equal(await page.locator('.sync.on').count(), 1);
  assert.equal(await page.locator('.status .spinner').count(), 0);
  await K('ArrowDown'); var was = await page.evaluate(function () { return document.activeElement.dataset.id; }); await shot('8-cache');
  await page.waitForFunction(function () { return !document.querySelector('.sync.on'); }); await page.waitForTimeout(100);
  assert.deepEqual(await ids(), full.concat('1')); assert.equal(await page.locator('.count >> text=старое').count(), 0);
  assert.equal(await page.evaluate(function () { return document.activeElement.dataset.id; }), was, 'фокус на той же карточке');
  // глазик на постере: досмотрели серию, значок обновился без перезагрузки; потом весь тайтл
  delay = 60; await page.click('.tab:has-text("Новое")'); await page.waitForTimeout(400);
  assert(await page.locator('.seen-n[data-of="5653"]').isHidden());
  await page.locator('.card[data-id="5653"]').click(); await page.waitForSelector('.ep'); await page.waitForTimeout(200); await page.click('.chip:has-text("Наш плеер")'); bad1080 = false; await page.locator('.ep').nth(9).click();
  await page.waitForFunction(function () { var x = document.querySelector('video'); return x && x.currentTime > 0.3; }); await page.evaluate(function () { document.querySelector('video').currentTime = 85; }); await page.waitForTimeout(700);
  await page.evaluate(function () { Nav.back(); }); await page.waitForTimeout(300); await page.evaluate(function () { Nav.back(); }); await page.waitForTimeout(300);
  assert.equal(await page.textContent('.grid .seen-n[data-of="5653"]'), '1 из 12'); await shot('18-eye');
  await page.evaluate(function () { var p = JSON.parse(localStorage.pos); for (var i = 1; i <= 12; i++) p['5653|' + i + ' серия'] = [95, 100]; localStorage.pos = JSON.stringify(p); });
  await page.reload(); await page.waitForSelector('.card'); assert(/all/.test(await page.getAttribute('.seen-n[data-of="5653"]', 'class'))); await page.evaluate(function () { document.querySelectorAll('.seen-n')[1].dataset.x = 1; }); await shot('19-all');
  // Shikimori: ключ, обновление просроченного ключа, список, значки, отметка серии, оценка
  await page.evaluate(function () { localStorage.shikiToken = JSON.stringify({ client_id: 'c', access: 'old', refresh: 'r1', name: 'AnimeJoy TV', expires: Date.now() + 1e9, issued: 1, user: { id: 7, nickname: 'tester' } }); localStorage.removeItem('pos'); });
  await page.reload(); await page.waitForSelector('.card'); await page.waitForFunction(function () { return /4 из 12/.test(document.querySelector('.seen-n[data-of="5653"]').textContent); });
  assert.equal(S.tokens, 1, 'ключ обновился один раз');
  await page.locator('.card[data-id="5653"]').click(); await page.waitForSelector('.star'); await page.waitForTimeout(300); assert(/смотрю, 4 из 12/.test(await page.textContent('.shiki'))); assert.equal(await page.locator('.ep.seen').count(), 4);
  assert.equal(await page.textContent('.t-poster .seen-n'), '4 из 12'); assert.equal(await page.locator('.t-poster .count .out').count(), 1);
  await page.click('text=Открыть на Shikimori'); await page.waitForTimeout(150); assert(/shikimori\.io\/animes\/51"/.test(await page.evaluate(function () { return window.launched; }))); await shot('25-links');
  // «Просмотрено» в плеере: на пятой серии есть и отмечает, на четвёртой, уже отмеченной, её нет
  await page.click('.chip:has-text("Наш плеер")'); await page.locator('.ep').nth(4).click(); await page.waitForTimeout(900); await K('ArrowDown'); await K('ArrowRight');
  assert.equal(await page.evaluate(function () { return document.activeElement.textContent; }), 'Просмотрено'); await shot('31-mark'); await K('Enter'); await page.waitForTimeout(2500);
  assert.equal(S.rates[0].episodes, 5); assert(await page.locator('.p-row >> text=Просмотрено').isHidden()); assert.equal(await page.evaluate(function () { return document.activeElement.textContent; }), 'Следующая серия');
  await page.evaluate(function () { Nav.back(); }); await page.waitForTimeout(300); await page.locator('.ep').nth(3).click(); await page.waitForTimeout(700); await K('ArrowDown'); assert(await page.locator('.p-row >> text=Просмотрено').isHidden()); await page.evaluate(function () { Nav.back(); }); await page.waitForTimeout(300);
  await page.locator('.ep').nth(5).click(); await page.waitForFunction(function () { var x = document.querySelector('video'); return x && x.currentTime > 0.3; });
  await page.evaluate(function () { document.querySelector('video').currentTime = 84; }); await page.waitForTimeout(2500); await page.evaluate(function () { Nav.back(); }); await page.waitForTimeout(300);
  assert.equal(S.rates[0].episodes, 6, 'серия ушла на Shikimori'); assert.equal(S.rates[0].status, 'watching'); assert.equal(await page.evaluate(function () { return localStorage.shikiQueue; }), '{}');
  var ink = function (c) { return page.evaluate(function (c) { return [].map.call(document.querySelectorAll('.' + c + ' .star span'), function (x) { return x.style.getPropertyValue('--f'); }).join(' '); }, c); };
  assert.equal(await ink('big'), '100% 100% 60% 0% 0%'); assert.equal(await ink('little'), '100% 100% 100% 100% 100% 100% 100% 94% 0% 0%'); assert.equal(await page.textContent('.big .dim'), 'На AnimeJoy 2.6'); assert.equal(await page.textContent('.little .dim'), 'На Shikimori 7.94'); await shot('24-avg');
  // AnimeJoy и Shikimori оцениваются отдельно
  var votes = function () { return log.filter(function (l) { return /rating\.php/.test(l); }).length; };
  await page.locator('.big .star').nth(3).click(); await page.waitForTimeout(150); assert.equal(votes(), 0, 'первое нажатие не отправляет'); await shot('20-stars');
  await page.locator('.big .star').nth(3).click(); await page.waitForTimeout(1200); assert.equal(votes(), 1); assert(log.some(function (l) { return /rating\.php\?go_rate=4&news_id=5653&skin=\w+&user_hash=[0-9a-f]+/.test(l); })); assert.equal(S.rates[0].score, 0, 'на Shikimori не ушло');
  assert.equal(await page.locator('.big .star.f').count(), 0); assert.equal(await page.textContent('.big .dim'), 'На AnimeJoy 2.6 · твоя 4');
  await page.locator('.little .star').nth(6).click(); await page.waitForTimeout(150); assert.equal(S.rates[0].score, 0); await page.locator('.little .star').nth(6).click(); await page.waitForTimeout(2200); assert.equal(S.rates[0].score, 7); assert.equal(votes(), 1);
  assert.equal(await page.textContent('.little .dim'), 'На Shikimori 7.94 · твоя 7'); await page.locator('.little .star').nth(9).click(); assert(/10 из 10 вместо 7/.test(await page.textContent('.little .dim'))); await shot('21-rated'); await page.locator('.little .star').nth(9).click(); await page.waitForTimeout(2200); assert.equal(S.rates[0].score, 10);
  // просмотренное целиком не понижаем; незнакомый тайтл не угадываем, а спрашиваем
  S.rates[0].status = 'completed'; S.rates[0].episodes = 12; await page.evaluate(function () { return Shiki.sync(true); }); var nlog = S.log.length;
  await page.evaluate(function () { Shiki.watched({ id: '5653', title: 'x', original: 'Hyouken no Majutsushi ga Sekai wo Suberu II' }, 2); Shiki.watched({ id: '1', title: 'Неведомое', original: 'Unknown' }, 3); }); await page.waitForTimeout(3500);
  assert(!S.log.slice(nlog).some(function (l) { return /^(PATCH|POST)/.test(l); }), 'лишнего не отправили'); assert.equal(await page.evaluate(function () { return Shiki.asks({ id: '1' }); }), true);
  await page.evaluate(function () { return Shiki.choose({ id: '1' }, 0); }); assert.equal(await page.evaluate(function () { return localStorage.shikiQueue; }), '{}');
  await page.evaluate(function () { Nav.back(); }); await page.waitForTimeout(300); assert(/all/.test(await page.getAttribute('.seen-n[data-of="5653"]', 'class')));
  await page.locator('header >> text=tester').click(); await page.waitForTimeout(200); await shot('22-account'); await page.evaluate(function () { Nav.back(); });
  await page.click('[aria-label="Настройки"]'); await page.click('.form .tab:has-text("Память")'); assert(/Кэш приложения: 0,\d\d МБ/.test(await page.textContent('.form'))); await shot('23-cache'); await page.click('text=Сбросить кэш'); await page.waitForTimeout(200);
  assert(await page.evaluate(function () { return !localStorage['list:'] && !!localStorage.cookies && !!localStorage.pos && !!localStorage.shikiToken; }), 'вход и просмотренное целы'); await page.waitForTimeout(800); await page.evaluate(function () { Nav.back(); }); await page.waitForTimeout(200);
  // популярное, случайное, похожее
  delay = 60;
  await page.click('.tab:has-text("Популярное")'); await page.waitForTimeout(500); assert.equal(await page.locator('.grid .card').count(), 5); assert(/^https/.test(await page.locator('.grid .card img').first().getAttribute('src')));
  var n0 = log.length; await page.click('.tab:has-text("Случайное")'); await page.waitForSelector('.grid .card'); await page.waitForTimeout(400); var rnd = log.slice(n0).filter(function (l) { return /^GET \/page\/\d+\//.test(l); }); console.log('случайные страницы', rnd.length, rnd[0]); assert(rnd.length > 0);
  await page.click('.tab:has-text("Новое")'); await page.waitForTimeout(400); await shot('16-tabs'); await page.locator('.card').first().click(); await page.waitForSelector('.similar .card'); assert(await page.locator('.similar .card').count() >= 4);
  await page.evaluate(function () { Nav.focus(document.querySelectorAll('.similar .card')[1]); }); await page.waitForTimeout(200); await shot('17-similar'); await page.evaluate(function () { Nav.back(); }); await page.waitForTimeout(200);
  // со страницы сайта в приложение не попадает ничего, кроме веб-адресов
  assert.deepEqual(await page.evaluate(function () { return Site._playlists('<div class="playlists-lists"><li data-id="0_0">A</li></div><div class="playlists-videos"><li data-id="0_0" data-file="javascript:alert(1)">1 серия</li><li data-id="0_0" data-file=" JavaScript:alert(1)">2 серия</li><li data-id="0_0" data-file="file:///etc/passwd">3 серия</li><li data-id="0_0" data-file="//ok.ru/x">4 серия</li></div>').map(function (g) { return g.episodes.map(function (e) { return e.url; }); }); }), [['https://ok.ru/x']]);
  // команды вкладками: 18 плееров это 3 вкладки по 6
  nested = true; await page.locator('.screen:not([hidden]) >> nth=0').evaluate(function () { Nav.back(); }); await page.waitForTimeout(300); await page.locator('.grid .card').first().click(); await page.waitForSelector('.teams .tab');
  assert.equal(await page.locator('.teams .tab').count(), 3); assert.equal(await page.locator('.chips .chip').count(), 6); assert.equal(await page.locator('.ep').count(), 12);
  await page.click('.chip:has-text("VK")'); await page.click('.teams .tab:has-text("Команда Б")'); assert.equal(await page.textContent('.chip.on'), 'VK'); assert.equal(await page.locator('.ep').count(), 8); await shot('30-teams');
  nested = false; await page.evaluate(function () { Nav.back(); }); await page.waitForTimeout(300);
  // оценки на постере: AnimeJoy из списка, Shikimori из своего списка или поиском; закладка; «только закладки»
  await page.waitForFunction(function () { return document.querySelectorAll('.grid .avg.by-shiki').length >= 2; }, null, { timeout: 25000 });
  var av = function (id) { return page.evaluate(function (id) { return [].map.call(document.querySelectorAll('.grid .avgs[data-of="' + id + '"] .avg'), function (x) { return x.className.split(' ').pop().slice(3) + x.lastChild.textContent; }).join(' '); }, id); };
  assert.equal(await av('5653'), 'joy2.6 shiki7.94'); console.log('оценки', await page.evaluate(function () { return [].map.call(document.querySelectorAll('.grid .avgs'), function (x) { return x.textContent; }).join(' | '); }));
  assert(await page.evaluate(function () { return [].some.call(document.querySelectorAll('.grid .avg.by-shiki'), function (x) { return /6\.21$/.test(x.textContent); }); }), 'тайтл не из списка, 6.21 без хвоста');
  // после перезапуска оценки берутся из памяти, без запросов
  var had = await page.evaluate(function () { return Object.keys(JSON.parse(localStorage.shikiAvg)).length; }), asked = S.log.length; assert(had >= 5, 'запомнено ' + had);
  await page.waitForFunction(function () { return Object.keys(JSON.parse(localStorage.shikiAvg)).length >= 8; }, null, { timeout: 20000 }); await page.waitForTimeout(1500); asked = S.log.length;
  await page.reload(); await page.waitForSelector('.grid .avg.by-shiki'); assert(await page.evaluate(function () { return document.querySelectorAll('.grid .avg.by-shiki').length; }) >= 2); await page.waitForTimeout(3000);
  var again = S.log.slice(asked).filter(function (l) { return /api\/animes/.test(l); }); assert.deepEqual(again, [], 'повторных запросов нет');
  assert.equal(await page.locator('.plan').count(), 0); S.rates[0].status = 'planned'; S.rates[0].episodes = 0; await page.evaluate(function () { return Shiki.sync(true); });
  assert.equal(await page.locator('.grid .plan').count(), 1); await shot('32-plan');
  var only = async function () { await page.click('[aria-label="Настройки"]'); await page.click('.form .tab:has-text("Вид")'); await page.click('text=Показывать только закладки'); await shot('33-view'); await page.evaluate(function () { Nav.back(); }); await page.waitForTimeout(1200); };
  await only(); assert.deepEqual(await page.evaluate(function () { return [].filter.call(document.querySelectorAll('.grid .card'), function (c) { return !c.hidden; }).map(function (c) { return c.dataset.id; }); }), ['5653']); await only();
  S.rates[0].status = 'completed'; S.rates[0].episodes = 12; await page.evaluate(function () { return Shiki.sync(true); }); assert.equal(await page.locator('.plan').count(), 0, 'просмотрено: закладки нет');
  // метка «всё вышло»
  assert(await page.evaluate(function () { return [].every.call(document.querySelectorAll('.grid .count'), function (b) { var m = b.textContent.match(/(\d+) из (\d+)/); return !(m && +m[1] >= +m[2]) || !!b.querySelector('.out'); }); })); assert(await page.locator('.grid .out').count() > 0); assert(await page.locator('.grid .count:not(:has(.out))').count() > 0);
  // настройки «Вид»: скрыть просмотренные и вышедшие
  var vis = function () { return page.evaluate(function () { return [].filter.call(document.querySelectorAll('.screen:not([hidden]) .grid .card'), function (c) { return !c.hidden; }).map(function (c) { var b = c.querySelector('.count'); return c.dataset.id + (b && b.querySelector('.out') ? 'F' : ''); }); }); };
  var opt = async function (t) { await page.click('[aria-label="Настройки"]'); await page.click('.form .tab:has-text("Вид")'); await page.click('text=' + t); await shot('27-view'); await page.evaluate(function () { Nav.back(); }); await page.waitForTimeout(900); };
  var v0 = await vis(); assert(v0.indexOf('5653F') >= 0);
  await opt('Скрывать просмотренные'); var v1 = await vis(); assert.equal(v1.length, v0.length - 1); assert(v1.indexOf('5653F') < 0); assert(/Ещё 1 скрыто настройками вида/.test(await page.textContent('.screen:not([hidden]) > .status')));
  await shot('34-off'); await page.click('.status .btn:has-text("Показать")'); await page.waitForTimeout(200); assert.equal((await vis()).length, v0.length); assert.equal(await page.evaluate(function () { return document.activeElement.dataset.id; }), '5653'); await page.click('.tab:has-text("Новое")'); await page.waitForTimeout(900);
  await opt('Скрывать полностью вышедшие'); var v2 = await vis(); assert(v2.length > 0 && v2.every(function (x) { return !/F/.test(x); }), JSON.stringify(v2)); await shot('26-home');
  await page.click('.tab:has-text("Завершённые")'); await page.waitForTimeout(900); var v3 = await vis(); assert(v3.some(function (x) { return /F/.test(x); }) && v3.indexOf('5653F') < 0);
  await page.click('.tab:has-text("Новое")'); await page.waitForTimeout(500); await opt('Скрывать просмотренные'); await opt('Скрывать полностью вышедшие'); assert.equal((await vis()).length, v0.length); assert(!/скрыто/.test(await page.textContent('.screen:not([hidden]) > .status')));
  // число на нике: досмотрено, значит пусто; вышло больше, чем просмотрено, значит 1
  assert.equal(await page.locator('.who .pill').count(), 0); S.rates[0].status = 'watching'; S.rates[0].episodes = 11; await page.evaluate(function () { return Shiki.sync(true); });
  assert.equal(await page.textContent('.who .pill'), '1'); assert(log.some(function (l) { return l === 'GET /ongoing/'; }));
  await shot('29-pill'); await page.click('.who'); await page.click('text=Новые серии: 1'); await page.waitForTimeout(200); assert.equal(await page.locator('.screen:not([hidden]) .card').count(), 1); await page.evaluate(function () { Nav.back(); }); await page.waitForTimeout(200); await page.evaluate(function () { Nav.back(); }); await page.waitForTimeout(200);
  S.rates[0].episodes = 12; await page.evaluate(function () { return Shiki.sync(true); }); assert.equal(await page.locator('.who .pill').count(), 0, 'всё вышедшее просмотрено');
  // настройки: восемь фонов и «Без фона», выбор переживает перезапуск
  await page.click('[aria-label="Настройки"]'); assert.equal(await page.locator('.chip').count(), 9);
  for (var sc of ['Весна', 'Лето', 'Осень', 'Зима', 'Грусть', 'Веселье', 'Космос']) { await page.click('.chip:has-text("' + sc + '")'); await page.waitForTimeout(150); assert(await page.locator('#waves').isVisible()); }
  await shot('14-settings'); await page.click('.chip:has-text("Без фона")'); await page.waitForTimeout(150); assert(await page.locator('#waves').isHidden());
  await page.reload(); await page.waitForSelector('.card'); await page.waitForTimeout(300); assert(await page.locator('#waves').isHidden(), 'настройка запомнилась');
  await page.click('[aria-label="Настройки"]'); await page.click('.chip:has-text("Осень")'); await page.waitForTimeout(150); assert(await page.locator('#waves').isVisible()); await page.evaluate(function () { Nav.back(); });
  // сессия умерла: пускаем обратно только через вход; потом выход из аккаунта
  await page.waitForFunction(function () { return !!localStorage.ongoing; }); await page.waitForTimeout(300);
  delay = 60; await page.evaluate(function () { localStorage.cookies = '{}'; }); await page.click('.tab:has-text("OVA")'); await page.waitForSelector('.form');
  assert(/завершил сессию/.test(await page.textContent('.msg'))); assert.equal(await page.locator('.card').count(), 0);
  await page.fill('input[type=text]', 'tester'); await page.fill('input[type=password]', 'good'); await K('Enter'); await page.waitForSelector('.card');
  await page.locator('header >> text=tester').click(); await page.click('text=Выйти'); await page.waitForSelector('.form input'); await page.waitForTimeout(200); await shot('11-gate');
  assert(!/dle_user_id/.test(await page.evaluate(function () { return JSON.stringify(localStorage); }))); assert.equal(await page.locator('.card').count(), 0);
  assert.deepEqual(errs, []); console.log('ВСЁ ПРОШЛО');
  await browser.close(); srv.close(); shi.close();
});
