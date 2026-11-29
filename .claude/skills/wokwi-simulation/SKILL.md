---
name: wokwi-simulation
description: Simulating ESP32 firmware with Wokwi in CI — diagram.json wiring, wokwi.toml, automation scenarios that assert on serial output, and the GitHub Actions step. Use when creating sim/, writing simulation tests, or when the Wokwi CI step fails.
---

# Wokwi simulation

Simulation is how the team proves firmware behaviour without hardware, from a phone. It does not replace hardware testing: list what it cannot prove in the test report's "Needs real hardware" section.

Start from `templates/`:
```
mkdir -p sim/scenarios
cp .claude/skills/wokwi-simulation/templates/wokwi.toml sim/
cp .claude/skills/wokwi-simulation/templates/diagram.json sim/
cp .claude/skills/wokwi-simulation/templates/scenarios/smoke.yaml sim/scenarios/
```

## Files

- `sim/wokwi.toml` — points at the `sim` environment build (paths relative to `sim/`).
- `sim/diagram.json` — board, parts and wires. Must match `hardware/pinout.md` pin for pin; the hardware engineer owns it, the test engineer checks it.
- `sim/scenarios/*.yaml` — automation steps that wait for serial text and change part controls.

## diagram.json

Board types: `board-esp32-devkit-c-v4` (ESP32), `board-esp32-s3-devkitc-1`, `board-esp32-c3-devkitm-1`.
Common parts: `wokwi-dht22`, `board-ds18b20`, `wokwi-ntc-temperature-sensor`, `wokwi-potentiometer`, `wokwi-pushbutton`, `wokwi-slide-switch`, `wokwi-led`, `wokwi-resistor`, `wokwi-relay-module`, `wokwi-buzzer`, `wokwi-hc-sr04`, `wokwi-mpu6050`, `board-ssd1306`, `wokwi-photoresistor-sensor`.

Before using a part, open its page at https://docs.wokwi.com/parts/<part-type> and confirm: pin names, attributes (initial values), and which controls automation can change. Part support changes over time; never assume.

Every connection is `["part:PIN", "otherpart:PIN", "color", []]`. Always connect the serial monitor:
```json
["esp:TX", "$serialMonitor:RX", "", []], ["esp:RX", "$serialMonitor:TX", "", []]
```
Pin names on the ESP32 DevKit are the GPIO numbers as strings (`"esp:15"`), plus `3V3`, `GND.1`, `GND.2`, `VIN`.

Parts that do not exist in Wokwi (most industrial sensors, Modbus devices, current clamps): simulate them with a potentiometer on an ADC pin or a stub driver compiled only under `SIM_MODE`, and record the substitution.

## Scenarios

Firmware prints the markers defined in the `platformio-project` skill (`BOOT OK`, `TELEMETRY {json}`, `EVENT ...`, `ERROR ...`). Scenarios wait for them:

```yaml
name: Smoke test
version: 1
author: test-engineer
steps:
  - wait-serial: 'BOOT OK'
  - wait-serial: 'TELEMETRY'
```

Steps used most: `wait-serial`, `delay` (e.g. `delay: 500ms`), `set-control` (`part-id`, `control`, `value`), `expect-pin`. Confirm the exact step syntax in https://docs.wokwi.com/wokwi-ci/automation-scenarios before writing a new kind of step.

One scenario per behaviour, named after the requirement it proves (`fr-03-high-temp-alarm.yaml`), and listed in `reports/traceability.md`.

Minimum scenarios for every device project:
1. `smoke.yaml` — boots, prints version, sends telemetry.
2. One per alarm/threshold requirement: change the input past the threshold, expect the `EVENT` and the output pin state.
3. Sensor fault: disconnected or out-of-range input → `ERROR`/fault event, actuators in fail-safe state.
4. No network (`SIM_MODE` build with a wrong SSID flag) → device keeps working locally and buffers.

## CI

The workflow step runs only when `WOKWI_CLI_TOKEN` is set as a repository secret (create it at https://wokwi.com/dashboard/ci). Without it the step is skipped — report that as "simulation not run", never as passed.

Local/session run, when the token is available in the environment:
```
curl -L https://wokwi.com/ci/install.sh | sh
wokwi-cli sim --scenario scenarios/smoke.yaml --timeout 30000
```
(run inside `sim/` after `pio run -e sim`).
