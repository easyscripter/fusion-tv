# FusionTV — Анонимная статистика (Yandex Cloud Functions)

Простой приватный HTML-дашборд на тех же **Yandex Object Storage** и сервисном аккаунте `fusiontv-relay`.

## Настройка

1. Создайте функцию **`fusiontv-stats`** в Yandex Cloud Functions:
   - Среда выполнения: **Node.js 22**.
   - Точка входа: `index.handler`.
   - Файл: `stats/index.js`.
   - Сервисный аккаунт: `fusiontv-relay` (роль `storage.editor`).
   - Переменные окружения:
     - `BUCKET=fusiontv-qr-relay`
     - `ADMIN_KEY=<придумайте длинный случайный пароль>`
   - Включите **Публичная функция**.
2. Откройте дашборд в браузере:
   `https://functions.yandexcloud.net/<FUNCTION_ID>?key=<ADMIN_KEY>&days=14`
   *(или добавьте `&format=json` для JSON).*
3. Пришлите URL функции — подключим её в `ui.js` (с сохранением тумблера «Анонимная статистика» в «О плагине»).
