# STM32 — general rules

ESP32 is the default. Choose STM32 only with a written reason in an ADR (ADC precision, CAN bus, very low power, hard real-time, many timers).

Pin capabilities vary by family **and package**. Always use:
1. The pinout table of the exact part number's datasheet.
2. The pin assignment report from STM32CubeMX / CubeIDE (export it into `hardware/`).

Checklist:
- **BOOT0** (and nBOOT/BOOT1 option bits on newer families) selects the boot source. Normal boot: BOOT0 pulled low (e.g. 10 kΩ).
- **PA13 (SWDIO) and PA14 (SWCLK)** are the programming/debug port. Keep them free.
- **5 V tolerance** only on pins marked `FT`/`FTf` in the datasheet pin table, per pin, and never while the pin is in analog mode.
- **PC13–PC15** on many families have weak drive (a few mA, low speed); PC14/PC15 are the LSE crystal pins.
- **Wireless:** STM32 has no Wi-Fi; a separate module adds cost and failure points. Document how the device reaches the cloud.
