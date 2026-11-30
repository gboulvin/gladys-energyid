// -----------------------------------------------------------------------------
// Device registry. Each device type lives in its own file and exposes:
//   - key, deviceExternalId(gladys), buildDevice(gladys, config): the discovery
//     payload (every feature carries name, min, max, read_only, has_feedback);
//   - startPush(gladys, service) (optional): publish states when they change;
//   - sceneTriggers (optional): keys of the manifest `scene_triggers` that the
//     integration fires (see src/service.js);
//   - actions (optional): manifest action handlers, keyed by the action `key`.
// -----------------------------------------------------------------------------

import { link } from './link.js';

export const DEVICE_BLUEPRINTS = [link];

// Every scene trigger key the integration fires: each one must be declared in
// the manifest `scene_triggers` field, or the core answers 404 (see the tests).
export const SCENE_TRIGGER_KEYS = DEVICE_BLUEPRINTS.flatMap((bp) => bp.sceneTriggers ?? []);

/** Build the discovery payload for Gladys (all devices). */
export function buildDiscoveredDevices(gladys, config) {
  return DEVICE_BLUEPRINTS.map((bp) => bp.buildDevice(gladys, config));
}
