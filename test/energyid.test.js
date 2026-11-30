import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EnergyIdAuthError,
  createEnergyIdClient,
  normalizeMetricKey,
  parseReading,
} from '../src/energyid.js';
import { CREDENTIALS, createFakeEnergyId } from './helpers.js';

const make = (options) => {
  const fake = createFakeEnergyId(options);
  const client = createEnergyIdClient({ fetchImpl: fake.fetch });
  client.configure({
    provisioningKey: CREDENTIALS.provisioning_key,
    provisioningSecret: CREDENTIALS.provisioning_secret,
    deviceId: CREDENTIALS.device_id,
    deviceName: CREDENTIALS.device_name,
  });
  return { fake, client };
};

test('normalizeMetricKey keeps a Home Assistant style object_id', () => {
  assert.equal(normalizeMetricKey('Total Active Power!'), 'total_active_power');
  assert.equal(normalizeMetricKey('  __el__ '), 'el');
  assert.equal(normalizeMetricKey('***'), '');
  assert.equal(normalizeMetricKey(undefined), '');
});

test('parseReading accepts numbers, numeric strings and decimal commas', () => {
  assert.equal(parseReading(12.5), 12.5);
  assert.equal(parseReading('1,5'), 1.5);
  assert.equal(parseReading(' 42 '), 42);
  assert.ok(Number.isNaN(parseReading('abc')));
  assert.ok(Number.isNaN(parseReading('')));
  assert.ok(Number.isNaN(parseReading(Infinity)));
});

test('hello sends the provisioning headers and the device identity', async () => {
  const { fake, client } = make();
  const hello = await client.authenticate();
  assert.deepEqual(hello, { claimed: true, recordName: 'My house', uploadInterval: 30 });
  const [call] = fake.calls;
  assert.equal(call.headers['X-Provisioning-Key'], 'key');
  assert.equal(call.headers['X-Provisioning-Secret'], 'secret');
  assert.deepEqual(call.body, { deviceId: 'gladys-assistant', deviceName: 'Gladys Assistant' });
  assert.ok(client.isClaimed());
});

test('an unclaimed device gets its claim URL and code, and cannot send yet', async () => {
  const { client } = make({ claimed: false });
  const hello = await client.authenticate();
  assert.equal(hello.claimed, false);
  assert.equal(hello.claimCode, 'ABC-123');
  assert.equal(hello.claimUrl, 'https://claim.example/ABC');
  assert.match(hello.expiresAt, /^20\d\d-/);
  await assert.rejects(client.send({ el: 1 }, 1), /not claimed/);
});

test('send posts the points with the session headers and the timestamp', async () => {
  const { fake, client } = make();
  await client.authenticate();
  await client.send({ el: 1.5 }, 1700000000);
  const [call] = fake.sent();
  assert.equal(call.url, 'https://hooks.example/webhook/abc');
  assert.equal(call.headers.Authorization, 'Bearer t0ken');
  assert.deepEqual(call.body, { el: 1.5, ts: 1700000000 });
});

test('401 and 403 are authentication errors and drop the session', async () => {
  for (const status of [401, 403]) {
    const { client } = make({ helloStatus: status });
    client.configure({
      provisioningKey: 'KEY-9f2',
      provisioningSecret: 'SECRET-7c1',
      deviceId: 'x',
    });
    await assert.rejects(client.authenticate(), (err) => {
      assert.ok(err instanceof EnergyIdAuthError);
      assert.equal(err.status, status);
      assert.ok(!/KEY-9f2|SECRET-7c1/.test(err.message), 'the message never carries a credential');
      return true;
    });
  }
  const { fake, client } = make();
  await client.authenticate();
  fake.sendStatus = 401;
  await assert.rejects(client.send({ el: 1 }, 1), EnergyIdAuthError);
  assert.equal(client.isClaimed(), false);
});

test('another HTTP error is a plain error', async () => {
  const { client } = make({ helloStatus: 500 });
  await assert.rejects(client.authenticate(), /HTTP 500/);
});

test('isConfigured needs the key, the secret and the device id', () => {
  const client = createEnergyIdClient({ fetchImpl: async () => {} });
  assert.equal(client.isConfigured(), false);
  client.configure({ provisioningKey: 'a', provisioningSecret: '', deviceId: 'x' });
  assert.equal(client.isConfigured(), false);
  client.configure({ provisioningKey: 'a', provisioningSecret: 'b', deviceId: 'x' });
  assert.equal(client.isConfigured(), true);
});
