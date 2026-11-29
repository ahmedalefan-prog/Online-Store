---
name: electrical-calcs
description: Calculator script for power budget, battery life, regulator headroom, voltage dividers, I2C pull-up range, LED resistors and I2C address conflicts. Use whenever a hardware number must be computed — never estimate these by hand.
---

# Electrical calculations

Every number in `hardware/` that comes from arithmetic must come from this script, with the command recorded next to the result so a reviewer can re-run it. Inputs (currents, voltages, capacitances) must themselves cite a datasheet.

Script: `.claude/skills/electrical-calcs/scripts/calc.py` (Python 3, standard library only). Add `--json` to any command for machine-readable output.

## Commands

### Power budget, battery life, regulator headroom
```
python3 calc.py power --file hardware/power.json [--battery-mah 3000] [--derate 0.8] [--reg-ma 600]
```
`hardware/power.json` describes one repeating cycle. Every component's states must add up to the same cycle length:
```json
{
  "cycle_s": 60,
  "components": [
    {"name": "ESP32-C3 module", "source": "datasheet table 4-4",
     "states": [{"label": "wifi tx", "ma": 335, "s": 2}, {"label": "deep sleep", "ma": 0.005, "s": 58}]},
    {"name": "BME280", "source": "datasheet sec 3.5",
     "states": [{"label": "measure", "ma": 0.714, "s": 0.01}, {"label": "sleep", "ma": 0.0001, "s": 59.99}]}
  ]
}
```
Reports average and worst-case peak current, battery life (capacity × derate ÷ average) and regulator headroom. **Headroom below 30 % fails.**

### Voltage divider (e.g. battery or 12 V sensing into an ADC)
```
python3 calc.py divider --vin 12.6 --vout 2.5            # suggests E24 pairs with Vout ≤ target
python3 calc.py divider --vin 12.6 --r1 47000 --r2 10000  # evaluates a given pair
```
Keep total resistance 10 kΩ–220 kΩ for ESP32 ADC inputs; add 100 nF from the ADC pin to GND for high values.

### I2C pull-up range (per I2C spec UM10204)
```
python3 calc.py pullup --vcc 3.3 --cbus-pf 200 --mode fast
```
Modes: `standard` (100 kHz), `fast` (400 kHz), `fastplus` (1 MHz). Bus capacitance = sum of device pin capacitances + ~10 pF per 10 cm of wire. Count breakout boards' own pull-ups: several boards in parallel can drop below the minimum.

### LED series resistor
```
python3 calc.py led --vs 3.3 --vf 2.0 --if-ma 5
```

### I2C address conflicts
```
python3 calc.py i2c-check --bus "BME280=0x76,SHT31=0x44,DS3231=0x68,MPU6050=0x68"
```
Run once per bus. Exit code 1 if a conflict or reserved address is found.
