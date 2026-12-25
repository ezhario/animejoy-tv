## Why
Mail и Dzen показывают рекламу внутри своих плееров. На компьютере её режет AdGuard, на телевизоре его нет.

## What Changes
- Найти способ не показывать рекламу в Mail и Dzen на уровне домашней сети или приложения.
- Если способа нет, оставить как есть: «Наш плеер» рекламы не показывает.

## Capabilities

### New Capabilities
Нет.

### Modified Capabilities
- `playback`: поведение Mail и Dzen при рекламе.

## Impact
Домашняя сеть или `app/player.js`. Публичный DNS AdGuard для Mail уже не помог.
