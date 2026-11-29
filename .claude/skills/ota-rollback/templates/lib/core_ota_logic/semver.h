#pragma once
// Pure C++ (no Arduino): numeric MAJOR.MINOR.PATCH comparison with an optional leading "v".
// Pre-release/build suffixes ("-beta", "+sha") are accepted and ignored.
#include <stdio.h>

namespace semver {

struct Version {
  int major = 0;
  int minor = 0;
  int patch = 0;
};

inline bool parse(const char* s, Version& out) {
  if (s == nullptr) return false;
  if (*s == 'v' || *s == 'V') ++s;
  int consumed = 0;
  if (sscanf(s, "%d.%d.%d%n", &out.major, &out.minor, &out.patch, &consumed) != 3) return false;
  const char tail = s[consumed];
  if (tail != '\0' && tail != '-' && tail != '+') return false;
  return out.major >= 0 && out.minor >= 0 && out.patch >= 0;
}

inline int compare(const Version& a, const Version& b) {
  if (a.major != b.major) return a.major < b.major ? -1 : 1;
  if (a.minor != b.minor) return a.minor < b.minor ? -1 : 1;
  if (a.patch != b.patch) return a.patch < b.patch ? -1 : 1;
  return 0;
}

// True only when both parse and candidate > current. Unparseable input never triggers an update.
inline bool isNewer(const char* candidate, const char* current) {
  Version a, b;
  if (!parse(candidate, a) || !parse(current, b)) return false;
  return compare(a, b) > 0;
}

}  // namespace semver
