// Ищет в домашней сети устройства с открытым портом Developer Mode (9922). Печатает IP, по одному в строке.
var net = require('net'), os = require('os');
var PORT = Number(process.env.TV_PORT || 9922), hosts = {};
var ifs = os.networkInterfaces();
Object.keys(ifs).forEach(function (n) {
  ifs[n].forEach(function (a) {
    if ((a.family !== 'IPv4' && a.family !== 4) || a.internal) return;
    if (!/^(192\.168|10|172\.(1[6-9]|2\d|3[01]))\./.test(a.address) || /^(utun|tun|tap|bridge|docker)/.test(n)) return;
    var base = a.address.split('.').slice(0, 3).join('.');
    for (var i = 1; i < 255; i++) hosts[base + '.' + i] = 1;
  });
});
var list = Object.keys(hosts);
function worker() {
  var ip = list.shift();
  if (!ip) return;
  var s = net.connect({ host: ip, port: PORT }), over = false;
  function end(ok) { if (over) return; over = true; s.destroy(); if (ok) console.log(ip); worker(); }
  s.setTimeout(1500, function () { end(false); });
  s.on('connect', function () { end(true); });
  s.on('error', function () { end(false); });
}
for (var w = 0; w < 64; w++) worker();
