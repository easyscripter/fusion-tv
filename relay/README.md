# FusionTV QR/Log Relay для Yandex Cloud Functions

Замена `ntfy.sh` (который начал возвращать `403` на кросс-доменные `POST`/`PUT` из браузера).
Работает в РФ/СНГ без Cloudflare, на бесплатном лимите Yandex Cloud Functions + Object Storage.

## Настройка за 5 минут

1. **Создайте приватный бакет** в Yandex Object Storage (например, `fusiontv-qr-relay`).
   - В разделе **Жизненный цикл** (Lifecycle) добавьте правило: удалять объекты с префиксом `relay/` через `1` день.
2. **Создайте сервисный аккаунт** (например, `fusiontv-relay`) и выдайте ему роль **`storage.editor`** на созданный бакет.
3. **Создайте функцию** в Yandex Cloud Functions:
   - Среда выполнения: **Node.js 22**.
   - Точка входа: `index.handler`.
   - Файл: `relay/index.js`.
   - Сервисный аккаунт: `fusiontv-relay`.
   - Переменная окружения: `BUCKET=fusiontv-qr-relay` (опционально `TTL_SEC=3600`).
   - Включите **Публичная функция** и скопируйте её **HTTPS-ссылку** вида `https://functions.yandexcloud.net/<ID>`.
4. *(Опционально для красивых путей `/{topic}` и `/{topic}/json`)* — создайте **API Gateway** со спецификацией:
   ```yaml
   openapi: 3.0.0
   info:
     title: FusionTV Relay
     version: 1.0.0
   paths:
     /{topic}:
       options:
         x-yc-apigateway-integration:
           type: cloud_functions
           function_id: <FUNCTION_ID>
       post:
         x-yc-apigateway-integration:
           type: cloud_functions
           function_id: <FUNCTION_ID>
       get:
         x-yc-apigateway-integration:
           type: cloud_functions
           function_id: <FUNCTION_ID>
     /{topic}/json:
       options:
         x-yc-apigateway-integration:
           type: cloud_functions
           function_id: <FUNCTION_ID>
       get:
         x-yc-apigateway-integration:
           type: cloud_functions
           function_id: <FUNCTION_ID>
   ```
   *(Либо передавайте `?topic=...` напрямую в `https://functions.yandexcloud.net/<FUNCTION_ID>` — обработчик `relay/index.js` понимает оба варианта.)*
5. Пришлите получившийся URL, и мы заменим `ntfy.sh` в `ui.js`, `send.html` и `log.html`.
