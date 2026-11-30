// -----------------------------------------------------------------------------
// EnergyID cloud client (webhook "V2" protocol, the one Home Assistant uses).
//
//   1. POST hello  (X-Provisioning-Key / X-Provisioning-Secret headers, body
//      { deviceId, deviceName }) answers either
//        - an unclaimed device: { claimCode, claimUrl, exp }: the user must
//          open the URL and attach this device to a record (house) of EnergyID;
//        - a claimed device: { webhookUrl, headers, webhookPolicy, recordName }.
//   2. POST webhookUrl (with the headers it gave) one JSON object per
//      timestamp: { <metric key>: <value>, ..., ts: <unix seconds> }.
//
// HTTP 401 = key/secret refused, 403 = the record is closed: retrying cannot
// help, the user has to provide new credentials.
//
// This module only speaks HTTP: no Gladys, no timers (see service.js). The
// fetch implementation is injected, so the tests never touch the network.
// -----------------------------------------------------------------------------

export const HELLO_URL = 'https://hooks.energyid.eu/hello';

// Seconds between two uploads when neither EnergyID nor the user says more.
export const DEFAULT_UPLOAD_INTERVAL = 60;

const REQUEST_TIMEOUT_MS = 15_000;

/** The credentials are refused (401/403): retrying is useless. */
export class EnergyIdAuthError extends Error {
  constructor(status) {
    super(
      status === 403
        ? 'EnergyID refused the device: the record is closed (HTTP 403)'
        : 'EnergyID refused the provisioning key or secret (HTTP 401)',
    );
    this.name = 'EnergyIdAuthError';
    this.status = status;
  }
}

/**
 * Turn what the user typed into a valid EnergyID metric key: lower case,
 * letters, digits and underscores (like a Home Assistant object_id).
 * @param {unknown} raw
 * @returns {string} '' when nothing usable remains
 */
export function normalizeMetricKey(raw) {
  return String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
}

/**
 * Parse a reading coming from a scene (a string such as "1,5" is common).
 * @param {unknown} raw
 * @returns {number} NaN when it is not a finite number
 */
export function parseReading(raw) {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : NaN;
  }
  const text = String(raw ?? '')
    .trim()
    .replace(',', '.');
  return text === '' ? NaN : Number(text);
}

export function createEnergyIdClient({ fetchImpl = globalThis.fetch, helloUrl = HELLO_URL } = {}) {
  let credentials = null;
  let session = null; // { webhookUrl, headers } once claimed

  async function request(url, init) {
    const response = await fetchImpl(url, {
      ...init,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (response.status === 401 || response.status === 403) {
      session = null;
      throw new EnergyIdAuthError(response.status);
    }
    if (!response.ok) {
      throw new Error(`EnergyID answered HTTP ${response.status}`);
    }
    return response;
  }

  return {
    /** Set (or replace) the credentials: forgets the current session. */
    configure({ provisioningKey, provisioningSecret, deviceId, deviceName }) {
      credentials = { provisioningKey, provisioningSecret, deviceId, deviceName };
      session = null;
    },

    isConfigured() {
      return Boolean(
        credentials?.provisioningKey && credentials.provisioningSecret && credentials.deviceId,
      );
    },

    isClaimed() {
      return session !== null;
    },

    /**
     * Say hello to EnergyID.
     * @returns {Promise<{ claimed: true, recordName?: string, uploadInterval?: number } |
     *   { claimed: false, claimUrl: string, claimCode: string, expiresAt?: string }>}
     */
    async authenticate() {
      const response = await request(helloUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Provisioning-Key': credentials.provisioningKey,
          'X-Provisioning-Secret': credentials.provisioningSecret,
        },
        body: JSON.stringify({
          deviceId: credentials.deviceId,
          deviceName: credentials.deviceName || credentials.deviceId,
        }),
      });
      const data = await response.json();
      if (data.webhookUrl) {
        session = { webhookUrl: data.webhookUrl, headers: data.headers ?? {} };
        const interval = Number(data.webhookPolicy?.uploadInterval);
        return {
          claimed: true,
          recordName: data.recordName,
          uploadInterval: Number.isFinite(interval) && interval > 0 ? interval : undefined,
        };
      }
      session = null;
      return {
        claimed: false,
        claimUrl: String(data.claimUrl ?? ''),
        claimCode: String(data.claimCode ?? ''),
        expiresAt: data.exp ? new Date(Number(data.exp) * 1000).toISOString() : undefined,
      };
    },

    /**
     * Send one data point set: { metric: value } at `ts` (unix seconds).
     * Needs a claimed session (call authenticate() first).
     */
    async send(points, ts) {
      if (!session) {
        throw new Error('The device is not claimed yet');
      }
      await request(session.webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...session.headers },
        body: JSON.stringify({ ...points, ts }),
      });
    },
  };
}
