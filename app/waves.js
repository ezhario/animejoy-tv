// Живые фоны. Рисуются в половинном размере 20 раз в секунду, растягиваются и чуть размываются стилем.
// Под видео и при выборе «Без фона» не рисуются совсем. Все сцены тусклые: фон не должен спорить с содержимым.
var Waves = (function () {
  var W = 960, H = 540, FRAME = 50, wake = null, TAU = Math.PI * 2;
  var c = document.getElementById('waves'), g = c.getContext('2d', { alpha: false });
  c.width = W; c.height = H;

  function rnd(i, k) { var x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); } // постоянное «случайное» число для частицы
  function wrap(v, max, pad) { var m = max + pad * 2; return ((v % m) + m) % m - pad; }
  function sky(stops) { var s = g.createLinearGradient(0, 0, 0, H); stops.forEach(function (x) { s.addColorStop(x[0], x[1]); }); return s; }
  function fill(s) { g.globalAlpha = 1; g.fillStyle = s; g.fillRect(0, 0, W, H); }
  function dot(x, y, r) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
  function glow(x, y, r, rgb, a) {
    var s = g.createRadialGradient(x, y, 0, x, y, r);
    s.addColorStop(0, 'rgba(' + rgb + ',' + a + ')'); s.addColorStop(1, 'rgba(' + rgb + ',0)');
    g.fillStyle = s; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Холм: плавный силуэт от нижнего края
  function hill(base, amp, k, shift, color) {
    g.fillStyle = color; g.beginPath(); g.moveTo(0, H);
    for (var x = 0; x <= W; x += 24) g.lineTo(x, base + amp * Math.sin(x * k + shift) + amp * .4 * Math.sin(x * k * 2.3 + shift * 2));
    g.lineTo(W, H); g.fill();
  }
  function each(n, f) { for (var i = 0; i < n; i++) f(i); }

  var S = {
    waves: { name: 'Волны', sky: sky([[0, '#0a1730'], [.55, '#081120'], [1, '#0a1a33']]), draw: function (t) {
      var R = [
        { rgb: '58,140,236', y: .44, a: 62, k1: .0034, k2: .0071, s: .034, w: 150, n: 18, o: .20 },
        { rgb: '110,200,246', y: .74, a: 48, k1: .0042, k2: .0083, s: -.026, w: 105, n: 13, o: .17 }
      ];
      g.lineWidth = 1;
      R.forEach(function (b, n) {
        for (var l = 0; l < b.n; l++) {
          var p = l / (b.n - 1) - .5, e = Math.abs(p) * 2;
          g.strokeStyle = 'rgba(' + b.rgb + ',' + (b.o * (.35 + 1.25 * e * e)).toFixed(3) + ')';
          g.beginPath();
          for (var x = 0; x <= W; x += 16) g.lineTo(x, H * b.y + b.a * Math.sin(x * b.k1 + t * b.s * 2 + n * 2.1) + b.a * .35 * Math.sin(x * b.k2 - t * b.s * 3 + n)
            + b.w * (.2 + .8 * Math.sin(x * .0037 + t * b.s * 1.3 + n * 1.9)) * p);
          g.stroke();
        }
      });
    } },

    spring: { name: 'Весна', sky: sky([[0, '#1d1426'], [.6, '#241a2b'], [1, '#1a1620']]), draw: function (t) { // лепестки сакуры
      glow(W * .78, H * .1, 330, '226,140,176', .13);
      each(46, function (i) {
        var z = .4 + rnd(i, 1) * .6, x = wrap(rnd(i, 2) * W + t * 13 * z + 26 * Math.sin(t * .35 + i), W, 20), y = wrap(rnd(i, 3) * H + t * 15 * z, H, 20), r = 7 * z;
        g.save(); g.translate(x, y); g.rotate(i + t * .3 * (rnd(i, 4) - .5) * 3); g.scale(1, .35 + .6 * Math.abs(Math.sin(t * .4 + i)));
        g.globalAlpha = .16 + .24 * z; g.fillStyle = i % 3 ? '#e8a3bd' : '#f3cdd9';
        g.beginPath(); g.moveTo(0, r); g.bezierCurveTo(-r * 1.2, 0, -r * .7, -r * 1.2, 0, -r * .7); g.bezierCurveTo(r * .7, -r * 1.2, r * 1.2, 0, 0, r); g.fill(); g.restore();
      });
    } },

    summer: { name: 'Лето', sky: sky([[0, '#0b1a24'], [.55, '#12281f'], [1, '#0c1a10']]), draw: function (t) { // светлячки над лугом
      glow(W * .2, H * .78, 420, '214,190,92', .10);
      hill(H * .80, 16, .006, 1, '#0e2016'); hill(H * .88, 12, .009, 4, '#0a180f');
      g.strokeStyle = '#13291a'; g.lineWidth = 2;
      each(90, function (i) { var x = i * W / 90 + rnd(i, 1) * 8, h = 22 + rnd(i, 2) * 40, b = 7 * Math.sin(t * .5 + x * .012); g.beginPath(); g.moveTo(x, H); g.quadraticCurveTo(x, H - h * .6, x + b, H - h); g.stroke(); });
      each(26, function (i) {
        var x = rnd(i, 3) * W + 60 * Math.sin(t * .11 * (1 + rnd(i, 4)) + i), y = H * (.35 + rnd(i, 5) * .55) + 34 * Math.sin(t * .15 + i * 2), a = Math.pow(Math.max(0, Math.sin(t * (.35 + rnd(i, 6) * .3) + i * 3)), 2);
        glow(x, y, 20, '224,232,120', .42 * a); g.fillStyle = 'rgba(240,246,180,' + (.6 * a).toFixed(2) + ')'; dot(x, y, 1.6);
      });
    } },

    autumn: { name: 'Осень', sky: sky([[0, '#1f1510'], [.6, '#2a1a10'], [1, '#17100c']]), draw: function (t) { // листья
      glow(W * .85, H * .15, 380, '222,128,48', .14);
      var C = ['#b5622a', '#8f3b1e', '#c08a35', '#7a4a24'];
      each(30, function (i) {
        var z = .45 + rnd(i, 1) * .55, sw = Math.sin(t * .4 + i * 1.7), x = wrap(rnd(i, 2) * W + t * 9 * z + 42 * sw, W, 30), y = wrap(rnd(i, 3) * H + t * 14 * z + 6 * Math.cos(t * .8 + i), H, 30), r = 13 * z;
        g.save(); g.translate(x, y); g.rotate(sw * .9 + i); g.scale(1, .45 + .5 * Math.abs(Math.cos(t * .3 + i)));
        g.globalAlpha = .22 + .26 * z; g.fillStyle = C[i % 4]; g.beginPath(); g.moveTo(-r, 0); g.quadraticCurveTo(0, -r * .85, r, 0); g.quadraticCurveTo(0, r * .85, -r, 0); g.fill();
        g.strokeStyle = 'rgba(20,10,6,.6)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-r * 1.35, 0); g.lineTo(r * .8, 0); g.stroke(); g.restore();
      });
    } },

    winter: { name: 'Зима', sky: sky([[0, '#0c1522'], [.6, '#152233'], [1, '#1b2a3b']]), draw: function (t) { // снег и сугробы
      glow(W * .22, H * .16, 260, '190,214,236', .10);
      hill(H * .86, 18, .005, 2, '#1c2c3e'); hill(H * .93, 12, .008, 5, '#223448');
      each(130, function (i) {
        var z = .25 + rnd(i, 1) * .75, x = wrap(rnd(i, 2) * W + t * 5 * z + 20 * Math.sin(t * .25 + i), W, 6), y = wrap(rnd(i, 3) * H + t * 20 * z, H, 6);
        g.globalAlpha = .10 + .36 * z * z; g.fillStyle = '#dbe8f4'; dot(x, y, .8 + 2 * z);
      });
    } },

    sad: { name: 'Грусть', sky: sky([[0, '#12161c'], [.7, '#1a2028'], [1, '#10141a']]), draw: function (t) { // дождь и круги на воде
      g.strokeStyle = '#8fa3b8'; g.lineWidth = 1;
      each(95, function (i) {
        var z = .35 + rnd(i, 1) * .65, y = wrap(rnd(i, 3) * H + t * 210 * z, H * .84, 40), x = wrap(rnd(i, 2) * W - y * .07, W, 10);
        g.globalAlpha = .07 + .15 * z; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 2.4 * z, y + 30 * z); g.stroke();
      });
      each(16, function (i) {
        var life = t * .38 + rnd(i, 4), n = Math.floor(life), p = life - n, x = rnd(i + n * 17, 5) * W, y = H * (.84 + rnd(i + n * 13, 6) * .14);
        g.globalAlpha = .28 * (1 - p); g.beginPath(); g.ellipse(x, y, 4 + 46 * p, 1.2 + 9 * p, 0, 0, TAU); g.stroke();
      });
    } },

    fun: { name: 'Веселье', sky: sky([[0, '#1a1330'], [.6, '#1f1534'], [1, '#141026']]), draw: function (t) { // шары и конфетти
      var C = ['236,92,122', '250,186,72', '92,200,170', '96,150,244', '190,120,240'];
      each(13, function (i) {
        var z = .5 + rnd(i, 1) * .5, r = 34 * z, x = rnd(i, 2) * W + 22 * Math.sin(t * .25 + i), y = H - wrap(rnd(i, 3) * H + t * 11 * z, H, 90), a = .10 + .13 * z;
        g.globalAlpha = 1; g.fillStyle = 'rgba(' + C[i % 5] + ',' + a.toFixed(2) + ')'; g.beginPath(); g.ellipse(x, y, r, r * 1.2, 0, 0, TAU); g.fill();
        g.strokeStyle = 'rgba(255,255,255,.10)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y + r * 1.2); g.quadraticCurveTo(x + 9 * Math.sin(t * .6 + i), y + r * 1.8, x, y + r * 2.5); g.stroke();
        g.fillStyle = 'rgba(255,255,255,.09)'; g.beginPath(); g.ellipse(x - r * .35, y - r * .5, r * .16, r * .3, .5, 0, TAU); g.fill();
      });
      each(54, function (i) {
        var x = rnd(i, 5) * W + 14 * Math.sin(t * .5 + i), y = wrap(rnd(i, 6) * H + t * (9 + 12 * rnd(i, 7)), H, 10);
        g.save(); g.translate(x, y); g.rotate(t * .4 + i); g.scale(1, Math.abs(Math.sin(t * .7 + i)) + .1); g.fillStyle = 'rgba(' + C[i % 5] + ',.34)'; g.fillRect(-4, -2.5, 8, 5); g.restore();
      });
    } },

    space: { name: 'Космос', sky: sky([[0, '#07080f'], [.5, '#0b0c18'], [1, '#07070d']]), draw: function (t) { // звёзды, туманности, редкий метеор
      glow(W * .28 + 24 * Math.sin(t * .03), H * .4, 340, '96,66,168', .17); glow(W * .76 + 24 * Math.cos(t * .025), H * .66, 300, '34,110,140', .14);
      g.fillStyle = '#dfe6ff';
      each(190, function (i) {
        var z = rnd(i, 1), x = wrap(rnd(i, 2) * W - t * (.6 + 2.4 * z), W, 3), y = rnd(i, 3) * H;
        g.globalAlpha = (.12 + .5 * z * z) * (.65 + .35 * Math.sin(t * (.5 + rnd(i, 4)) + i)); dot(x, y, .5 + 1.2 * z * z);
      });
      var n = Math.floor(t / 14), p = (t / 14 - n) * 9; // раз в 14 секунд
      if (p < 1) { var x = (.2 + .7 * rnd(n, 8)) * W - 260 * p, y = rnd(n, 9) * H * .5 + 120 * p; g.globalAlpha = .5 * Math.sin(p * Math.PI); g.strokeStyle = '#dfe6ff'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 70, y - 32); g.stroke(); }
    } }
  };

  function current() { var v = Site.load('waves', 'waves'); return v === 'off' ? 'off' : S[v] ? v : 'waves'; }
  function tick() {
    var id = current(), top = Nav.top(), off = id === 'off' || document.hidden || !!(top && (top.player || top.dark));
    c.hidden = off;
    if (!off) { fill(S[id].sky); S[id].draw(Date.now() / 1000 % 100000); g.globalAlpha = 1; }
    wake = setTimeout(function () { requestAnimationFrame(tick); }, off ? 500 : FRAME);
  }
  tick();
  return { list: Object.keys(S).map(function (k) { return [k, S[k].name]; }).concat([['off', 'Без фона']]), current: current,
    set: function (v) { Site.save('waves', v); clearTimeout(wake); tick(); } };
})();
