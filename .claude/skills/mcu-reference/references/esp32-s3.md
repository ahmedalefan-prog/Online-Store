# ESP32-S3 — ESP32-S3-WROOM-1 / -1U / DevKitC-1

Sources:
- Chip datasheet: https://www.espressif.com/sites/default/files/documentation/esp32-s3_datasheet_en.pdf
- GPIO guide: https://docs.espressif.com/projects/esp-idf/en/stable/esp32s3/api-reference/peripherals/gpio.html

| Pins | Status | Reason |
|---|---|---|
| GPIO26–32 | Do not use | SPI flash / PSRAM |
| GPIO33–37 | Do not use on octal flash/PSRAM modules (e.g. N8R8, N16R8, N32R8V) | Octal SPI bus |
| GPIO0 | Strapping | Boot mode (boot button) |
| GPIO3 | Strapping | JTAG signal source |
| GPIO45 | Strapping | VDD_SPI voltage selection |
| GPIO46 | Strapping | Boot mode / ROM log |
| GPIO19, GPIO20 | USB D− / D+ | Native USB (serial/JTAG, flashing) — keep free when using USB |
| GPIO43, GPIO44 | UART0 TX / RX | Console |
| GPIO39–42 | JTAG (MTCK, MTDO, MTDI, MTMS) | Free if JTAG is not used |
| ADC1: GPIO1–10 | Use for analog | Works with Wi-Fi on |
| ADC2: GPIO11–20 | Avoid for analog | Shared with Wi-Fi |

Dev kit RGB LED: GPIO48 on DevKitC-1 v1.0, GPIO38 on v1.1 — check the board revision.

**Good defaults:** I2C SDA 8 / SCL 9 (Arduino default) · analog 1–7 · general I/O 4–18 (minus what is used above), 21, 38, 47, 48.

Check the module variant before assigning 33–37: the suffix (N = flash MB, R = PSRAM MB, V = 1.8 V octal) decides it.
