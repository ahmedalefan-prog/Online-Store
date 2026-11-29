---
name: platformio-project
description: Standard PlatformIO firmware layout for ESP32 projects — device/sim/native environments, OTA partition table, watchdog, non-blocking main loop, serial markers for simulation, and Unity unit tests. Use when creating or restructuring firmware/, or when a build or test environment fails.
---

# PlatformIO project standard

Start every firmware from `templates/`. Copy, then adapt; do not rewrite the structure from scratch.

```
cp -r .claude/skills/platformio-project/templates/. firmware/
cp -r .claude/skills/ota-rollback/templates/lib/. firmware/lib/
```

## Layout

```
firmware/
  platformio.ini        envs: device, sim, native
  partitions.csv        4 MB: two 1.875 MB OTA slots + small FS + coredump
  include/config.h      pins and constants (from hardware/pinout.md only)
  src/main.cpp          thin: setup, loop, wiring of modules
  lib/core_*/           pure C++ logic, NO Arduino.h — unit-testable on native
  lib/hw_*/             hardware and network code (Arduino / ESP-IDF)
  test/test_*/          Unity tests, run with `pio test -e native`
```

**The split matters:** every decision (thresholds, state machines, parsing, retry timing, version compare, OTA health gate) lives in `core_*` so it can be tested in CI without hardware. `hw_*` stays thin.

## Environments

| env | Purpose | Command |
|---|---|---|
| `device` | Real board | `pio run -e device` |
| `sim` | Wokwi image: `SIM_MODE` defined (Wokwi-GUEST Wi-Fi, no provisioning) | `pio run -e sim` |
| `native` | Unit tests on the CI machine | `pio test -e native` |

Change `board` to match the chosen module (`esp32dev`, `esp32-s3-devkitc-1`, `esp32-c3-devkitm-1`). For other flash sizes, regenerate `partitions.csv`: app slots must start on 64 KB (0x10000) boundaries and the table must end exactly at the flash size.

Pin the platform version (`espressif32 @ x.y.z`) — never leave it floating; a platform update can silently change the Arduino core and ESP-IDF APIs. The template pins 6.9.0 (Arduino core 2.0.x, ESP-IDF 4.4). Watchdog, ADC and timer APIs differ on Arduino core 3.x / ESP-IDF 5; if you upgrade, record it in an ADR.

## Mandatory patterns

- **No `delay()` in application logic.** Use `millis()` timers or FreeRTOS tasks. `delay()` is acceptable only inside OTA download and blocking init.
- **Watchdog:** `enableLoopWDT()` in `setup()`; FreeRTOS tasks add themselves with `esp_task_wdt_add(NULL)` and call `esp_task_wdt_reset()` each iteration.
- **Serial markers** (parsed by Wokwi scenarios and remote logs) — exact prefixes:
  - `BOOT OK fw=<version>` once setup completes
  - `TELEMETRY {json}` every reading
  - `EVENT <name> {json}` for state changes (alarm, actuator on/off, fault)
  - `ERROR <module> <message>`
- **Firmware version** comes from `build_flags` (`-DFW_VERSION=\"x.y.z\"`), set by CI from the git tag.
- **No credentials in source.** `SIM_MODE` uses the public `Wokwi-GUEST` network; real devices use provisioning + NVS.
- **Warnings:** `-Wall -Wextra` on; project code must compile without warnings (library warnings are tolerated).

## Unit tests

Each `test/test_<name>/test_main.cpp` includes only `core_*` headers. See `templates/test/test_core/test_main.cpp`. Test the boundaries: exact threshold, just above/below, invalid input, timer wrap-around of `millis()` (use `uint32_t` subtraction: `now - last >= interval`).

## Done checklist

- [ ] `pio run -e device` — report flash and RAM %
- [ ] `pio run -e sim`
- [ ] `pio test -e native` — all pass
- [ ] No warnings from `src/` and `lib/core_*`, `lib/hw_*`
