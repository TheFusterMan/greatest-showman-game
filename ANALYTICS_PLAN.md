# План аналитики: The Greatest Showman

**Версия игры:** `0.8.0-alpha`  
**Счётчик Яндекс.Метрики:** `114793212` (только сборка `web`)\
**Ссылка на игру:** https://thefusterman.github.io/greatest-showman-game/

---

## 1. Вопросы к игре

1. Сколько игроков проходят обучение до конца, а сколько пропускают или уходят на этом этапе?
2. Какой процент дэшей, сделанных игроками, успешные и как часто включается казуальный режим?
3. На какой из 4 фаз чаще всего заканчивается попытка, и доходят ли игроки до победы на 20-м софите?
4. Какие улучшения в «Гримёрке» покупают и используют чаще всего?
5. Начинают ли игроки новую попытку после поражения, и сколько забегов в среднем делают за одну сессию?

---

## 2. Общий контекст (в каждом событии)

- `game_version` — версия сборки (`0.8.0-alpha`)
- `session_id` — ID текущей сессии вкладки
- `device` — устройство (`desktop` | `mobile`)

Персональные данные и покадровые координаты `(x, y)` не собираются.

---

## 3. Карта событий и параметры

| Событие                   | Момент отправки                                       | Параметры                                                                                                                                                                                 | Вопрос |
| ------------------------- | ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| `tutorial_started`        | Старт `TutorialScene`                                 | —                                                                                                                                                                                         | 1      |
| `tutorial_step_completed` | Прохождение шага обучения                             | `step` (`1..4`)                                                                                                                                                                           | 1      |
| `tutorial_finished`       | Финиш или пропуск обучения                            | `outcome` (`completed` \| `skipped`), `last_step` (`1..4`), `duration_sec`                                                                                                                | 1      |
| `run_started`             | Старт забега в `GameScene`                            | `run_id`, `source` (`menu` \| `tutorial` \| `retry_button` \| `retry_space`), `run_number`, `style_id`, `upgrades_levels`                                                                 | 4, 5   |
| `casual_mode_toggled`     | Переключение режима (`[C]` или кнопкой)               | `run_id`, `enabled` (`true` \| `false`), `stage` (`1..4`)                                                                                                                                 | 2      |
| `phase_2_reached`         | Сбор 5-го софита                                      | `run_id`, `duration_sec`                                                                                                                                                                  | 3      |
| `phase_3_reached`         | Сбор 12-го софита                                     | `run_id`, `duration_sec`                                                                                                                                                                  | 3      |
| `phase_4_reached`         | Сбор 20-го софита                                     | `run_id`, `duration_sec`                                                                                                                                                                  | 3      |
| `victory_reached`         | Выбор на экране победы (20-й софит)                   | `run_id`, `choice` (`finish` \| `endless_bish`), `applause`, `duration_sec`                                                                                                               | 3      |
| `game_over`               | Проигрыш или выход с победой (строго 1 раз до сброса) | `run_id`, `stage`, `act`, `spotlights_caught`, `applause`, `duration_sec`, `outcome` (`defeat` \| `defeat_in_endless` \| `victory_exit` \| `endless_exit`), `dashes_total`, `dashes_on_beat`, `used_casual` | 2, 3   |
| `upgrade_bought`          | Покупка улучшения в «Гримёрке»                        | `upgrade_id` (`extraLife` \| `magnet` \| `bonusMaster` \| `rhythmGrace`), `new_level` (`1..3`), `cost`                                                                                    | 4      |
| `style_selected`          | Покупка или выбор амплуа в меню                       | `style_id` (`CLASSIC` \| `DANCER` \| `DISCO`), `action` (`unlocked` \| `selected`)                                                                                                        | 4      |

_(Дэши агрегируются в счётчики `dashes_total` и `dashes_on_beat` и уходят один раз в `game_over`, чтобы не спамить событиями.)_

---

## 4. Ожидаемый порядок событий

**Первый заход / с обучением:**  
`tutorial_started` → `tutorial_step_completed (1..4)` → `tutorial_finished` → `run_started (source: tutorial)` → `[phase_2_reached]` → `[phase_3_reached]` → `[phase_4_reached / victory_reached]` → `game_over`

**Повторные забеги и прокачка:**  
`upgrade_bought` / `style_selected` → `run_started (source: menu | retry_button | retry_space)` → `[casual_mode_toggled]` → `...` → `game_over`

---

## 5. Результаты проверки

- **Локально (`npm run dev`):** события пишутся в консоль с префиксом `[analytics]`; при недоступности `window.ym` игра работает без ошибок (`try/catch`).
- **На GitHub Pages (`?_ym_debug=1`):** подтверждена отправка `PageView` и `Reach goal` для всех 12 целей на счётчик `114793212`.
- **В отчётах Яндекс.Метрики (`01.12–15.12.2026`):** зафиксированы данные по всем 12 целям (`18` посетителей, `23` визита, `92` запуска забегов).
