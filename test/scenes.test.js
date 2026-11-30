import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { createEnergyIdClient } from '../src/energyid.js';
import { createService } from '../src/service.js';
import { SCENE_ACTIONS } from '../src/scenes.js';
import { CREDENTIALS, createFakeEnergyId } from './helpers.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const keysOf = (list) => (list ?? []).map((entry) => entry.key);
const declarationOf = (key) => manifest.scene_actions.find((entry) => entry.key === key);

function make(options) {
  const gladys = createFakeGladys();
  const fake = createFakeEnergyId(options);
  const service = createService({
    gladys,
    client: createEnergyIdClient({ fetchImpl: fake.fetch }),
  });
  service.configure(CREDENTIALS);
  return { gladys, fake, service };
}

test('send_reading queues the value and returns the declared outputs', async () => {
  const { gladys, fake, service } = make();
  const outputs = await SCENE_ACTIONS.send_reading(gladys, {
    fields: { metric: 'Total Power', value: '2,5' },
    service,
  });
  assert.deepEqual(outputs, { metric: 'total_power', value: 2.5, queued: 1 });
  assert.equal(fake.calls.length, 0, 'waits for the next upload');
  for (const key of Object.keys(outputs)) {
    assert.ok(keysOf(declarationOf('send_reading').outputs).includes(key), key);
  }
});

test('send_reading with send_now uploads immediately', async () => {
  const { gladys, fake, service } = make();
  const outputs = await SCENE_ACTIONS.send_reading(gladys, {
    fields: { metric: 'el', value: 1, send_now: true },
    service,
  });
  assert.equal(outputs.queued, 0);
  assert.equal(fake.sent().length, 1);
});

test('send_reading fails on a value that is not a number (the scene logs it)', async () => {
  const { gladys, service } = make();
  await assert.rejects(
    SCENE_ACTIONS.send_reading(gladys, { fields: { metric: 'el', value: 'n/a' }, service }),
    /not a number/,
  );
});

test('upload_now reports the outcome through its outputs, not by failing', async () => {
  const ok = make();
  ok.service.queueReading('el', 1);
  let outputs = await SCENE_ACTIONS.upload_now(ok.gladys, { service: ok.service });
  assert.deepEqual(outputs, { uploaded: true, queued: 0 });

  const down = make({ helloStatus: 500 });
  down.service.queueReading('el', 1);
  outputs = await SCENE_ACTIONS.upload_now(down.gladys, { service: down.service });
  assert.deepEqual(outputs, { uploaded: false, queued: 1 });
  for (const key of Object.keys(outputs)) {
    assert.ok(keysOf(declarationOf('upload_now').outputs).includes(key), key);
  }
});

test('trigger data only carries declared keys, as primitives', async () => {
  const { gladys, service } = make({ claimed: false });
  await service.flush();
  const failing = make({ helloStatus: 401 });
  await failing.service.flush();
  for (const { key, data } of [...gladys.fake.sceneEvents, ...failing.gladys.fake.sceneEvents]) {
    const trigger = manifest.scene_triggers.find((entry) => entry.key === key);
    const declared = [...keysOf(trigger.fields), ...keysOf(trigger.variables)];
    for (const [name, value] of Object.entries(data)) {
      assert.ok(declared.includes(name), `${key}.${name} is not declared`);
      assert.ok(value === null || typeof value !== 'object');
    }
  }
  assert.equal(gladys.fake.sceneEvents.length + failing.gladys.fake.sceneEvents.length, 2);
});
