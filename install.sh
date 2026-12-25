#!/bin/bash
# Сборка и установка на телевизор LG: bash install.sh
set -e
cd "$(dirname "$0")"
command -v npx >/dev/null || { echo "Нужен Node.js: https://nodejs.org"; exit 1; }
ares() { local tool="$1"; shift; npx -y -p @webos-tools/cli@3.2.6 "ares-$tool" "$@"; }
DEV=animejoytv

build() { rm -f ./*.ipk; ares package app service -o .; }
deploy() { ares install -d "$DEV" ./*.ipk && ares launch -d "$DEV" ru.ezhario.animejoy; }
version() { sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' app/appinfo.json; }

if [ "$1" = "--shikimori" ]; then node shiki-login.js; fi

echo "Собираю пакет…"
build

if [ "$1" = "--setup" ] || [ ! -f .tv ]; then
  echo
  echo "На телевизоре открой Developer Mode: включи Dev Mode Status, потом Key Server."
  read -r -p "Когда Key Server включён, нажми Enter. "
  echo "Ищу телевизор в сети…"
  FOUND="$(node find-tv.js)"
  if [ -n "$FOUND" ] && [ "$(echo "$FOUND" | wc -l)" -eq 1 ]; then
    IP="$FOUND"
    echo "Нашёл: ${IP}"
  else
    if [ -n "$FOUND" ]; then echo "Нашлось несколько устройств:"; echo "$FOUND"; else echo "Сам не нашёл."; fi
    read -r -p "IP-адрес телевизора с экрана Developer Mode: " IP
  fi
  read -r -p "Passphrase с экрана (регистр важен): " PASS
  ares setup-device -r "$DEV" >/dev/null 2>&1 || true
  ares setup-device -a "$DEV" -i "username=prisoner" -i "host=${IP}" -i "port=9922"
  ares novacom --getkey -d "$DEV" --passphrase "$PASS"
  echo "$IP" > .tv
fi

deploy
echo "Готово, стоит версия $(version). Если сменился IP или passphrase: bash install.sh --setup"

[ "$1" = "--watch" ] || exit 0
LAST="$(version)"
echo
echo "Слежу за новыми версиями. Не закрывай окно, остановить: Control+C."
while sleep 3; do
  NOW="$(version)"
  { [ -n "$NOW" ] && [ "$NOW" != "$LAST" ]; } || continue
  sleep 5 # остальные файлы могут ещё дописываться
  LAST="$NOW"
  echo "Новая версия ${NOW}, ставлю…"
  if build && deploy; then echo "Стоит версия ${NOW}."; else echo "Не получилось. Проверь, что телевизор включён; для повтора нажми Control+C и запусти снова."; fi
done
