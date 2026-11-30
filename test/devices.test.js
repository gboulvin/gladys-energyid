import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { DEVICE_BLUEPRINTS, buildDiscoveredDevices } from '../src/devices/index.js';
import { link, describeStatus } from '../src/devices/link.js';
import { STATUS, createService } from '../src/service.js';
import { createEnergyIdClient } from '../src/energyid.js';
import { normalizeConfig } from '../src/config.js';
import { CREDENTIALS, createFakeEnergyId } from './helpers.js';

const config = normalizeConfig();

test('every blueprint exposes the required shape', () => {
  for (const bp of DEVICE_BLUEPRINTS) {
    assert.equal(typeof bp.key, 'string');
    assert.equal(typeof bp.deviceExternalId, 'function');
    assert.equal(typeof bp.buildDevice, 'function');
  }
});

test('Gladys accepts the discovery payload', async () => {
  const gladys = createFakeGladys();
  await gladys.publishDiscoveredDevices(buildDiscoveredDevices(gladys, config));
  assert.equal(gladys.fake.discoveredDevices.length, DEVICE_BLUEPRINTS.length);
});

test('every feature carries the columns Gladys needs to create it', () => {
  const gladys = createFakeGladys();
  for (const device of buildDiscoveredDevices(gladys, config)) {
    for (const feature of device.features) {
      const where = `${device.name} / ${feature.name}`;
      assert.ok(feature.name, `${where}: name`);
      assert.ok(Number.isFinite(feature.min) && Number.isFinite(feature.max), `${where}: range`);
      assert.ok(feature.min <= feature.max, `${where}: min <= max`);
      assert.equal(typeof feature.read_only, 'boolean');
      assert.equal(typeof feature.has_feedback, 'boolean');
    }
  }
});

test('external ids come from the SDK and the device is never polled', () => {
  const gladys = createFakeGladys();
  const device = link.buildDevice(gladys, config);
  assert.equal(device.external_id, link.deviceExternalId(gladys));
  assert.ok(device.external_id.startsWith('ext:test-integration:'));
  assert.equal(device.should_poll, false);
  const ids = Object.values(link.featureExternalIds(gladys));
  assert.deepEqual(device.features.map((f) => f.external_id).sort(), ids.sort());
});

test('startPush publishes the states, and again when the service changes', async () => {
  const gladys = createFakeGladys();
  const fake = createFakeEnergyId();
  const service = createService({
    gladys,
    client: createEnergyIdClient({ fetchImpl: fake.fetch }),
  });
  service.configure(CREDENTIALS);
  const ids = link.featureExternalIds(gladys);
  const stop = link.startPush(gladys, service);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(gladys.fake.lastState(ids.connected), 0);
  service.queueReading('el', 1);
  await service.flush();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(gladys.fake.lastState(ids.connected), 1);
  assert.equal(gladys.fake.lastState(ids.uploaded), 1);
  assert.equal(gladys.fake.lastState(ids.queued), 0);
  stop();
});

test('describeStatus answers in the four languages for every status', () => {
  for (const status of Object.values(STATUS)) {
    const message = describeStatus({ status, claimUrl: 'u', claimCode: 'c', lastError: 'e' });
    for (const lang of ['en', 'fr', 'de', 'es']) {
      assert.ok(message[lang], `${status}: ${lang}`);
    }
  }
});

test('the test_connection action reports the claim code of an unclaimed device', async () => {
  const gladys = createFakeGladys();
  const fake = createFakeEnergyId({ claimed: false });
  const service = createService({
    gladys,
    client: createEnergyIdClient({ fetchImpl: fake.fetch }),
  });
  service.configure(CREDENTIALS);
  const message = await link.actions.test_connection(gladys, { service });
  assert.match(message.en, /ABC-123/);
});
