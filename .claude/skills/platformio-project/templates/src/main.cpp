// Thin entry point: wires modules together. Logic lives in lib/core_*.
#include <Arduino.h>
#include <WiFi.h>

#include "config.h"
#include "health_gate.h"
#include "ota.h"

static uint32_t lastTelemetryMs = 0;
static ota::HealthGate* healthGate = nullptr;

static void startWifi() {
#ifdef SIM_MODE
  WiFi.begin(SIM_WIFI_SSID, "", SIM_WIFI_CHANNEL);
#else
  WiFi.begin();  // credentials from provisioning, stored in NVS by the Wi-Fi driver
#endif
}

void setup() {
  Serial.begin(115200);
  pinMode(PIN_STATUS_LED, OUTPUT);

  ota::beginBootCheck();
  static ota::HealthGate gate(ota::pendingVerify(), millis() + OTA_HEALTH_DEADLINE_MS);
  healthGate = &gate;

  enableLoopWDT();  // loop() must return regularly; the core feeds the watchdog after each pass
  startWifi();
  Serial.printf("BOOT OK fw=%s\n", FW_VERSION);
}

void loop() {
  const uint32_t now = millis();

  // Replace with the real health definition: connected AND backend acknowledged a heartbeat.
  const bool healthy = WiFi.status() == WL_CONNECTED;
  switch (healthGate->update(now, healthy)) {
    case ota::GateAction::MarkValid:
      ota::markValid();
      Serial.println("EVENT ota_confirmed {}");
      break;
    case ota::GateAction::Rollback:
      Serial.println("EVENT ota_rollback {}");
      Serial.flush();
      ota::markInvalidAndReboot();
      break;
    case ota::GateAction::None:
      break;
  }

  if (now - lastTelemetryMs >= TELEMETRY_INTERVAL_MS) {
    lastTelemetryMs = now;
    Serial.printf("TELEMETRY {\"uptime_s\":%lu,\"rssi_dbm\":%d}\n",
                  static_cast<unsigned long>(now / 1000), static_cast<int>(WiFi.RSSI()));
  }
}
