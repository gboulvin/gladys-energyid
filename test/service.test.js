import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { createEnergyIdClient } from '../src/energyid.js';
import { MAX_QUEUED, STATUS, createService } from '../src/service.js';
import { CREDENTIALS, createFakeEnergyId } from './helpers.js';

function make(options) {
  const fake = createFakeEnergyId(options);
  const gladys = createFakeGladys();
  const service = createService({
    gladys,
    client: createEnergyIdClient({ fetchImpl: fake.fetch }),
    now: () => 1_700_000_000_000,
  });
  service.configure(CREDENTIALS);
  return { fake, gladys, service };
}

test('without credentials nothing is sent', async () => {
  const { fake, service } = make();
  service.configure({ ...CREDENTIALS, provisioning_key: '' });
  service.queueReading('el', 1);
  await service.flush();
  assert.equal(service.snapshot().status, STATUS.NOT_CONFIGURED);
  assert.equal(fake.calls.length, 0);
});

test('queued readings are uploaded in one request per timestamp, then cleared', async () => {
  const { fake, service } = make();
  service.queueReading('Total Power', '1,5');
  service.queueReading('pv', 2);
  service.queueReading('pv', 3, 1_700_000_005_000);
  assert.equal(service.snapshot().queued, 3);
  await service.flush();
  assert.deepEqual(
    fake.sent().map((call) => call.body),
    [
      { total_power: 1.5, pv: 2, ts: 1_700_000_000 },
      { pv: 3, ts: 1_700_000_005 },
    ],
  );
  const snapshot = service.snapshot();
  assert.equal(snapshot.status, STATUS.CONNECTED);
  assert.equal(snapshot.queued, 0);
  assert.equal(snapshot.uploadedTotal, 3);
  assert.equal(snapshot.recordName, 'My house');
  assert.equal(snapshot.intervalSeconds, 30, "EnergyID's policy wins over the config");
});

test('an unusable metric or value is refused', () => {
  const { service } = make();
  assert.throws(() => service.queueReading('***', 1), /metric key is empty/);
  assert.throws(() => service.queueReading('el', 'abc'), /not a number/);
  assert.equal(service.snapshot().queued, 0);
});

test('the queue is bounded: the oldest readings are dropped', () => {
  const { service } = make();
  for (let i = 0; i < MAX_QUEUED + 10; i += 1) {
    service.queueReading('el', i);
  }
  assert.equal(service.snapshot().queued, MAX_QUEUED);
});

test('an unclaimed device keeps its readings and fires claim_required once', async () => {
  const { gladys, service } = make({ claimed: false });
  service.queueReading('el', 1);
  await service.flush();
  await service.flush();
  const snapshot = service.snapshot();
  assert.equal(snapshot.status, STATUS.NEEDS_CLAIM);
  assert.equal(snapshot.queued, 1);
  assert.equal(snapshot.claimCode, 'ABC-123');
  assert.deepEqual(gladys.fake.sceneEvents, [
    {
      key: 'claim_required',
      data: { claim_url: 'https://claim.example/ABC', claim_code: 'ABC-123' },
    },
  ]);
});

test('claiming then flushing uploads what waited', async () => {
  const { fake, service } = make({ claimed: false });
  service.queueReading('el', 1);
  await service.flush();
  fake.claimed = true;
  await service.flush();
  assert.equal(service.snapshot().status, STATUS.CONNECTED);
  assert.equal(service.snapshot().queued, 0);
});

test('refused credentials fire upload_failed once and keep the readings', async () => {
  const { fake, gladys, service } = make({ helloStatus: 401 });
  service.queueReading('el', 1);
  await service.flush();
  await service.flush();
  assert.equal(service.snapshot().status, STATUS.AUTH_ERROR);
  assert.equal(service.snapshot().queued, 1);
  assert.equal(gladys.fake.sceneEvents.length, 1);
  assert.equal(gladys.fake.sceneEvents[0].key, 'upload_failed');
  assert.equal(gladys.fake.sceneEvents[0].data.reason, 'auth');
  // Recovery re-arms the trigger.
  fake.helloStatus = 200;
  await service.flush();
  assert.equal(service.snapshot().status, STATUS.CONNECTED);
  fake.sendStatus = 500;
  service.queueReading('el', 2);
  await service.flush();
  assert.equal(service.snapshot().status, STATUS.ERROR);
  assert.equal(gladys.fake.sceneEvents.at(-1).data.reason, 'network');
});

test('a failure midway does not resend what EnergyID already accepted', async () => {
  const { fake, service } = make();
  service.queueReading('a', 1);
  service.queueReading('b', 2, 1_700_000_005_000);
  await service.flush(); // hello only matters here: make the 2nd request fail
  assert.equal(service.snapshot().queued, 0);
  service.queueReading('a', 1);
  service.queueReading('b', 2, 1_700_000_005_000);
  const realFetch = fake.fetch;
  let posts = 0;
  const failing = createService({
    gladys: createFakeGladys(),
    client: createEnergyIdClient({
      fetchImpl: async (url, init) => {
        if (!url.endsWith('/hello')) {
          posts += 1;
          if (posts === 2) return { status: 500, ok: false, json: async () => ({}) };
        }
        return realFetch(url, init);
      },
    }),
    now: () => 1_700_000_000_000,
  });
  failing.configure(CREDENTIALS);
  failing.queueReading('a', 1);
  failing.queueReading('b', 2, 1_700_000_005_000);
  await failing.flush();
  assert.equal(failing.snapshot().queued, 1, 'only the second batch is still waiting');
});

test('onChange listeners hear about the changes, and can unsubscribe', () => {
  const { service } = make();
  const seen = [];
  const off = service.onChange((snapshot) => seen.push(snapshot.queued));
  service.queueReading('el', 1);
  off();
  service.queueReading('el', 2);
  assert.deepEqual(seen, [1]);
});

test('start uploads on a timer and stop cancels it', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { fake, service } = make();
  service.queueReading('el', 1);
  service.start();
  t.mock.timers.tick(0);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(fake.sent().length, 1);
  service.stop();
  service.queueReading('el', 2);
  t.mock.timers.tick(120_000);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(fake.sent().length, 1, 'nothing after stop');
});
