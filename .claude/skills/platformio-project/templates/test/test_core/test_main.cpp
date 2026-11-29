// Runs on the CI machine: pio test -e native. Include only lib/core_* headers.
#include <unity.h>

#include "health_gate.h"
#include "semver.h"

void setUp() {}
void tearDown() {}

static void test_semver_newer() {
  TEST_ASSERT_TRUE(semver::isNewer("1.2.4", "1.2.3"));
  TEST_ASSERT_TRUE(semver::isNewer("v2.0.0", "1.9.9"));
  TEST_ASSERT_TRUE(semver::isNewer("1.10.0", "1.9.0"));  // numeric, not string, compare
}

static void test_semver_not_newer() {
  TEST_ASSERT_FALSE(semver::isNewer("1.2.3", "1.2.3"));
  TEST_ASSERT_FALSE(semver::isNewer("1.2.2", "1.2.3"));
}

static void test_semver_rejects_garbage() {
  TEST_ASSERT_FALSE(semver::isNewer("abc", "1.0.0"));
  TEST_ASSERT_FALSE(semver::isNewer("1.2", "1.0.0"));
  TEST_ASSERT_FALSE(semver::isNewer("1.2.3x", "1.0.0"));
  TEST_ASSERT_FALSE(semver::isNewer(nullptr, "1.0.0"));
}

static void test_gate_confirms_when_healthy() {
  ota::HealthGate g(true, 1000);
  TEST_ASSERT_EQUAL(static_cast<int>(ota::GateAction::None), static_cast<int>(g.update(10, false)));
  TEST_ASSERT_EQUAL(static_cast<int>(ota::GateAction::MarkValid), static_cast<int>(g.update(500, true)));
  TEST_ASSERT_EQUAL(static_cast<int>(ota::GateAction::None), static_cast<int>(g.update(2000, false)));
}

static void test_gate_rolls_back_after_deadline() {
  ota::HealthGate g(true, 1000);
  TEST_ASSERT_EQUAL(static_cast<int>(ota::GateAction::None), static_cast<int>(g.update(999, false)));
  TEST_ASSERT_EQUAL(static_cast<int>(ota::GateAction::Rollback), static_cast<int>(g.update(1000, false)));
}

static void test_gate_idle_when_not_pending() {
  ota::HealthGate g(false, 1000);
  TEST_ASSERT_EQUAL(static_cast<int>(ota::GateAction::None), static_cast<int>(g.update(5000, false)));
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_semver_newer);
  RUN_TEST(test_semver_not_newer);
  RUN_TEST(test_semver_rejects_garbage);
  RUN_TEST(test_gate_confirms_when_healthy);
  RUN_TEST(test_gate_rolls_back_after_deadline);
  RUN_TEST(test_gate_idle_when_not_pending);
  return UNITY_END();
}
