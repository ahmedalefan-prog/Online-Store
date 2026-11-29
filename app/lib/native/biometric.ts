import { isNative } from "./platform";

/** Arabic/Persian texts come from the UI (tr(...)); the plugin shows them in the system BiometricPrompt. */
export type BiometricTexts = {
  /** Prompt title */
  title: string;
  /** Prompt subtitle / reason */
  reason: string;
  /** Label of the cancel button (only shown when no device credential is offered) */
  cancel: string;
};

export type DeviceLockStatus = {
  /** The phone has a PIN/pattern/password. False means the app-open lock must fall back to the privacy PIN (ADR-008). */
  deviceIsSecure: boolean;
  /** At least one biometric is enrolled and usable. */
  biometryAvailable: boolean;
};

export type AuthResult =
  | "ok"
  | "cancelled" // user closed the prompt (or the system did): keep the lock cover with an Unlock button
  | "failed" // wrong credential, prompt closed after failures
  | "lockout" // too many biometric attempts; device credential still possible later
  | "no-device-lock" // phone has no screen lock (or web): use the privacy PIN fallback
  | "error";

/** Whether the phone has a screen lock / enrolled biometrics. On web: { false, false }. */
export async function checkDeviceLock(): Promise<DeviceLockStatus> {
  if (!isNative()) return { deviceIsSecure: false, biometryAvailable: false };
  try {
    const { BiometricAuth } = await import("@aparajita/capacitor-biometric-auth");
    const r = await BiometricAuth.checkBiometry();
    return { deviceIsSecure: r.deviceIsSecure, biometryAvailable: r.isAvailable };
  } catch {
    return { deviceIsSecure: false, biometryAvailable: false };
  }
}

/**
 * Shows the system BiometricPrompt: fingerprint/face (weak class) or the phone's PIN/pattern/password.
 * Used for the app-open lock, for turning the lock off (S31) and for resetting a forgotten privacy PIN (SEC-04).
 * Never throws. Returns "no-device-lock" without showing anything when the phone has no screen lock, and on web.
 */
export async function authenticateOwner(texts: BiometricTexts): Promise<AuthResult> {
  if (!isNative()) return "no-device-lock";
  const { BiometricAuth, BiometryError, BiometryErrorType, AndroidBiometryStrength } = await import("@aparajita/capacitor-biometric-auth");
  try {
    const status = await BiometricAuth.checkBiometry();
    if (!status.deviceIsSecure) return "no-device-lock";
    await BiometricAuth.authenticate({
      reason: texts.reason,
      cancelTitle: texts.cancel,
      allowDeviceCredential: true,
      androidTitle: texts.title,
      androidSubtitle: texts.reason,
      androidConfirmationRequired: false,
      androidBiometryStrength: AndroidBiometryStrength.weak,
    });
    return "ok";
  } catch (e) {
    if (e instanceof BiometryError) {
      switch (e.code) {
        case BiometryErrorType.userCancel:
        case BiometryErrorType.systemCancel:
        case BiometryErrorType.appCancel:
        case BiometryErrorType.userFallback:
          return "cancelled";
        case BiometryErrorType.authenticationFailed:
          return "failed";
        case BiometryErrorType.biometryLockout:
          return "lockout";
        case BiometryErrorType.passcodeNotSet:
        case BiometryErrorType.noDeviceCredential:
        case BiometryErrorType.biometryNotAvailable:
        case BiometryErrorType.biometryNotEnrolled:
          return "no-device-lock";
        default:
          return "error";
      }
    }
    return "error";
  }
}
