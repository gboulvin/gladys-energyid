// -----------------------------------------------------------------------------
// Dashboard widget (manifest `widgets`): the state of the EnergyID upload and a
// shortcut to upload now. The content is DECLARATIVE (no HTML): the core renders
// it. Check it in the tests with `validateWidgetContent`.
// -----------------------------------------------------------------------------

import { WIDGET_COLORS, createLogger } from '@gladysassistant/integration-sdk';
import { link } from './devices/link.js';
import { STATUS } from './service.js';

const logger = createLogger({ name: 'widgets' });

// Widget key, as declared in the manifest `widgets` field.
export const STATUS_WIDGET = 'energyid_status';

// Key of the `button` action the content declares.
const UPLOAD_NOW_ACTION = 'upload_now';

const STATUS_LABELS = {
  [STATUS.CONNECTED]: {
    value: { en: 'Connected', fr: 'Connecté', de: 'Verbunden', es: 'Conectado' },
    color: WIDGET_COLORS.SUCCESS,
  },
  [STATUS.NEEDS_CLAIM]: {
    value: { en: 'To claim', fr: 'À associer', de: 'Zuzuordnen', es: 'Por asociar' },
    color: WIDGET_COLORS.WARNING,
  },
  [STATUS.AUTH_ERROR]: {
    value: { en: 'Refused', fr: 'Refusé', de: 'Abgelehnt', es: 'Rechazado' },
    color: WIDGET_COLORS.DANGER,
  },
  [STATUS.ERROR]: {
    value: { en: 'Unreachable', fr: 'Injoignable', de: 'Nicht erreichbar', es: 'Inalcanzable' },
    color: WIDGET_COLORS.DANGER,
  },
  [STATUS.PENDING]: {
    value: { en: 'Connecting', fr: 'Connexion', de: 'Verbindung', es: 'Conectando' },
    color: WIDGET_COLORS.NEUTRAL,
  },
  [STATUS.NOT_CONFIGURED]: {
    value: {
      en: 'Not configured',
      fr: 'Non configuré',
      de: 'Nicht konfiguriert',
      es: 'Sin configurar',
    },
    color: WIDGET_COLORS.NEUTRAL,
  },
};

export const WIDGETS = {
  [STATUS_WIDGET]: {
    async get(gladys, { service }) {
      logger.debug(`onWidgetGet <- ${STATUS_WIDGET}`);
      const snapshot = service.snapshot();
      const ids = link.featureExternalIds(gladys);
      const items = [
        {
          label: { en: 'Connection', fr: 'Connexion', de: 'Verbindung', es: 'Conexión' },
          icon: 'wifi',
          ...STATUS_LABELS[snapshot.status],
        },
        {
          label: {
            en: 'Upload every',
            fr: 'Envoi toutes les',
            de: 'Senden alle',
            es: 'Envío cada',
          },
          icon: 'clock',
          value: `${snapshot.intervalSeconds} s`,
          color: WIDGET_COLORS.NEUTRAL,
        },
      ];
      if (snapshot.recordName) {
        items.push({
          label: { en: 'Record', fr: 'Dossier', de: 'Akte', es: 'Registro' },
          icon: 'home',
          value: snapshot.recordName,
          color: WIDGET_COLORS.NEUTRAL,
        });
      }
      if (snapshot.status === STATUS.NEEDS_CLAIM && snapshot.claimCode) {
        items.push({
          label: { en: 'Claim code', fr: "Code d'association", de: 'Zuordnungscode', es: 'Código' },
          icon: 'key',
          value: snapshot.claimCode,
          color: WIDGET_COLORS.WARNING,
        });
      }
      return {
        // The index.js nudges the widget when the status changes: the TTL is a
        // safety net.
        ttl_seconds: 300,
        components: [
          // Device-bound tiles: live, they follow the published states.
          {
            type: 'value',
            label: { en: 'Readings sent', fr: 'Mesures envoyées', de: 'Gesendet', es: 'Enviadas' },
            icon: 'upload-cloud',
            device_feature: ids.uploaded,
          },
          {
            type: 'value',
            label: { en: 'Waiting', fr: 'En attente', de: 'Wartend', es: 'En espera' },
            icon: 'inbox',
            device_feature: ids.queued,
          },
          { type: 'status', items },
          {
            type: 'button',
            label: {
              en: 'Upload now',
              fr: 'Envoyer maintenant',
              de: 'Jetzt senden',
              es: 'Enviar ahora',
            },
            icon: 'upload-cloud',
            style: 'secondary',
            action: { key: UPLOAD_NOW_ACTION },
          },
        ],
      };
    },

    async action(gladys, { actionKey, service }) {
      logger.info(`onWidgetAction <- ${STATUS_WIDGET}.${actionKey}`);
      if (actionKey !== UPLOAD_NOW_ACTION) {
        throw new Error(`Unknown widget action: ${actionKey}`);
      }
      await service.flush();
      const { status, queued } = service.snapshot();
      return status === STATUS.CONNECTED
        ? {
            en: `Uploaded (${queued} waiting).`,
            fr: `Envoyé (${queued} en attente).`,
            de: `Gesendet (${queued} wartend).`,
            es: `Enviado (${queued} en espera).`,
          }
        : {
            en: 'Nothing sent: check the connection to EnergyID.',
            fr: "Rien d'envoyé : vérifiez la connexion à EnergyID.",
            de: 'Nichts gesendet: Prüfen Sie die Verbindung zu EnergyID.',
            es: 'No se envió nada: compruebe la conexión con EnergyID.',
          };
    },
  },
};

/**
 * Freshness nudge: ask the core to re-pull every widget now (fire-and-forget,
 * rate-limited core-side, dropped while disconnected).
 */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
