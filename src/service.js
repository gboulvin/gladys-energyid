// -----------------------------------------------------------------------------
// EnergyID uploader: queues the readings Gladys hands over (scene action,
// widget...) and sends them to EnergyID in batches, like the Home Assistant
// integration does (push, one batch per upload interval).
//
// Why a scene action and not an automatic mirror of the Gladys sensors: the
// SDK lets an integration read and publish ITS OWN devices only. The user
// picks what goes to EnergyID by putting "Send a reading to EnergyID" in a
// scene triggered by the sensor (or by a timer).
//
// The service owns the state shown by the link device and the dashboard widget,
// and fires the scene triggers on TRANSITIONS only (one event per change).
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import {
  DEFAULT_UPLOAD_INTERVAL,
  EnergyIdAuthError,
  createEnergyIdClient,
  normalizeMetricKey,
  parseReading,
} from './energyid.js';

const logger = createLogger({ name: 'energyid' });

// Scene trigger keys, as declared in the manifest `scene_triggers`.
export const CLAIM_REQUIRED_TRIGGER = 'claim_required';
export const UPLOAD_FAILED_TRIGGER = 'upload_failed';

// Readings kept while EnergyID is unreachable or the device is not claimed:
// beyond it, the oldest are dropped so the memory stays bounded.
export const MAX_QUEUED = 5000;

export const STATUS = {
  NOT_CONFIGURED: 'not_configured',
  PENDING: 'pending', // configured, EnergyID not asked yet
  NEEDS_CLAIM: 'needs_claim',
  CONNECTED: 'connected',
  AUTH_ERROR: 'auth_error',
  ERROR: 'error',
};

export function createService({ gladys, client = createEnergyIdClient(), now = Date.now }) {
  let config = null;
  let queue = []; // [{ metric, value, ts }]
  let timer = null;
  let flushing = null;
  let failureNotified = false;
  let claimNotified = false;
  const state = {
    status: STATUS.NOT_CONFIGURED,
    recordName: undefined,
    claimUrl: undefined,
    claimCode: undefined,
    uploadedTotal: 0,
    lastUploadAt: undefined,
    lastError: undefined,
    policyInterval: undefined,
  };
  const listeners = new Set();

  function notify() {
    for (const listener of listeners) {
      try {
        listener(service.snapshot());
      } catch (err) {
        logger.error('Service listener failed', err);
      }
    }
  }

  function intervalSeconds() {
    return state.policyInterval ?? config?.upload_interval ?? DEFAULT_UPLOAD_INTERVAL;
  }

  async function fireOnce(key, data) {
    try {
      await gladys.publishSceneEvent(key, data);
    } catch (err) {
      logger.warn(`Scene event ${key} not delivered: ${err.message}`);
    }
  }

  async function onNeedsClaim(info) {
    state.status = STATUS.NEEDS_CLAIM;
    state.claimUrl = info.claimUrl;
    state.claimCode = info.claimCode;
    if (!claimNotified) {
      claimNotified = true;
      await fireOnce(CLAIM_REQUIRED_TRIGGER, {
        claim_url: info.claimUrl,
        claim_code: info.claimCode,
      });
    }
  }

  async function onFailure(err) {
    // Never log the credentials: only the message built by the client.
    state.lastError = err.message;
    state.status = err instanceof EnergyIdAuthError ? STATUS.AUTH_ERROR : STATUS.ERROR;
    logger.warn(`Upload to EnergyID failed: ${err.message}`);
    if (!failureNotified) {
      failureNotified = true;
      await fireOnce(UPLOAD_FAILED_TRIGGER, {
        reason: state.status === STATUS.AUTH_ERROR ? 'auth' : 'network',
        message: err.message,
      });
    }
  }

  // Ask EnergyID for the claim state; resolves true when readings can be sent.
  async function ensureSession() {
    if (client.isClaimed()) {
      return true;
    }
    const hello = await client.authenticate();
    if (!hello.claimed) {
      await onNeedsClaim(hello);
      return false;
    }
    state.recordName = hello.recordName;
    state.policyInterval = hello.uploadInterval;
    state.claimUrl = undefined;
    state.claimCode = undefined;
    claimNotified = false;
    return true;
  }

  const service = {
    snapshot() {
      return { ...state, queued: queue.length, intervalSeconds: intervalSeconds() };
    },

    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    /** Apply the (new) configuration. Credentials changes restart the session. */
    configure(newConfig) {
      config = newConfig;
      client.configure({
        provisioningKey: newConfig.provisioning_key,
        provisioningSecret: newConfig.provisioning_secret,
        deviceId: newConfig.device_id,
        deviceName: newConfig.device_name,
      });
      state.policyInterval = undefined;
      state.recordName = undefined;
      failureNotified = false;
      claimNotified = false;
      state.lastError = undefined;
      state.status = client.isConfigured() ? STATUS.PENDING : STATUS.NOT_CONFIGURED;
      notify();
    },

    /**
     * Queue one reading (sent at the next upload).
     * @returns {{ metric: string, value: number }} what was queued
     * @throws when the metric key or the value is unusable
     */
    queueReading(rawMetric, rawValue, at = now()) {
      const metric = normalizeMetricKey(rawMetric);
      if (!metric) {
        throw new Error('The metric key is empty: use letters, digits and underscores');
      }
      const value = parseReading(rawValue);
      if (!Number.isFinite(value)) {
        throw new Error(`"${String(rawValue)}" is not a number`);
      }
      queue.push({ metric, value, ts: Math.floor(at / 1000) });
      if (queue.length > MAX_QUEUED) {
        queue = queue.slice(queue.length - MAX_QUEUED);
      }
      notify();
      return { metric, value };
    },

    /**
     * Say hello (claim state) and upload what is queued. Concurrent calls share
     * the same run. Never throws: the outcome is in snapshot().
     */
    flush() {
      if (!flushing) {
        flushing = (async () => {
          if (!client.isConfigured()) {
            state.status = STATUS.NOT_CONFIGURED;
            return;
          }
          try {
            if (!(await ensureSession())) {
              return;
            }
            // One request per second of data: EnergyID takes a timestamp per object.
            const batches = new Map(); // ts -> { points, readings }
            for (const reading of queue) {
              const batch = batches.get(reading.ts) ?? { points: {}, readings: [] };
              batch.points[reading.metric] = reading.value; // the latest value of a metric wins
              batch.readings.push(reading);
              batches.set(reading.ts, batch);
            }
            for (const [ts, { points, readings }] of batches) {
              await client.send(points, ts);
              // Drop what EnergyID accepted now: a failure on a later batch
              // must not send this one again.
              const sent = new Set(readings);
              queue = queue.filter((reading) => !sent.has(reading));
              state.uploadedTotal += Object.keys(points).length;
              state.lastUploadAt = new Date(now()).toISOString();
            }
            state.status = STATUS.CONNECTED;
            state.lastError = undefined;
            failureNotified = false;
          } catch (err) {
            await onFailure(err);
          } finally {
            flushing = null;
            notify();
          }
        })();
      }
      return flushing;
    },

    /** Start the periodic upload (every upload interval, EnergyID's policy first). */
    start() {
      service.stop();
      const tick = async () => {
        await service.flush();
        timer = setTimeout(tick, intervalSeconds() * 1000);
        timer.unref?.();
      };
      timer = setTimeout(tick, 0);
      timer.unref?.();
    },

    stop() {
      clearTimeout(timer);
      timer = null;
    },
  };
  return service;
}
