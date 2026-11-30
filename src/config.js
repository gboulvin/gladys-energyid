// -----------------------------------------------------------------------------
// Integration configuration, filled in by the user from the `config_schema` of
// `gladys-assistant-integration.json`. The SDK fetches it (`gladys.getConfig()`)
// and notifies every change (`gladys.onConfigUpdated()`).
//
// This module provides the defaults and normalizes the received object, so the
// rest of the code never deals with `undefined`.
// -----------------------------------------------------------------------------

// Defaults: they MUST stay consistent with the `default` values declared in the
// `config_schema` of the manifest.
export const DEFAULT_CONFIG = {
  device_id: 'gladys-assistant',
  device_name: 'Gladys Assistant',
  // Seconds between two uploads. EnergyID can impose its own interval (its
  // "webhook policy"): it then takes precedence.
  upload_interval: 60,
};

const MIN_UPLOAD_INTERVAL = 10;
const MAX_UPLOAD_INTERVAL = 3600;

const text = (value, fallback) => {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  return trimmed === '' ? fallback : trimmed;
};

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const interval = Number(raw.upload_interval ?? DEFAULT_CONFIG.upload_interval);
  return {
    // Credentials: '' until the user typed them (never logged).
    provisioning_key: text(raw.provisioning_key, ''),
    provisioning_secret: text(raw.provisioning_secret, ''),
    device_id: text(raw.device_id, DEFAULT_CONFIG.device_id),
    device_name: text(raw.device_name, DEFAULT_CONFIG.device_name),
    // Config may arrive as a string from a form.
    upload_interval: Number.isFinite(interval)
      ? Math.min(MAX_UPLOAD_INTERVAL, Math.max(MIN_UPLOAD_INTERVAL, interval))
      : DEFAULT_CONFIG.upload_interval,
  };
}
