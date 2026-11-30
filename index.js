// -----------------------------------------------------------------------------
// Entry point of the Gladys external integration (EnergyID).
//
// SDK wiring only: handlers are registered BEFORE connect(); the work lives in
// src/service.js (queue + upload), src/devices/ (the link device), src/scenes.js
// and src/widgets.js. The SDK reads GLADYS_HOST_API_URL, GLADYS_INTEGRATION_TOKEN
// and GLADYS_INTEGRATION_SELECTOR from the environment.
// -----------------------------------------------------------------------------

import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { normalizeConfig } from './src/config.js';
import { DEVICE_BLUEPRINTS, buildDiscoveredDevices } from './src/devices/index.js';
import { link } from './src/devices/link.js';
import { createService } from './src/service.js';
import { SCENE_ACTIONS } from './src/scenes.js';
import { WIDGETS, refreshWidgets } from './src/widgets.js';

const gladys = new GladysIntegration();
const service = createService({ gladys });

let config = normalizeConfig();
let stopLinkPush = () => {};

// --- Discovery: Gladys asks for the list of devices --------------------------
gladys.onScanRequest(async () => {
  logger.info('onScanRequest -> publishing discovered devices');
  await gladys.publishDiscoveredDevices(buildDiscoveredDevices(gladys, config));
});

// --- Manifest actions: buttons in the Configuration screen -------------------
for (const blueprint of DEVICE_BLUEPRINTS) {
  for (const [actionKey, handler] of Object.entries(blueprint.actions ?? {})) {
    gladys.onAction(actionKey, (fields) => handler(gladys, { fields, config, service }));
  }
}

// --- Scene actions -----------------------------------------------------------
for (const [actionKey, handler] of Object.entries(SCENE_ACTIONS)) {
  gladys.onSceneAction(actionKey, (fields) => handler(gladys, { fields, config, service }));
}

// --- Dashboard widgets -------------------------------------------------------
for (const [widgetKey, widget] of Object.entries(WIDGETS)) {
  gladys.onWidgetGet(widgetKey, (request) => widget.get(gladys, { ...request, config, service }));
  if (typeof widget.action === 'function') {
    gladys.onWidgetAction(widgetKey, (actionKey, params, { settings }) =>
      widget.action(gladys, { actionKey, params, settings, config, service }),
    );
  }
}

// Report the application-level status in the Configuration screen, and nudge
// the widget, only when the status really changes.
let lastStatus;
service.onChange(({ status }) => {
  if (status === lastStatus) {
    return;
  }
  lastStatus = status;
  refreshWidgets(gladys);
  gladys.setConnectionStatus(status === 'connected', statusMessage(status)).catch((err) => {
    logger.warn(`Connection status not published: ${err.message}`);
  });
});

function statusMessage(status) {
  switch (status) {
    case 'connected':
      return undefined;
    case 'needs_claim':
      return {
        en: 'Claim the device on EnergyID (see the "Test the connection" button).',
        fr: "Associez l'appareil sur EnergyID (voir le bouton « Tester la connexion »).",
        de: 'Ordnen Sie das Gerät in EnergyID zu (siehe Schaltfläche „Verbindung testen“).',
        es: 'Asocie el dispositivo en EnergyID (vea el botón «Probar la conexión»).',
      };
    case 'auth_error':
      return {
        en: 'EnergyID refused the provisioning key or secret.',
        fr: 'EnergyID a refusé la clé ou le secret de provisionnement.',
        de: 'EnergyID hat den Provisioning-Schlüssel oder das Geheimnis abgelehnt.',
        es: 'EnergyID rechazó la clave o el secreto de aprovisionamiento.',
      };
    case 'not_configured':
      return {
        en: 'Enter the provisioning key and secret.',
        fr: 'Saisissez la clé et le secret de provisionnement.',
        de: 'Geben Sie Provisioning-Schlüssel und Geheimnis ein.',
        es: 'Introduzca la clave y el secreto de aprovisionamiento.',
      };
    default:
      return {
        en: 'EnergyID cannot be reached.',
        fr: 'EnergyID est injoignable.',
        de: 'EnergyID ist nicht erreichbar.',
        es: 'No se puede contactar con EnergyID.',
      };
  }
}

// --- Configuration updated by the user ---------------------------------------
gladys.onConfigUpdated(async (newConfig) => {
  logger.info('onConfigUpdated -> new configuration received');
  config = normalizeConfig(newConfig);
  service.configure(config);
  service.start();
});

// --- Connection lifecycle ----------------------------------------------------
gladys.on('connected', async () => {
  try {
    config = normalizeConfig(await gladys.getConfig());
    await gladys.publishDiscoveredDevices(buildDiscoveredDevices(gladys, config));
    service.configure(config);
    stopLinkPush();
    stopLinkPush = link.startPush(gladys, service);
    service.start();
    refreshWidgets(gladys);
  } catch (err) {
    logger.error('Post-connection initialization failed', err);
    await gladys
      .setConnectionStatus(false, {
        en: 'Initialization failed, check the integration logs.',
        fr: "L'initialisation a échoué, consultez les logs de l'intégration.",
        de: 'Initialisierung fehlgeschlagen, siehe Logs der Integration.',
        es: 'Falló la inicialización, consulte los registros de la integración.',
      })
      .catch(() => {});
  }
});

gladys.on('disconnected', () => {
  stopLinkPush();
  stopLinkPush = () => {};
});

// --- Graceful shutdown -------------------------------------------------------
gladys.handleShutdown((signal) => {
  logger.info(`Received ${signal} -> graceful shutdown`);
  service.stop();
  stopLinkPush();
});

logger.info('Starting the EnergyID integration...');
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
