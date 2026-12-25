var Service = require('webos-service');
var client = require('./http');

var service = new Service('ru.ezhario.animejoy.service');

['request', 'shikimori'].forEach(function (name) {
service.register(name, function (message) {
  client[name](message.payload || {}, function (err, res) {
    if (err) message.respond({ returnValue: false, errorText: err.message || String(err) });
    else message.respond(Object.assign({ returnValue: true }, res));
  });
});
});
