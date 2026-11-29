# ESP32-C3 — ESP32-C3-MINI-1 / -WROOM-02 / DevKitM-1

Sources:
- Chip datasheet: https://www.espressif.com/sites/default/files/documentation/esp32-c3_datasheet_en.pdf
- GPIO guide: https://docs.espressif.com/projects/esp-idf/en/stable/esp32c3/api-reference/peripherals/gpio.html

Only GPIO0–21 exist (22 pins). Plan pins early; the C3 runs out fast.

| Pins | Status | Reason |
|---|---|---|
| GPIO12–17 | Do not use | SPI flash |
| GPIO2 | Strapping | Keep high at reset |
| GPIO8 | Strapping | Must be high for serial download; on-board LED on some kits |
| GPIO9 | Strapping | Low at reset = download mode (boot button) |
| GPIO18, GPIO19 | USB D− / D+ | Native USB serial/JTAG |
| GPIO20, GPIO21 | UART0 RX / TX | Console |
| ADC1: GPIO0–4 | Use for analog | |
| ADC2: GPIO5 | Avoid | Not reliable on this chip (see chip errata) |

**Good defaults:** I2C SDA 8 / SCL 9 is the Arduino default and works because I2C pull-ups hold both strapping pins high — do not add anything that pulls them low · analog 0–4 · general I/O 5, 6, 7, 10.

Single core: keep interrupt handlers and Wi-Fi-heavy work short.
