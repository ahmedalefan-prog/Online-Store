# ESP32 (classic) — ESP32-WROOM-32E / WROVER-E / DevKitC

Sources (cite these, plus the module datasheet you actually use):
- Chip datasheet: https://www.espressif.com/sites/default/files/documentation/esp32_datasheet_en.pdf
- GPIO guide: https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/peripherals/gpio.html

| Pins | Status | Reason |
|---|---|---|
| GPIO6–11 | Do not use | Connected to SPI flash |
| GPIO16, 17 | Do not use on WROVER | Used by PSRAM (free on WROOM) |
| GPIO0 | Strapping | Low at reset = download mode; boot button on dev kits |
| GPIO2 | Strapping | Must be low/floating to enter download mode; on-board LED on many kits |
| GPIO5 | Strapping | Outputs a signal at boot |
| GPIO12 (MTDI) | Strapping — dangerous | High at reset selects 1.8 V flash voltage → boot failure on 3.3 V flash modules |
| GPIO15 (MTDO) | Strapping | Controls boot log; outputs a signal at boot |
| GPIO1, GPIO3 | UART0 TX / RX | Console and serial flashing — keep free |
| GPIO14 | Usable | Outputs a signal at boot — not for actuators |
| GPIO34, 35, 36, 39 | Input only | No output, no internal pull-up/pull-down |
| GPIO25, 26 | DAC1, DAC2 | |
| ADC1: GPIO32–39 | Use for analog | Works with Wi-Fi on |
| ADC2: GPIO0, 2, 4, 12–15, 25–27 | Avoid for analog | Unusable while Wi-Fi is active |

Touch pins: GPIO0, 2, 4, 12–15, 27, 32, 33.

**Good defaults:** I2C SDA 21 / SCL 22 · SPI (VSPI) SCK 18, MISO 19, MOSI 23, CS 5 (strapping — acceptable for CS with pull-up) · outputs 4, 13, 16, 17 (WROOM), 25, 26, 27, 32, 33 · analog 32–39.
