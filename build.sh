#!/bin/sh
# Собирает один файл плагина: QR-библиотека (MIT) + ядро + интерфейс.
set -e
cd "$(dirname "$0")"
QR="${QR_LIB:-vendor/qrcode.js}"
{
  echo 'window.IptvQR = (function(){'; cat "$QR"; echo 'return qrcode; })();'
  cat core.js player.js ui.js
} > iptv.js
node --check iptv.js && echo "built iptv.js ($(wc -c < iptv.js) bytes)"
