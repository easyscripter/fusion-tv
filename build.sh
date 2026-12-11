#!/bin/sh
# Собирает один файл плагина: QR-библиотека (MIT) + ядро + плеер + спорт-центр + интерфейс.
set -e
cd "$(dirname "$0")"
QR="${QR_LIB:-vendor/qrcode.js}"
# из верхнего раздела CHANGELOG.md берётся версия плагина
grep -q '^## ' CHANGELOG.md || { echo 'CHANGELOG.md: нет разделов «## версия»' >&2; exit 1; }
{
  echo 'window.IptvQR = (function(){'; cat "$QR"; echo 'return qrcode; })();'
  node -e 'process.stdout.write("window.IptvChangelog = " + JSON.stringify(require("fs").readFileSync("CHANGELOG.md", "utf8")) + ";\n")'
  cat core.js player.js sport-core.js sport.js ui.js home.js
} > iptv.js
node --check iptv.js && echo "built iptv.js ($(wc -c < iptv.js) bytes)"
