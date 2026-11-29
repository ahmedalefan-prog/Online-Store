# Common I2C addresses (7-bit) and known conflicts

Confirm in the datasheet of the exact breakout: many boards hard-wire the address pin.

| Address | Devices |
|---|---|
| 0x20–0x27 | PCF8574, MCP23017 (I/O expanders) |
| 0x23 / 0x5C | BH1750 light sensor |
| 0x29 | VL53L0X / VL53L1X distance, TSL2591 light |
| 0x38 | AHT10 / AHT20 temp-humidity |
| 0x38–0x3F | PCF8574A (LCD backpacks often 0x27 or 0x3F) |
| 0x3C / 0x3D | SSD1306 / SH1106 OLED |
| 0x40 | HTU21D / SHT21 (fixed), INA219 / INA226 (0x40–0x4F), PCA9685 PWM (default) |
| 0x44 / 0x45 | SHT3x temp-humidity |
| 0x48–0x4B | ADS1115 / ADS1015 ADC |
| 0x48–0x4F | LM75 / TMP102 temperature |
| 0x50–0x57 | AT24Cxx EEPROM (DS3231 modules carry one at 0x57) |
| 0x57 | MAX30102 pulse oximeter |
| 0x5A / 0x5B | CCS811 air quality, MLX90614 IR thermometer (0x5A) |
| 0x61 | SCD30 CO₂ |
| 0x62 | SCD40 / SCD41 CO₂ |
| 0x68 / 0x69 | MPU6050 / MPU9250 IMU |
| 0x68 | DS3231 / DS1307 RTC |
| 0x70–0x77 | TCA9548A multiplexer |
| 0x76 / 0x77 | BME280 / BMP280 / BME680 |

## Conflicts seen in practice

- **DS3231 + MPU6050** both 0x68 → tie MPU6050 AD0 high (0x69).
- **AHT20 + PCF8574A** both 0x38 → change PCF8574A address pins.
- **HTU21D + INA219 / PCA9685** at 0x40 → HTU21D cannot move; move the other device.
- **CCS811 + MLX90614** at 0x5A → set CCS811 to 0x5B.
- **DS3231 module EEPROM (0x57) + MAX30102 (0x57)** → remove the EEPROM or use a second bus.
- **TCA9548A at 0x76/0x77** collides with BME280 → keep the mux at 0x70.

## Fixes, in order of preference

1. Change the address pin of one device.
2. Second I2C bus (ESP32 chips have two hardware I2C controllers; C3 has one).
3. TCA9548A multiplexer.

Reserved addresses: 0x00–0x07 and 0x78–0x7F. Never assign them.
