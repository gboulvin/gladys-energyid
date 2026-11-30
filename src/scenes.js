// -----------------------------------------------------------------------------
// Scene actions (manifest `scene_actions`). Scene TRIGGERS are fired by the
// service, see src/service.js.
//
// Rules that matter: `fields` arrive resolved (variables substituted); resolve
// the declared `outputs` (scalars); throwing fails THIS action only; never fire
// a scene event as a consequence of an action (a scene could loop).
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { STATUS } from './service.js';

const logger = createLogger({ name: 'scenes' });

export const SCENE_ACTIONS = {
  // Queue a reading: it goes out with the next upload (60 s by default).
  async send_reading(gladys, { fields, service }) {
    logger.info(`Scene action send_reading <- ${fields.metric}`);
    const { metric, value } = service.queueReading(fields.metric, fields.value);
    if (fields.send_now === true) {
      await service.flush();
    }
    const snapshot = service.snapshot();
    return { metric, value, queued: snapshot.queued };
  },

  // Upload what is waiting now, without waiting for the interval.
  async upload_now(gladys, { service }) {
    logger.info('Scene action upload_now');
    await service.flush();
    const snapshot = service.snapshot();
    return { uploaded: snapshot.status === STATUS.CONNECTED, queued: snapshot.queued };
  },
};
