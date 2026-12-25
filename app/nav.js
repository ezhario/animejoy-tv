// Фокус: стрелки, ОК и указка пульта. Экраны лежат стопкой, «Назад» идёт через history.
var Nav = (function () {
  var stack = [], root = document.getElementById('screens');

  function top() { return stack[stack.length - 1]; }
  function visible(el) { return el.offsetParent !== null && !el.disabled; }
  function items() { var t = top(); return t ? [].filter.call(t.el.querySelectorAll('.f'), visible) : []; }

  function focus(el, quiet) {
    if (!el) return;
    el.focus({ preventScroll: true });
    if (!quiet) el.scrollIntoView({ block: el.dataset.block || 'center', inline: 'nearest' });
    var t = top(); if (t) t.last = el;
  }

  function move(dir) {
    var cur = document.activeElement, list = items();
    if (list.indexOf(cur) < 0) return focus(top().last && visible(top().last) ? top().last : list[0]);
    var a = cur.getBoundingClientRect(), best = null, score = Infinity;
    list.forEach(function (el) {
      if (el === cur) return;
      var b = el.getBoundingClientRect(), main, cross;
      if (dir === 'left' || dir === 'right') {
        main = dir === 'right' ? b.left - a.right : a.left - b.right;
        cross = Math.max(0, Math.max(a.top, b.top) - Math.min(a.bottom, b.bottom));
        if (cross > 0) return; // вбок только в пределах строки
        if (main < -4) return;
        cross = Math.abs(a.top - b.top) * 0.1;
      } else {
        main = dir === 'down' ? b.top - a.bottom : a.top - b.bottom;
        if (main < -4) return;
        cross = Math.max(0, Math.max(a.left, b.left) - Math.min(a.right, b.right)) + Math.abs(a.left - b.left) * 0.2;
      }
      var s = Math.max(0, main) * 3 + cross;
      if (s < score) { score = s; best = el; }
    });
    if (dir === 'right' && cur.dataset.side !== undefined) best = top().el.querySelector('.ep.last') || top().el.querySelector('.ep') || best;
    // Слева от списка в той же строке ничего нет: идём к боковой кнопке, если она есть.
    if (!best && dir === 'left') best = list.filter(function (el) { return el !== cur && el.dataset.side !== undefined; })[0] || null;
    if (best) focus(best);
    else if (dir === 'down' || dir === 'up') top().el.scrollTop += dir === 'down' ? 300 : -300; // дальше только текст: просто листаем
  }

  function push(screen) {
    if (top()) top().el.hidden = true;
    stack.push(screen);
    root.appendChild(screen.el);
    if (stack.length > 1) history.pushState({ depth: stack.length }, '');
    focus(screen.el.querySelector('.f[data-first]') || items()[0], true);
  }

  // Убирает все экраны и начинает с нового: назад к ним кнопкой не вернуться.
  function reset(screen) {
    while (stack.length) { var s = stack.pop(); if (s.close) s.close(); s.el.remove(); }
    push(screen);
  }

  function pop() {
    if (stack.length < 2) return;
    var s = stack.pop();
    if (s.close) s.close();
    s.el.remove();
    var t = top();
    t.el.hidden = false;
    if (t.show) t.show();
    if (top() !== t) return;
    focus(t.last && visible(t.last) ? t.last : items()[0]);
  }

  // «Назад» приходит двумя путями. Пока фокус у нас, это клавиша 461, и экран закрываем сами. Если фокус внутри
  // чужого плеера, клавишу мы не видим, и webOS делает шаг назад по истории, отсюда popstate.
  // Номера экранов по истории не считаем: плееры добавляют туда свои записи, и они переживают закрытие плеера.
  var BACK = 461, handled = 0;
  function backKey() {
    handled = Date.now();
    if (stack.length > 1) return pop();
    try { (window.webOSSystem || window.PalmSystem).platformBack(); } catch (e) {}
  }
  window.addEventListener('popstate', function () { if (Date.now() - handled > 500) pop(); });

  var DIRS = { 37: 'left', 38: 'up', 39: 'right', 40: 'down' };
  document.addEventListener('keydown', function (e) {
    var t = top();
    if (!t) return;
    if (e.keyCode === BACK) { e.preventDefault(); backKey(); return; }
    if (t.key && t.key(e)) { e.preventDefault(); return; }
    var a = document.activeElement, input = a && a.tagName === 'INPUT';
    if (DIRS[e.keyCode]) {
      // В поле ввода стрелки вбок двигают курсор; вправо с конца текста переходит на соседнюю кнопку.
      if (input && (e.keyCode === 37 || (e.keyCode === 39 && a.selectionStart < a.value.length))) return;
      e.preventDefault(); move(DIRS[e.keyCode]);
    }
  });
  var mx = -1, my = -1;
  document.addEventListener('mousemove', function (e) {
    // Когда страница прокручивается под неподвижной указкой, браузер тоже шлёт события; их не слушаем.
    if (e.clientX === mx && e.clientY === my) return;
    mx = e.clientX; my = e.clientY;
    // Пока набирают текст, указка фокус не забирает: иначе прячется экранная клавиатура.
    if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
    var f = e.target.closest && e.target.closest('.f');
    if (f && !visible(f)) return;
    if (f && f.tagName !== 'INPUT' && f !== document.activeElement) focus(f, true);
  });

  return { push: push, reset: reset, back: pop, focus: focus, top: top };
})();

function h(tag, props) {
  var el = document.createElement(tag);
  Object.keys(props || {}).forEach(function (k) {
    var v = props[k];
    if (v === null || v === undefined || v === false) return;
    if (k === 'on') Object.keys(v).forEach(function (ev) { el.addEventListener(ev, v[ev]); });
    else if (k === 'text') el.textContent = v;
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, v === true ? '' : v);
  });
  for (var i = 2; i < arguments.length; i++) [].concat(arguments[i]).forEach(function (c) { if (c) el.appendChild(c); });
  return el;
}
function spin(el) { el.textContent = ''; el.appendChild(h('i', { class: 'spinner', role: 'progressbar', 'aria-label': 'Загрузка' })); }
function toast(msg, ms) {
  var t = document.getElementById('toast');
  t.textContent = msg; t.className = 'on';
  clearTimeout(toast.t); toast.t = setTimeout(function () { t.className = ''; }, ms || 3000);
}
