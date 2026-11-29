#pragma once
#include <stddef.h>
#include <stdint.h>

namespace ota {

enum class Result { UpToDate, Updated, ManifestError, DownloadError, HashMismatch, FlashError };

const char* toString(Result r);

// Call first in setup(): records whether this boot is the first one after an update.
void beginBootCheck();
bool pendingVerify();

// Confirm the running image (cancels rollback). Call only after the health check passes.
void markValid();
// Mark the running image bad and reboot into the previous one.
void markInvalidAndReboot();

// Fetch the manifest, and if it names a newer version, download, verify SHA-256 and stage it.
// On Result::Updated the caller logs the event and calls ESP.restart().
Result checkAndApply(const char* manifestUrl, const char* currentVersion, const char* rootCaPem);

}  // namespace ota
