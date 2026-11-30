import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig, DEFAULT_CONFIG } from '../src/config.js';

test('normalizeConfig returns the defaults and empty credentials with no argument', () => {
  assert.deepEqual(normalizeConfig(), {
    ...DEFAULT_CONFIG,
    provisioning_key: '',
    provisioning_secret: '',
  });
});

test('normalizeConfig keeps user values and trims the texts', () => {
  const config = normalizeConfig({
    provisioning_key: ' k ',
    provisioning_secret: 's',
    device_id: 'home-1',
    device_name: 'Home',
  });
  assert.equal(config.provisioning_key, 'k');
  assert.equal(config.device_id, 'home-1');
  assert.equal(config.device_name, 'Home');
});

test('blank texts fall back to the defaults', () => {
  const config = normalizeConfig({ device_id: '  ', device_name: '' });
  assert.equal(config.device_id, DEFAULT_CONFIG.device_id);
  assert.equal(config.device_name, DEFAULT_CONFIG.device_name);
});

test('upload_interval is coerced to a number and kept within the manifest range', () => {
  assert.equal(normalizeConfig({ upload_interval: '120' }).upload_interval, 120);
  assert.equal(normalizeConfig({ upload_interval: 1 }).upload_interval, 10);
  assert.equal(normalizeConfig({ upload_interval: 99999 }).upload_interval, 3600);
  assert.equal(normalizeConfig({ upload_interval: 'abc' }).upload_interval, 60);
});
