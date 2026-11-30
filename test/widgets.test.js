import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { buildDiscoveredDevices } from '../src/devices/index.js';
import { createEnergyIdClient } from '../src/energyid.js';
import { STATUS, createService } from '../src/service.js';
import { STATUS_WIDGET, WIDGETS, refreshWidgets } from '../src/widgets.js';
import { normalizeConfig } from '../src/config.js';
import { CREDENTIALS, createFakeEnergyId } from './helpers.js';

const widget = WIDGETS[STATUS_WIDGET];

function make(options) {
  const gladys = createFakeGladys();
  const fake = createFakeEnergyId(options);
  const service = createService({
    gladys,
    client: createEnergyIdClient({ fetchImpl: fake.fetch }),
  });
  return { gladys, fake, service };
}

const getContent = ({ gladys, service }) =>
  widget.get(gladys, { settings: {}, language: 'en', units: 'metric', service });

test('the content is valid in every status', async () => {
  for (const options of [
    { claimed: true },
    { claimed: false },
    { helloStatus: 401 },
    { helloStatus: 500 },
  ]) {
    const ctx = make(options);
    ctx.service.configure(CREDENTIALS);
    await ctx.service.flush();
    assert.deepEqual(validateWidgetContent(await getContent(ctx)), [], JSON.stringify(options));
  }
  const unconfigured = make();
  unconfigured.service.configure(normalizeConfig());
  assert.equal(unconfigured.service.snapshot().status, STATUS.NOT_CONFIGURED);
  assert.deepEqual(validateWidgetContent(await getContent(unconfigured)), []);
});

test('an unclaimed device shows its claim code', async () => {
  const ctx = make({ claimed: false });
  ctx.service.configure(CREDENTIALS);
  await ctx.service.flush();
  const status = (await getContent(ctx)).components.find((c) => c.type === 'status');
  assert.ok(status.items.some((item) => item.value === 'ABC-123'));
});

test('the live tiles reference features the integration publishes', async () => {
  const ctx = make();
  const featureIds = new Set(
    buildDiscoveredDevices(ctx.gladys, normalizeConfig()).flatMap((d) =>
      d.features.map((f) => f.external_id),
    ),
  );
  const tiles = (await getContent(ctx)).components.filter((c) => c.device_feature);
  assert.ok(tiles.length > 0);
  for (const tile of tiles) {
    assert.ok(featureIds.has(tile.device_feature), tile.device_feature);
  }
});

test('the button uploads now and answers a short toast in every language', async () => {
  const ctx = make();
  ctx.service.configure(CREDENTIALS);
  ctx.service.queueReading('el', 1);
  const button = (await getContent(ctx)).components.find((c) => c.type === 'button');
  const message = await widget.action(ctx.gladys, {
    actionKey: button.action.key,
    params: {},
    service: ctx.service,
  });
  assert.equal(ctx.fake.sent().length, 1);
  for (const lang of ['en', 'fr', 'de', 'es']) {
    assert.ok(message[lang] && message[lang].length <= 200, lang);
  }
});

test('a failed upload tells the user, and an unknown action fails', async () => {
  const ctx = make({ helloStatus: 500 });
  ctx.service.configure(CREDENTIALS);
  const message = await widget.action(ctx.gladys, {
    actionKey: 'upload_now',
    params: {},
    service: ctx.service,
  });
  assert.match(message.en, /Nothing sent/);
  await assert.rejects(
    widget.action(ctx.gladys, { actionKey: 'nope', params: {}, service: ctx.service }),
    /Unknown widget action/,
  );
});

test('refreshWidgets nudges every widget', () => {
  const gladys = createFakeGladys();
  refreshWidgets(gladys);
  assert.deepEqual(gladys.fake.widgetRefreshes, Object.keys(WIDGETS));
});
