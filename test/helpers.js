// Fake EnergyID: a scripted `fetch`, so the tests never touch the network.
export function createFakeEnergyId({ claimed = true, helloStatus = 200, sendStatus = 200 } = {}) {
  const fake = {
    claimed,
    helloStatus,
    sendStatus,
    calls: [],
    async fetch(url, init) {
      const body = init.body ? JSON.parse(init.body) : undefined;
      fake.calls.push({ url, headers: init.headers, body });
      const reply = (status, data) => ({ status, ok: status < 300, json: async () => data });
      if (url.endsWith('/hello')) {
        if (fake.helloStatus !== 200) return reply(fake.helloStatus, {});
        return fake.claimed
          ? reply(200, {
              webhookUrl: 'https://hooks.example/webhook/abc',
              headers: { Authorization: 'Bearer t0ken' },
              webhookPolicy: { uploadInterval: 30 },
              recordName: 'My house',
            })
          : reply(200, {
              claimCode: 'ABC-123',
              claimUrl: 'https://claim.example/ABC',
              exp: 1900000000,
            });
      }
      return reply(fake.sendStatus, {});
    },
    sent() {
      return fake.calls.filter((call) => !call.url.endsWith('/hello'));
    },
  };
  return fake;
}

export const CREDENTIALS = {
  provisioning_key: 'key',
  provisioning_secret: 'secret',
  device_id: 'gladys-assistant',
  device_name: 'Gladys Assistant',
  upload_interval: 60,
};
