window.STATE =
{
  "version": 2,
  "slug": "home-channels",
  "dir": "2026-12-11-home-channels",
  "title": "Каналы на главной Lampa",
  "mode": "semi",
  "depth": "normal",
  "tier": "T0",
  "briefFile": "2026-12-11-brief.md",
  "memoryFile": "AGENTS.md",
  "memoryOwner": "autopilot",
  "skillDir": "/Users/mac/.gemini/config/skills/autopilot",
  "baseCommit": "35fa24d",
  "startedAt": "2026-12-11T18:49:02+03:00",
  "updatedAt": "2026-12-11T19:15:24+03:00",
  "finishedAt": "2026-12-11T19:15:24+03:00",
  "stages": [
    {
      "id": "preflight",
      "status": "done",
      "startedAt": "2026-12-11T18:49:02+03:00",
      "finishedAt": "2026-12-11T18:49:14+03:00"
    },
    {
      "id": "manifest",
      "status": "done",
      "startedAt": "2026-12-11T18:49:14+03:00",
      "finishedAt": "2026-12-11T18:49:42+03:00"
    },
    {
      "id": "briefing",
      "status": "done",
      "startedAt": "2026-12-11T18:49:42+03:00",
      "finishedAt": "2026-12-11T18:51:53+03:00"
    },
    {
      "id": "spec",
      "status": "done",
      "startedAt": "2026-12-11T18:51:53+03:00",
      "finishedAt": "2026-12-11T18:55:56+03:00"
    },
    {
      "id": "plan",
      "status": "done",
      "startedAt": "2026-12-11T18:55:56+03:00",
      "finishedAt": "2026-12-11T18:57:37+03:00"
    },
    {
      "id": "build",
      "status": "done",
      "startedAt": "2026-12-11T18:57:37+03:00",
      "finishedAt": "2026-12-11T19:02:05+03:00"
    },
    {
      "id": "review",
      "status": "done",
      "startedAt": "2026-12-11T19:02:05+03:00",
      "finishedAt": "2026-12-11T19:08:58+03:00"
    },
    {
      "id": "final",
      "status": "done",
      "startedAt": "2026-12-11T19:08:58+03:00",
      "finishedAt": "2026-12-11T19:15:24+03:00"
    }
  ],
  "requirements": {
    "total": 5,
    "done": 5,
    "inTicket": 0,
    "inSpec": 0,
    "placeholder": 0,
    "deferred": 0,
    "dropped": 0
  },
  "tickets": [
    {
      "id": "01",
      "title": "Каналы FusionTV на главной странице Lampa",
      "requirements": [
        "R01",
        "R02",
        "R03i",
        "R04i",
        "R05i"
      ],
      "blockedBy": [],
      "wave": 1,
      "zone": [
        "ui.js",
        "home.js",
        "build.sh",
        "test-home.js"
      ],
      "review": "нет",
      "model": "сильная",
      "status": "done",
      "startedAt": "2026-12-11T18:57:43+03:00",
      "finishedAt": "2026-12-11T19:02:00+03:00",
      "retries": 0,
      "repairs": 0,
      "tests": {
        "passed": 4,
        "failed": 0
      },
      "commit": "e44b123"
    },
    {
      "id": "F1",
      "title": "Обновление фильтров и плейлиста для главной при смене настроек",
      "requirements": [
        "R04i",
        "R05i"
      ],
      "blockedBy": [],
      "wave": 2,
      "zone": [
        "ui.js",
        "test-home.js"
      ],
      "review": "да — ремонт ветки",
      "model": "сильная",
      "status": "done",
      "retries": 0,
      "repairs": 0,
      "startedAt": "2026-12-11T19:05:02+03:00",
      "finishedAt": "2026-12-11T19:08:53+03:00",
      "tests": {
        "passed": 4,
        "failed": 0
      },
      "commit": "20708b0"
    }
  ],
  "tests": {
    "passed": 4,
    "failed": 0
  },
  "debt": {
    "placeholders": [],
    "assumptions": [],
    "emptyEnv": []
  },
  "additions": [],
  "coverage": {
    "found": 0,
    "fixed": 0,
    "deferred": 0,
    "items": []
  },
  "concerns": [],
  "blind": {
    "checked": 5,
    "matched": 5,
    "mismatches": []
  },
  "beats": [
    "2026-12-11T18:49:02+03:00",
    "2026-12-11T18:49:14+03:00",
    "2026-12-11T18:49:37+03:00",
    "2026-12-11T18:49:42+03:00",
    "2026-12-11T18:49:59+03:00",
    "2026-12-11T18:51:53+03:00",
    "2026-12-11T18:55:51+03:00",
    "2026-12-11T18:55:56+03:00",
    "2026-12-11T18:56:30+03:00",
    "2026-12-11T18:56:35+03:00",
    "2026-12-11T18:56:40+03:00",
    "2026-12-11T18:57:32+03:00",
    "2026-12-11T18:57:37+03:00",
    "2026-12-11T18:57:43+03:00",
    "2026-12-11T19:02:00+03:00",
    "2026-12-11T19:02:05+03:00",
    "2026-12-11T19:04:56+03:00",
    "2026-12-11T19:05:02+03:00",
    "2026-12-11T19:07:50+03:00",
    "2026-12-11T19:07:56+03:00",
    "2026-12-11T19:08:53+03:00",
    "2026-12-11T19:08:58+03:00",
    "2026-12-11T19:14:12+03:00",
    "2026-12-11T19:14:18+03:00",
    "2026-12-11T19:15:24+03:00"
  ],
  "rev": 26,
  "waiting": null,
  "waits": [
    {
      "kind": "briefing",
      "from": "2026-12-11T18:49:59+03:00",
      "to": "2026-12-11T18:51:53+03:00"
    }
  ],
  "log": [
    {
      "t": "2026-12-11T18:49:02+03:00",
      "k": "init"
    },
    {
      "t": "2026-12-11T18:49:14+03:00",
      "k": "stage",
      "id": "manifest",
      "act": "start"
    },
    {
      "t": "2026-12-11T18:49:42+03:00",
      "k": "stage",
      "id": "briefing",
      "act": "start"
    },
    {
      "t": "2026-12-11T18:49:59+03:00",
      "k": "ask",
      "kind": "briefing",
      "note": "четыре вопроса — какие каналы, вид карточек, клик, позиция и настройки"
    },
    {
      "t": "2026-12-11T18:51:53+03:00",
      "k": "answered",
      "kind": "briefing"
    },
    {
      "t": "2026-12-11T18:51:53+03:00",
      "k": "gate",
      "g": "G1",
      "ok": false,
      "open": 5,
      "total": 5
    },
    {
      "t": "2026-12-11T18:51:53+03:00",
      "k": "stage",
      "id": "spec",
      "act": "start"
    },
    {
      "t": "2026-12-11T18:55:51+03:00",
      "k": "gate",
      "g": "G2",
      "ok": true,
      "found": 0,
      "fixed": 0,
      "deferred": 0
    },
    {
      "t": "2026-12-11T18:55:51+03:00",
      "k": "gate",
      "g": "G1",
      "ok": true,
      "open": 0,
      "total": 5
    },
    {
      "t": "2026-12-11T18:55:56+03:00",
      "k": "stage",
      "id": "plan",
      "act": "start"
    },
    {
      "t": "2026-12-11T18:56:30+03:00",
      "k": "tier",
      "v": "T0"
    },
    {
      "t": "2026-12-11T18:56:35+03:00",
      "k": "tickets",
      "n": 1
    },
    {
      "t": "2026-12-11T18:56:40+03:00",
      "k": "gate",
      "g": "G3",
      "ok": true,
      "problems": 0
    },
    {
      "t": "2026-12-11T18:57:37+03:00",
      "k": "stage",
      "id": "build",
      "act": "start"
    },
    {
      "t": "2026-12-11T18:57:43+03:00",
      "k": "ticket",
      "ids": [
        "01"
      ],
      "act": "start"
    },
    {
      "t": "2026-12-11T19:02:00+03:00",
      "k": "ticket",
      "ids": [
        "01"
      ],
      "act": "done",
      "tests": {
        "passed": 4,
        "failed": 0
      }
    },
    {
      "t": "2026-12-11T19:02:05+03:00",
      "k": "stage",
      "id": "review",
      "act": "start"
    },
    {
      "t": "2026-12-11T19:04:56+03:00",
      "k": "tickets",
      "n": 2
    },
    {
      "t": "2026-12-11T19:05:02+03:00",
      "k": "ticket",
      "ids": [
        "F1"
      ],
      "act": "start"
    },
    {
      "t": "2026-12-11T19:07:50+03:00",
      "k": "ticket",
      "ids": [
        "F1"
      ],
      "act": "done",
      "tests": {
        "passed": 4,
        "failed": 0
      }
    },
    {
      "t": "2026-12-11T19:07:56+03:00",
      "k": "ticket",
      "ids": [
        "F1"
      ],
      "act": "review"
    },
    {
      "t": "2026-12-11T19:08:53+03:00",
      "k": "ticket",
      "ids": [
        "F1"
      ],
      "act": "done",
      "tests": {
        "passed": 4,
        "failed": 0
      }
    },
    {
      "t": "2026-12-11T19:08:58+03:00",
      "k": "stage",
      "id": "final",
      "act": "start"
    },
    {
      "t": "2026-12-11T19:14:12+03:00",
      "k": "gate",
      "g": "G4",
      "ok": true,
      "checked": 5,
      "matched": 5
    },
    {
      "t": "2026-12-11T19:14:18+03:00",
      "k": "tests",
      "passed": 4,
      "failed": 0
    },
    {
      "t": "2026-12-11T19:15:24+03:00",
      "k": "finish",
      "result": "На главной странице Lampa отображаются избранные и недавние каналы FusionTV с карточками EPG, мгновенным запуском и настройками",
      "problems": 0
    }
  ],
  "reqList": [
    {
      "id": "R01",
      "text": "«отображения каналов на главной в lampa»",
      "status": "done"
    },
    {
      "id": "R02",
      "text": "«из плагина»",
      "status": "done"
    },
    {
      "id": "R03i",
      "text": "(подразумевается) запуск канала по клику/выбору с главной страницы Lampa",
      "status": "done"
    },
    {
      "id": "R04i",
      "text": "(подразумевается) какие каналы показывать и управление отображением на главной в настройках плагина",
      "status": "done"
    },
    {
      "id": "R05i",
      "text": "(подразумевается) безопасное поведение на главной при отсутствии/пустоте/загрузке плейлиста",
      "status": "done"
    }
  ],
  "gates": {
    "G1": {
      "ok": true,
      "at": "2026-12-11T18:55:51+03:00",
      "open": 0,
      "total": 5
    },
    "G2": {
      "ok": true,
      "at": "2026-12-11T18:55:51+03:00",
      "found": 0,
      "fixed": 0,
      "deferred": 0
    },
    "G3": {
      "ok": true,
      "at": "2026-12-11T18:56:40+03:00",
      "problems": 0
    },
    "G4": {
      "ok": true,
      "at": "2026-12-11T19:14:12+03:00",
      "checked": 5,
      "matched": 5
    }
  },
  "result": "На главной странице Lampa отображаются избранные и недавние каналы FusionTV с карточками EPG, мгновенным запуском и настройками",
  "blindRounds": 1
}
