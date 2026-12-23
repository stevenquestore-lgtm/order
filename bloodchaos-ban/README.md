# BLOODCHAOS — основное Android-приложение

Этот каталог содержит исходники **основного приложения BLOODCHAOS**, которое распространяется как Android APK и обновляется через встроенный механизм обновлений.

## Единственный источник production APK

- Android-проект: `bloodchaos-ban/`
- Исходники Android: `bloodchaos-ban/app/`
- Package ID: `com.bloodchaos.ban`
- Версия хранится в `app/build.gradle`
- Опубликованный манифест автообновления: `latest.json`
- Production workflow: [`.github/workflows/bloodchaos-ban.yml`](../.github/workflows/bloodchaos-ban.yml)
- GitHub Releases: [BLOODCHAOS releases](https://github.com/stevenquestore-lgtm/order/releases)

**Только workflow `Build and publish BLOODCHAOS Android updates` публикует production APK и обновляет `latest.json`.** Его запуск выполняется вручную (`workflow_dispatch`).

## Остальные workflows — не production-релиз

| Workflow | Назначение | Публикует production APK |
|---|---|---|
| `bloodchaos-ban.yml` | Подписанная сборка, Release и updater manifest | **Да** |
| `bloodchaos-validation.yml` | Тесты, синтаксис, debug и release-candidate проверки | Нет |
| `bloodchaos-ban/.github/workflows/android-apk.yml` | Вложенный файл-шаблон; GitHub Actions его не загружает из-за расположения вне корневого `.github/workflows` | Нет |
| `.github/workflows/android-apk.yml` | Отдельный BLOODCHAOS ORDER prototype | Нет |

Debug APK для проверки собирается внутри `bloodchaos-validation.yml`. Вложенный файл `bloodchaos-ban/.github/workflows/android-apk.yml` не является активным workflow. Артефакты с пометками `debug`, `validation` или `candidate` не являются обновлением для всех пользователей.

## Структура

- `app/src/main/java/` — Android Activity и VPN-служба.
- `app/src/main/assets/www/` — интерфейс и JavaScript-модули приложения.
- `supabase/` — SQL-схема, миграции и серверные материалы BAN.
- `latest.json` — опубликованная версия, ссылка, размер и SHA-256 APK.

## Product surface

- HIKARI remains in its current place as the voice/text assistant with avatar and customization.
- The standalone BLOOD AI screen and old BLOOD PASS page are retired from the app shell; HIKARI keeps using the existing server AI endpoint as its backend.
- Old companion status/history UI is hidden. Legacy save/sync code and data remain for compatibility; no user progress or cosmetics are deleted.
- XP-to-BC conversion is not part of this cleanup and must be handled as a separate backward-compatible economy step.

## Supabase

Production Supabase project ref: `xqesmgtcxzafhsclwway`.

В клиентском APK разрешён только публичный publishable/anon key. Service-role и secret keys нельзя помещать в APK, репозиторий или клиентский код.

**Важно:** GitHub Actions проверяет часть SQL на синтаксис, но production workflow не разворачивает SQL-миграции автоматически. Не запускай `schema.sql` поверх действующей базы и не сбрасывай проект ради синхронизации файлов миграций. История миграций проходит отдельную сверку; см. [`BLOODCHAOS_MIGRATION_RECONCILIATION.md`](../BLOODCHAOS_MIGRATION_RECONCILIATION.md).

## Правила сохранности

- Не удалять и не пересоздавать таблицы с аккаунтами, BCoin, исследованиями, комнатами, наградами или сохранениями без отдельного согласованного плана.
- Не менять package ID и signing identity production-приложения.
- Не публиковать debug APK как production.
- Считать сборку проверенной на устройстве только после реального теста на Android.

## Audio playback lifecycle

- Tik Blood releases its own soundtrack and both video decoders whenever its screen is left or the app is backgrounded.
- BLOODCHAOS MUSIC keeps its user-started playlist active while the Android app is backgrounded; the WebView event loop remains active so the player can automatically advance to the next shuffled track after `ended`.
- When the music player is idle, Android continues to pause the WebView and its timers normally.
