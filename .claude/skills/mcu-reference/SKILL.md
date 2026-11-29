---
name: mcu-reference
description: Pin rules, electrical limits and peripheral constraints for ESP32, ESP32-S3, ESP32-C3 and STM32, plus common I2C addresses and conflicts. Use when choosing an MCU, assigning pins, writing hardware/pinout.md, or reviewing firmware pin usage.
---

# MCU reference

Read this before assigning any pin. These notes are a checklist, not a replacement for the datasheet: confirm every value against the official document for the **exact module** (chip + flash + PSRAM variant) and cite it in `hardware/pinout.md`.

## Workflow

1. Identify the exact module (e.g. `ESP32-S3-WROOM-1-N16R8`). The flash/PSRAM variant changes which pins are free.
2. Open the chip file in `references/` and strike out unavailable pins first: flash/PSRAM, USB, UART0 console, strapping.
3. Assign in this order: buses (I2C, SPI, UART) → ADC inputs (ADC1 only when Wi-Fi is used) → interrupt inputs → outputs.
4. Check every I2C bus for address conflicts:
   `python3 .claude/skills/electrical-calcs/scripts/calc.py i2c-check --bus "BME280=0x76,DS3231=0x68"`
5. Record each pin as: pin, function, peripheral, constraint, source link.

## Rules for all ESP32 chips

- **3.3 V logic, no pin is 5 V tolerant.** Any 5 V signal needs a level shifter or a divider.
- **Design to ≤ 20 mA per pin.** The absolute maximum is higher; never design to it. Relays, motors, solenoids, buzzers and LED strips go through a transistor/MOSFET or a driver module, with a flyback diode on inductive loads.
- **Supply sized for Wi-Fi peaks.** Regulator ≥ 500 mA for the module alone, bulk capacitor (≥ 10 µF) plus 100 nF next to the module.
- **The built-in ADC is non-linear and noisy.** Use calibrated reads (`analogReadMilliVolts()` in Arduino, `adc_cali` in ESP-IDF), average several samples, and avoid the top and bottom ~100 mV of the range. If a requirement needs better than ~2 % accuracy, use an external ADC (ADS1115 or similar).
- **Dev-board sleep current is not chip sleep current.** USB-UART bridges, LDO quiescent current and power LEDs add milliamps. Battery estimates must use the board's measured or documented figure.
- **Strapping pins:** avoid. If one must be used, show that the external circuit cannot hold it at the wrong level during reset.
- **Pins that toggle at boot** must not drive actuators directly (a relay can click at every reset).

## Files

- `references/esp32.md` — classic ESP32 (WROOM-32E / WROVER-E)
- `references/esp32-s3.md`
- `references/esp32-c3.md`
- `references/stm32.md` — use only with a written reason
- `references/i2c-addresses.md` — common sensor addresses and known conflicts
