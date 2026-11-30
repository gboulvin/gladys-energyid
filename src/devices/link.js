// -----------------------------------------------------------------------------
// Device: the "EnergyID link". One device for the whole integration, whose
// features show the state of the upload: connected, readings sent, readings
// waiting. It can be put on a dashboard, with history, or used in a scene.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  createLogger,
} from '@gladysassistant/integration-sdk';
import { CLAIM_REQUIRED_TRIGGER, STATUS, UPLOAD_FAILED_TRIGGER } from '../service.js';

const DEVICE_TYPE = 'uploader';

// The one EnergyID link of this integration: stable forever (see CLAUDE.md).
const PLATFORM_DEVICE_ID = 'energyid';

const logger = createLogger({ name: DEVICE_TYPE });

const FEATURE = { CONNECTED: 'connected', UPLOADED: 'uploaded', QUEUED: 'queued' };

const COUNTER_MAX = 1_000_000_000;

export const link = {
  key: DEVICE_TYPE,

  sceneTriggers: [CLAIM_REQUIRED_TRIGGER, UPLOAD_FAILED_TRIGGER],

  deviceExternalId(gladys) {
    return gladys.externalIds(DEVICE_TYPE, PLATFORM_DEVICE_ID).device;
  },

  featureExternalIds(gladys) {
    const ids = gladys.externalIds(DEVICE_TYPE, PLATFORM_DEVICE_ID);
    return {
      connected: ids.feature(FEATURE.CONNECTED),
      uploaded: ids.feature(FEATURE.UPLOADED),
      queued: ids.feature(FEATURE.QUEUED),
    };
  },

  buildDevice(gladys) {
    const ids = gladys.externalIds(DEVICE_TYPE, PLATFORM_DEVICE_ID);
    return {
      name: 'EnergyID',
      external_id: ids.device,
      // No polling: the service pushes the states when they change.
      should_poll: false,
      features: [
        {
          name: 'Connected to EnergyID',
          external_id: ids.feature(FEATURE.CONNECTED),
          category: DEVICE_FEATURE_CATEGORIES.SWITCH,
          type: DEVICE_FEATURE_TYPES.SENSOR.BINARY,
          min: 0,
          max: 1,
          read_only: true,
          has_feedback: false,
          keep_history: true,
        },
        {
          name: 'Readings sent',
          external_id: ids.feature(FEATURE.UPLOADED),
          category: DEVICE_FEATURE_CATEGORIES.COUNTER_SENSOR,
          type: DEVICE_FEATURE_TYPES.SENSOR.INTEGER,
          min: 0,
          max: COUNTER_MAX,
          read_only: true,
          has_feedback: false,
          keep_history: true,
        },
        {
          name: 'Readings waiting',
          external_id: ids.feature(FEATURE.QUEUED),
          category: DEVICE_FEATURE_CATEGORIES.COUNTER_SENSOR,
          type: DEVICE_FEATURE_TYPES.SENSOR.INTEGER,
          min: 0,
          max: COUNTER_MAX,
          read_only: true,
          has_feedback: false,
          keep_history: false,
        },
      ],
    };
  },

  /** The states of the three features, from a service snapshot. */
  statesOf(gladys, snapshot) {
    const ids = link.featureExternalIds(gladys);
    return [
      {
        device_feature_external_id: ids.connected,
        state: snapshot.status === STATUS.CONNECTED ? 1 : 0,
      },
      { device_feature_external_id: ids.uploaded, state: snapshot.uploadedTotal },
      { device_feature_external_id: ids.queued, state: snapshot.queued },
    ];
  },

  /**
   * Publish the states whenever the service changes (deduplicated by the SDK).
   * @returns {() => void} unsubscribe
   */
  startPush(gladys, service) {
    const publish = (snapshot) => {
      gladys.publishChangedStates(link.statesOf(gladys, snapshot)).catch((err) => {
        logger.warn(`State publication failed: ${err.message}`);
      });
    };
    publish(service.snapshot());
    return service.onChange(publish);
  },

  // Manifest actions (buttons of the Configuration screen).
  actions: {
    async test_connection(gladys, { service }) {
      logger.info('Action test_connection -> asking EnergyID');
      await service.flush();
      const snapshot = service.snapshot();
      return describeStatus(snapshot);
    },
  },
};

/** The status of a service snapshot as a multi-language message. */
export function describeStatus(snapshot) {
  switch (snapshot.status) {
    case STATUS.CONNECTED:
      return {
        en: `Connected to EnergyID${snapshot.recordName ? ` (${snapshot.recordName})` : ''}.`,
        fr: `Connecté à EnergyID${snapshot.recordName ? ` (${snapshot.recordName})` : ''}.`,
        de: `Mit EnergyID verbunden${snapshot.recordName ? ` (${snapshot.recordName})` : ''}.`,
        es: `Conectado a EnergyID${snapshot.recordName ? ` (${snapshot.recordName})` : ''}.`,
      };
    case STATUS.NEEDS_CLAIM:
      return {
        en: `Claim this device: open ${snapshot.claimUrl} and enter the code ${snapshot.claimCode}.`,
        fr: `Associez cet appareil : ouvrez ${snapshot.claimUrl} et saisissez le code ${snapshot.claimCode}.`,
        de: `Gerät zuordnen: Öffnen Sie ${snapshot.claimUrl} und geben Sie den Code ${snapshot.claimCode} ein.`,
        es: `Asocie este dispositivo: abra ${snapshot.claimUrl} e introduzca el código ${snapshot.claimCode}.`,
      };
    case STATUS.AUTH_ERROR:
      return {
        en: 'EnergyID refused the provisioning key or secret: check them in the configuration.',
        fr: 'EnergyID a refusé la clé ou le secret de provisionnement : vérifiez-les dans la configuration.',
        de: 'EnergyID hat den Provisioning-Schlüssel oder das Geheimnis abgelehnt: Prüfen Sie die Konfiguration.',
        es: 'EnergyID rechazó la clave o el secreto de aprovisionamiento: revíselos en la configuración.',
      };
    case STATUS.NOT_CONFIGURED:
      return {
        en: 'Enter the provisioning key and secret in the configuration first.',
        fr: "Saisissez d'abord la clé et le secret de provisionnement dans la configuration.",
        de: 'Geben Sie zuerst Provisioning-Schlüssel und Geheimnis in der Konfiguration ein.',
        es: 'Introduzca primero la clave y el secreto de aprovisionamiento en la configuración.',
      };
    default:
      return {
        en: `EnergyID cannot be reached: ${snapshot.lastError ?? 'unknown error'}.`,
        fr: `EnergyID est injoignable : ${snapshot.lastError ?? 'erreur inconnue'}.`,
        de: `EnergyID ist nicht erreichbar: ${snapshot.lastError ?? 'unbekannter Fehler'}.`,
        es: `No se puede contactar con EnergyID: ${snapshot.lastError ?? 'error desconocido'}.`,
      };
  }
}
