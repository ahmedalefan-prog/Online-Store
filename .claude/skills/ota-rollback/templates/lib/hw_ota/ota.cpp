#include "ota.h"

#include <Arduino.h>
#include <ArduinoJson.h>
#include <HTTPClient.h>
#include <Update.h>
#include <WiFiClientSecure.h>
#include <esp_ota_ops.h>
#include <esp_task_wdt.h>
#include <mbedtls/md.h>

#include <algorithm>
#include <cstring>

#include "semver.h"

// Rollback needs bootloader support. If this fails, the framework build cannot roll back:
// switch to `framework = arduino, espidf` with CONFIG_BOOTLOADER_APP_ROLLBACK_ENABLE=y
// in sdkconfig.defaults (see SKILL.md), never ship OTA without rollback.
#if !defined(CONFIG_BOOTLOADER_APP_ROLLBACK_ENABLE) && !defined(CONFIG_APP_ROLLBACK_ENABLE)
#error "App rollback is disabled in this framework build (see .claude/skills/ota-rollback/SKILL.md)"
#endif

// Arduino core hook: returning true stops the core from auto-confirming a new image at boot,
// so confirmation happens only through our health check.
extern "C" bool verifyRollbackLater() { return true; }

namespace ota {

namespace {
bool s_pending = false;
constexpr uint32_t kStallTimeoutMs = 15000;

void toHex(const uint8_t* digest, char* out) {
  static const char* kHex = "0123456789abcdef";
  for (int i = 0; i < 32; ++i) {
    out[2 * i] = kHex[digest[i] >> 4];
    out[2 * i + 1] = kHex[digest[i] & 0x0F];
  }
  out[64] = '\0';
}
}  // namespace

const char* toString(Result r) {
  switch (r) {
    case Result::UpToDate: return "up_to_date";
    case Result::Updated: return "updated";
    case Result::ManifestError: return "manifest_error";
    case Result::DownloadError: return "download_error";
    case Result::HashMismatch: return "hash_mismatch";
    case Result::FlashError: return "flash_error";
  }
  return "unknown";
}

void beginBootCheck() {
  const esp_partition_t* running = esp_ota_get_running_partition();
  esp_ota_img_states_t state;
  s_pending = esp_ota_get_state_partition(running, &state) == ESP_OK &&
              state == ESP_OTA_IMG_PENDING_VERIFY;
}

bool pendingVerify() { return s_pending; }

void markValid() {
  if (s_pending && esp_ota_mark_app_valid_cancel_rollback() == ESP_OK) s_pending = false;
}

void markInvalidAndReboot() { esp_ota_mark_app_invalid_rollback_and_reboot(); }

Result checkAndApply(const char* manifestUrl, const char* currentVersion, const char* rootCaPem) {
  WiFiClientSecure client;
  client.setCACert(rootCaPem);  // never setInsecure()

  // ---- 1. Manifest: {"version":"1.2.3","url":"https://...","size":123456,"sha256":"<64 hex>"}
  JsonDocument doc;
  {
    HTTPClient http;
    if (!http.begin(client, manifestUrl)) return Result::ManifestError;
    const int code = http.GET();
    if (code != HTTP_CODE_OK) {
      http.end();
      return Result::ManifestError;
    }
    const DeserializationError err = deserializeJson(doc, http.getString());
    http.end();
    if (err) return Result::ManifestError;
  }
  const char* version = doc["version"];
  const char* url = doc["url"];
  const char* expectedSha = doc["sha256"];
  const uint32_t size = doc["size"] | 0u;
  if (version == nullptr || url == nullptr || expectedSha == nullptr || size == 0 ||
      strlen(expectedSha) != 64) {
    return Result::ManifestError;
  }
  if (!semver::isNewer(version, currentVersion)) return Result::UpToDate;  // also blocks downgrades

  // ---- 2. Download, hashing every byte that goes to flash
  HTTPClient bin;
  if (!bin.begin(client, url)) return Result::DownloadError;
  if (bin.GET() != HTTP_CODE_OK) {
    bin.end();
    return Result::DownloadError;
  }
  const int contentLength = bin.getSize();
  if (contentLength > 0 && static_cast<uint32_t>(contentLength) != size) {
    bin.end();
    return Result::DownloadError;
  }
  if (!Update.begin(size, U_FLASH)) {
    bin.end();
    return Result::FlashError;
  }

  mbedtls_md_context_t md;
  mbedtls_md_init(&md);
  mbedtls_md_setup(&md, mbedtls_md_info_from_type(MBEDTLS_MD_SHA256), 0);
  mbedtls_md_starts(&md);

  WiFiClient* stream = bin.getStreamPtr();
  uint8_t buf[1024];
  uint32_t written = 0;
  uint32_t lastDataMs = millis();
  Result failure = Result::Updated;

  while (written < size) {
    esp_task_wdt_reset();  // long download: keep the watchdog fed (harmless if not subscribed)
    const size_t avail = stream->available();
    if (avail > 0) {
      const size_t want = std::min<size_t>(std::min<size_t>(avail, sizeof(buf)), size - written);
      const size_t n = stream->readBytes(buf, want);
      if (n == 0) {
        failure = Result::DownloadError;
        break;
      }
      mbedtls_md_update(&md, buf, n);
      if (Update.write(buf, n) != n) {
        failure = Result::FlashError;
        break;
      }
      written += n;
      lastDataMs = millis();
    } else if (!bin.connected() || millis() - lastDataMs > kStallTimeoutMs) {
      failure = Result::DownloadError;
      break;
    } else {
      delay(5);
    }
  }

  uint8_t digest[32];
  mbedtls_md_finish(&md, digest);
  mbedtls_md_free(&md);
  bin.end();

  if (failure != Result::Updated || written != size) {
    Update.abort();
    return failure != Result::Updated ? failure : Result::DownloadError;
  }

  // ---- 3. Verify before the image can ever boot
  char actualSha[65];
  toHex(digest, actualSha);
  if (strcasecmp(actualSha, expectedSha) != 0) {
    Update.abort();
    return Result::HashMismatch;
  }
  if (!Update.end(true)) return Result::FlashError;  // sets the new slot as boot target, pending verify
  return Result::Updated;
}

}  // namespace ota
