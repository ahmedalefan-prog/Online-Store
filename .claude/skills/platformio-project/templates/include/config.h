#pragma once
// Every pin here must match hardware/pinout.md. Cite the pinout row, not the datasheet, in comments.
#include <stdint.h>

#ifndef FW_VERSION
#define FW_VERSION "0.0.0-dev"
#endif

// ---- Timing
constexpr uint32_t TELEMETRY_INTERVAL_MS = 10000;
constexpr uint32_t OTA_HEALTH_DEADLINE_MS = 90000;  // new image must prove itself within this time

// ---- Pins (example — replace from hardware/pinout.md)
constexpr int PIN_STATUS_LED = 2;

// ---- Network
#ifdef SIM_MODE
constexpr const char* SIM_WIFI_SSID = "Wokwi-GUEST";  // public Wokwi simulator network, no password
constexpr int SIM_WIFI_CHANNEL = 6;
#endif
