// Свой плеер для прямых ссылок и окно для чужих плееров.
var Player = (function () {
  function fmt(s) {
    s = Math.max(0, Math.floor(s || 0));
    var hh = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60;
    return (hh ? hh + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (x < 10 ? '0' : '') + x;
  }

  // Движки. У всех один интерфейс: play, pause, seek(сек), destroy; о событиях сообщают через on(имя, данные):
  // ready, time {time, duration}, playing, paused, waiting, ended, error, deaf (чужой плеер не слушает команды).
  // У телевизора один аппаратный декодер: новому видео даём время, пока освободится старое, а при ошибке пробуем ещё раз.
  var freedAt = 0;
  function videoEngine(url, on) {
    var v = h('video', { autoplay: true }), dead = false, retried = false, timer = 0;
    function load() { if (!dead) { v.src = url; play(); } }
    function tick() { on('time', { time: v.currentTime, duration: v.duration || 0 }); }
    v.addEventListener('loadedmetadata', function () { on('ready'); });
    v.addEventListener('timeupdate', tick);
    v.addEventListener('seeked', tick);
    v.addEventListener('playing', function () { on('playing'); });
    v.addEventListener('waiting', function () { on('waiting'); });
    v.addEventListener('pause', function () { if (!dead) on('paused'); });
    v.addEventListener('ended', function () { on('ended'); });
    v.addEventListener('error', function () {
      if (dead || !v.getAttribute('src')) return;
      if (!retried) { retried = true; timer = setTimeout(load, 1000); return; }
      var e = v.error || {};
      on('error', 'код ' + (e.code || '?') + (e.message ? ', ' + e.message : ''));
    });
    v.addEventListener('click', function () { on('click'); });
    function play() { var p = v.play(); if (p) p.catch(function () {}); }
    if (Date.now() - freedAt < 1000) timer = setTimeout(load, 600); else load();
    return { el: v, play: play, pause: function () { v.pause(); }, seek: function (t) { v.currentTime = t; },
      destroy: function () { dead = true; clearTimeout(timer); freedAt = Date.now(); v.pause(); v.removeAttribute('src'); v.load(); } };
  }

  // guard запрещает плееру уводить приложение на другую страницу и открывать окна браузера.
  function embed(url, guard) { return h('iframe', { sandbox: guard ? 'allow-scripts allow-same-origin allow-forms allow-presentation' : null, src: url, allow: 'autoplay; fullscreen; encrypted-media', allowfullscreen: true }); }

  // Плеер, который добавил записи в историю, ломает «Назад» (так делает Mail). У такого забираем фокус:
  // указка работает и без него, а кнопки пульта снова видим мы.
  function keepBack(f, always) {
    var base = history.length, bad = !!always || base >= 50; // 50 записей предел, дальше длина не растёт
    var t = setInterval(function () {
      if (history.length !== base) bad = true;
      if (bad && document.activeElement === f) { f.blur(); window.focus(); }
    }, 300);
    return { focus: function () { if (!bad) f.focus(); }, stop: function () { clearInterval(t); } };
  }

  var vkLib = null;
  function loadVk() {
    if (!vkLib) vkLib = new Promise(function (ok, no) {
      var s = h('script', { src: 'https://vk.com/js/api/videoplayer.js' });
      s.onload = function () { if (window.VK && window.VK.VideoPlayer) ok(); else no(); };
      s.onerror = no;
      document.head.appendChild(s);
    }).catch(function () { vkLib = null; throw new Error('no vk'); });
    return vkLib;
  }
  // Официальный интерфейс встроенного плеера VK Видео
  function vkEngine(url, on) {
    var u = new URL(url); u.searchParams.set('js_api', '1'); u.searchParams.set('autoplay', '1');
    var f = embed(u.href), p = null, dead = false, alive = false, dur = 0;
    var timer = setTimeout(function () { if (!alive && !dead) on('deaf'); }, 15000);
    function num(x) { x = Number(x); return isFinite(x) ? x : 0; }
    function tell(name, s) {
      if (dead) return;
      if (!alive) { alive = true; clearTimeout(timer); on('ready'); }
      if (s && num(s.duration)) dur = num(s.duration);
      if (name) on(name);
    }
    loadVk().then(function () {
      if (dead) return;
      p = window.VK.VideoPlayer(f);
      // С автозапуском ВК включает видео без звука, а нажатие M в чужое окно не передать, поэтому просим звук командой.
      function loud() { try { if (p.unmute) p.unmute(); if (p.setVolume) p.setVolume(1); } catch (e) {} }
      p.on('inited', function (s) { tell('', s); p.play(); loud(); });
      p.on('timeupdate', function (s) { tell('', s); if (s && !dead) on('time', { time: num(s.time), duration: dur }); });
      p.on('started', function (s) { tell('playing', s); loud(); setTimeout(function () { if (!dead) loud(); }, 1500); });
      p.on('resumed', function (s) { tell('playing', s); });
      p.on('paused', function (s) { tell('paused', s); });
      p.on('ended', function (s) { tell('ended', s); });
      p.on('error', function () { if (!dead) on('deaf'); });
    }).catch(function () { clearTimeout(timer); if (!dead) on('deaf'); });
    return { el: f, play: function () { if (p) p.play(); }, pause: function () { if (p) p.pause(); }, seek: function (t) { if (p) p.seek(t); },
      destroy: function () { dead = true; clearTimeout(timer); try { if (p && p.destroy) p.destroy(); } catch (e) {} } };
  }

  // Чужие плееры, которыми управляют через postMessage. Протокол OK взят из открытого проекта
  // romagny13/link-player, официально он не описан и может поменяться.
  // cmd(имя, сек) -> сообщение плееру; read(сообщение) -> [событие, число] или null.
  var PJS = {
    cmd: function (n, x) { return n === 'seek' ? { api: 'seek', set: x } : { api: n }; },
    poll: ['time', 'duration'],
    read: function (d) {
      if (typeof d.event !== 'string') return null;
      var n = [d.answer, d[d.event], d.data, d.info].map(function (x) { return typeof x === 'string' && x ? Number(x) : x; })
        .filter(function (x) { return typeof x === 'number' && isFinite(x); })[0];
      return [{ start: 'playing', play: 'playing', pause: 'paused', end: 'ended', finish: 'ended', buffering: 'waiting', buffered: 'playing', time: 'time', duration: 'duration' }[d.event] || '', n];
    }
  };
  var OKRU = {
    query: { autoplay: '1' },
    loud: [{ action: 'unmute' }, { action: 'volume', value: 1 }], // громкость у OK от 0 до 1
    volume: function (d) { return d.event === 'mute' ? 0 : d.event === 'volumechange' ? (d.muted ? 0 : Number(d.volume)) : NaN; },
    cmd: function (n, x) { return n === 'seek' ? { action: 'seek', time: x } : { action: n }; },
    read: function (d) {
      if (typeof d.event !== 'string') return null;
      return [{ started: 'playing', resumed: 'playing', paused: 'paused', ended: 'ended', timeupdate: 'time' }[d.event] || '', Number(d.time), Number(d.duration)];
    }
  };
  function messageEngine(proto) {
    return function (url, on) {
      var u = new URL(url);
      Object.keys(proto.query || {}).forEach(function (k) { u.searchParams.set(k, proto.query[k]); });
      var f = embed(u.href), dead = false, alive = false, dur = 0;
      function send(n, x) { if (f.contentWindow) f.contentWindow.postMessage(proto.cmd(n, x), u.origin); }
      function loud() { if (!dead && f.contentWindow) (proto.loud || []).forEach(function (m) { f.contentWindow.postMessage(m, u.origin); }); }
      // OK может сбросить громкость после старта или рекламы: первые 20 секунд просмотра повторяем, пока он сам не сообщит о максимуме.
      var loudDone = false, vol = NaN, loudTimer = 0;
      function insist() {
        var left = 10; loud(); clearInterval(loudTimer);
        loudTimer = setInterval(function () { if (dead || left-- <= 0) return clearInterval(loudTimer); if (!(vol >= 0.99)) loud(); }, 2000);
      }
      function listen(e) {
        if (dead || e.source !== f.contentWindow) return;
        var d = e.data;
        if (typeof d === 'string') { try { d = JSON.parse(d); } catch (x) { return; } }
        var m = d && typeof d === 'object' ? proto.read(d) : null;
        if (!m) return;
        var nv = proto.volume ? proto.volume(d) : NaN;
        if (isFinite(nv)) vol = nv;
        if (!alive) { alive = true; clearTimeout(timer); on('ready'); loud(); }
        // Только при первом запуске: дальше громкость в руках зрителя.
        if (m[0] === 'playing' && !loudDone) { loudDone = true; insist(); }
        if (m[0] === 'duration' && m[1] > 0) dur = m[1];
        else if (m[0] === 'time') { if (m[2] > 0) dur = m[2]; if (isFinite(m[1])) on('time', { time: m[1], duration: dur }); }
        else if (m[0] && m[0] !== 'duration') on(m[0]);
      }
      window.addEventListener('message', listen);
      var poll = setInterval(function () {
        if (!alive) send('play');
        (proto.poll || []).forEach(function (n) { if (n !== 'duration' || !dur) send(n); });
      }, 1000);
      var timer = setTimeout(function () { if (!dead && !alive) on('deaf'); }, 15000);
      return { el: f, play: function () { send('play'); }, pause: function () { send('pause'); }, seek: function (x) { send('seek', x); },
        destroy: function () { dead = true; clearInterval(loudTimer); clearInterval(poll); clearTimeout(timer); window.removeEventListener('message', listen); } };
    };
  }

  // Этими плеерами удобнее управлять их собственными кнопками; мы только запоминаем место и включаем следующую серию.
  function native(ep) { return !ep.direct && /^https:\/\/([^\/]+\.)?((vk|vkvideo)\.(com|ru)|fsst\.online|ok\.ru)\//.test(ep.url); }

  function engineFor(ep) {
    if (ep.direct) return videoEngine;
    if (/^https:\/\/([^\/]+\.)?(vk|vkvideo)\.(com|ru)\/video_ext\.php/.test(ep.url)) return vkEngine;
    if (/^https:\/\/([^\/]+\.)?fsst\.online\//.test(ep.url)) return messageEngine(PJS);
    if (/^https:\/\/([^\/]+\.)?ok\.ru\/videoembed\//.test(ep.url)) return messageEngine(OKRU);
    return null;
  }

  // opts: {title, episodes, index, onProgress(ep, pos, dur), startAt(ep)}
  function open(opts) {
    var index = opts.index, src = 0, quality = null, tried = {}, target = null, seekT, hideT, saved = 0, closed = false;
    var eng = null, time = 0, dur = 0, paused = false, startPos = 0, raw = false, byHand = false, finished = false, guard = null;
    var holder = h('div', { class: 'p-holder' });
    var name = h('div', { class: 'p-name' }), clock = h('div', { class: 'p-time' });
    var fill = h('div', { class: 'p-fill' }), bar = h('div', { class: 'p-bar' }, fill);
    var state = h('div', { class: 'p-state' });
    var skip = h('button', { class: 'p-skip', text: 'Пропустить · ОК', hidden: true, on: { click: doSkip } });
    var bNext = h('button', { class: 'btn f', text: 'Следующая серия', on: { click: function () { go(index + 1); } } });
    var bSeen = h('button', { class: 'btn f', text: 'Просмотрено', on: { click: function () {
      bSeen.disabled = true;
      opts.mark(ep()).then(function () { bSeen.disabled = false; var had = document.activeElement === bSeen || document.activeElement === document.body && el.classList.contains('ui'); paintSeen(); if (had && !closed && bSeen.hidden) Nav.focus(row.querySelector('.f:not([hidden])'), true); });
    } } });
    function paintSeen() { bSeen.hidden = !(opts.canMark && opts.canMark(ep())); }
    var bPrev = h('button', { class: 'btn f', text: 'Предыдущая', on: { click: function () { go(index - 1); } } });
    var bQ = h('button', { class: 'btn f', on: { click: nextQuality } });
    var bSite = h('button', { class: 'btn f', on: { click: function () { if (ep().direct) { eng.pause(); frame(ep().url); } else { byHand = true; deaf(''); } } } });
    var row = h('div', { class: 'p-row' }, bNext, bSeen, bPrev, bQ, bSite);
    var panel = h('div', { class: 'p-panel' }, name, h('div', { class: 'p-line' }, bar, clock), row);
    var el = h('section', { class: 'player' }, holder, state, skip, panel);

    function ep() { return opts.episodes[index]; }
    function list() { return ep().direct ? ep().direct.sources : [{ q: '', url: ep().url }]; }
    function inRow() { return row.contains(document.activeElement); }

    function show(stay) {
      if (raw) return;
      el.classList.add('ui');
      clearTimeout(hideT);
      if (!stay) hideT = setTimeout(function () { if (!paused && !inRow()) el.classList.remove('ui'); }, 3500);
    }
    function report(force) {
      if (!dur || (raw && !native(ep())) || (!force && Math.abs(time - saved) < 10)) return;
      saved = time;
      opts.onProgress(ep(), time, dur);
    }
    function start(at) {
      var s = list()[src];
      if (eng) eng.destroy();
      holder.textContent = ''; spin(state);
      time = 0; dur = 0; paused = false; startPos = at; finished = false;
      bQ.textContent = 'Качество: ' + s.q;
      bQ.hidden = list().length < 2;
      bSite.textContent = ep().direct ? 'Плеер сайта' : 'Управлять указкой';
      var mine = eng = engineFor(ep())(s.url, function (type, data) { 
        if (closed || eng !== mine) return;
        if (native(ep())) return handleNative(type, data);
        if (raw && !byHand && type === 'ready') { raw = false; eng.el.blur(); window.focus(); } // отозвался с опозданием
        if (!raw) handle(type, data);
      });
      holder.appendChild(eng.el);
      paint();
      raw = byHand = native(ep());
      if (raw) {
        skip.hidden = true; el.classList.remove('ui');
        if (guard) guard.stop();
        var g = guard = keepBack(mine.el);
        mine.el.addEventListener('load', function () { state.textContent = ''; g.focus(); });
        g.focus();
      }
    }
    function handleNative(type, data) {
      if (type === 'time') {
        time = data.time; dur = data.duration || dur;
        if (dur && startPos) { var p = startPos; startPos = 0; if (p > 5 && p < dur - 20 && Math.abs(time - p) > 5) { time = p; return eng.seek(p); } }
        report(false);
      }
      if (type === 'paused') report(true);
      if (type === 'ended') ended();
    }
    function ended() {
      if (finished) return;
      finished = true;
      if (dur) { time = dur; report(true); }
      if (index + 1 < opts.episodes.length) go(index + 1, true); else Nav.back();
    }
    function handle(type, data) {
      if (type === 'time') {
        time = data.time; dur = data.duration || dur;
        if (dur && startPos) { var p = startPos; startPos = 0; if (p > 5 && p < dur - 20 && Math.abs(time - p) > 5) return seekTo(p); }
        if (!paused && time > 0 && state.firstChild) state.textContent = '';
        paint(); report(false);
      }
      if (type === 'playing') { paused = false; state.textContent = ''; show(); }
      if (type === 'waiting') spin(state);
      if (type === 'paused') { paused = true; state.textContent = ''; report(true); show(true); }
      if (type === 'click') toggle();
      if (type === 'ended') ended();
      if (type === 'deaf') deaf('Плеер пока не отвечает на команды с пульта. Управляй указкой.');
      if (type === 'error') failed(data);
    }
    function failed(why) {
      tried[src] = true;
      for (var i = 0; i < list().length; i++) if (!tried[i]) {
        toast('Качество ' + list()[src].q + ' не открылось (' + why + '), включаю ' + list()[i].q, 12000);
        var at = time || startPos || opts.startAt(ep()); src = i;
        quality = list()[i].q;
        return start(at);
      }
      state.textContent = 'Видео не открылось (' + why + '). Попробуй «Плеер сайта» или другой плеер.';
      show(true); Nav.focus(bSite, true);
    }
    // Чужой плеер остаётся как есть, наша оболочка убирается и отдаёт ему пульт.
    function deaf(msg) {
      report(true);
      raw = true; state.textContent = ''; skip.hidden = true; el.classList.remove('ui');
      if (msg) toast(msg);
      eng.el.focus();
    }
    function go(i, done) {
      if (i < 0 || i >= opts.episodes.length) return;
      if (!done) report(true);
      index = i; tried = {}; target = null; saved = 0;
      src = pick();
      name.textContent = opts.title + ' · ' + ep().name;
      bNext.hidden = index + 1 >= opts.episodes.length;
      bPrev.hidden = index === 0; paintSeen();
      if (document.activeElement) document.activeElement.blur();
      start(opts.startAt(ep())); show();
    }
    // Каждый просмотр начинается с лучшего качества; выбранное вручную держится, пока плеер не закрыли.
    function pick() {
      var best = 0;
      list().forEach(function (s, i) { if ((parseInt(s.q, 10) || 0) > (parseInt(list()[best].q, 10) || 0)) best = i; });
      var own = quality ? list().findIndex(function (s) { return s.q === quality; }) : -1;
      return own >= 0 ? own : best;
    }
    function nextQuality() {
      var at = time || startPos;
      src = (src + 1) % list().length;
      quality = list()[src].q; tried = {};
      start(at);
    }
    function toggle() { if (paused) { paused = false; eng.play(); } else { paused = true; eng.pause(); } show(paused); }
    function seekTo(t) { time = t; eng.seek(t); paint(); }
    function seek(d) {
      if (!dur) return;
      target = Math.min(dur - 1, Math.max(0, (target === null ? time : target) + d));
      paint(); show();
      clearTimeout(seekT);
      seekT = setTimeout(function () { var t = target; target = null; seekTo(t); }, 350); // копим быстрые нажатия
    }
    function skipActive() {
      var s = ep().direct && ep().direct.skip;
      return s && time >= s[0] && time < Math.min(s[1], s[0] + 12);
    }
    function doSkip() { seekTo(ep().direct.skip[1]); }
    function paint() {
      var t = target === null ? time : target;
      fill.style.width = (dur ? t / dur * 100 : 0) + '%';
      clock.textContent = fmt(t) + ' / ' + fmt(dur);
      skip.hidden = !skipActive();
    }
    // Щелчок указкой внутри чужого плеера уводит туда фокус; возвращаем, чтобы кнопки пульта слушались нас.
    function refocus() { setTimeout(function () { if (!closed && !raw && eng && document.activeElement === eng.el) { eng.el.blur(); window.focus(); } }, 50); }

    window.addEventListener('blur', refocus);
    el.addEventListener('mousemove', function () { show(); });
    bar.addEventListener('click', function (e) {
      var r = bar.getBoundingClientRect();
      if (dur) seekTo((e.clientX - r.left) / r.width * dur);
    });

    Nav.push({
      player: true, el: el,
      close: function () { report(true); closed = true; clearTimeout(seekT); clearTimeout(hideT); window.removeEventListener('blur', refocus); if (guard) guard.stop(); eng.destroy(); },
      key: function (e) {
        var k = e.keyCode;
        if (raw) { if (guard) guard.focus(); else eng.el.focus(); return false; }
        if (k === 415) { if (paused) toggle(); return true; }
        if (k === 19) { if (!paused) toggle(); return true; }
        if (k === 10252 || k === 179) { toggle(); return true; }
        if (k === 413) { Nav.back(); return true; }
        if (k === 417) { seek(30); return true; }
        if (k === 412) { seek(-30); return true; }
        if (inRow()) {
          show();
          if (k === 38) { document.activeElement.blur(); return true; }
          return k === 40;
        }
        if (k === 13) { if (skipActive()) doSkip(); else toggle(); return true; }
        if (k === 37) { seek(-10); return true; }
        if (k === 39) { seek(10); return true; }
        if (k === 38) { show(); return true; }
        if (k === 40) { paintSeen(); show(true); Nav.focus(row.querySelector('.f:not([hidden])'), true); return true; }
        return false;
      }
    });
    go(index);
  }

  function frame(url) {
    var mail = /^https:\/\/my\.mail\.ru\//.test(url); // Mail по нажатию Play открывал браузер
    var f = embed(url, mail), g;
    Nav.push({ player: true, el: h('section', { class: 'player' }, f), close: function () { g.stop(); }, key: function () { g.focus(); return false; } });
    g = keepBack(f, mail);
    f.addEventListener('load', g.focus);
    g.focus();
  }

  return { open: open, frame: frame, supports: function (ep) { return !!engineFor(ep); } };
})();
