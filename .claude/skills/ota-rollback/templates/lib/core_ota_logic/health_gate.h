#pragma once
// Pure C++ (no Arduino): decides when a freshly updated image is confirmed or rolled back.
#include <stdint.h>

namespace ota {

enum class GateAction { None, MarkValid, Rollback };

class HealthGate {
 public:
  // pending: running image is waiting for verification (first boot after OTA).
  // deadlineMs: absolute millis() value by which the image must report healthy.
  HealthGate(bool pending, uint32_t deadlineMs) : pending_(pending), deadlineMs_(deadlineMs) {}

  GateAction update(uint32_t nowMs, bool healthy) {
    if (!pending_ || done_) return GateAction::None;
    if (healthy) {
      done_ = true;
      return GateAction::MarkValid;
    }
    if (nowMs >= deadlineMs_) {
      done_ = true;
      return GateAction::Rollback;
    }
    return GateAction::None;
  }

 private:
  bool pending_;
  uint32_t deadlineMs_;
  bool done_ = false;
};

}  // namespace ota
