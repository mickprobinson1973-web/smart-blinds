import assert from 'node:assert/strict';
import test from 'node:test';
import { connect, disconnect, queryStatus } from '../js/ble.js';
import {
  buildTuissCloseCmd,
  buildTuissOpenCmd,
  buildTuissPositionCmd,
  buildTuissStopCmd,
  buildTuissTimestamp,
  parseResponse,
  TUISS,
} from '../js/protocol.js';

test('builds a Tuiss timestamp command', () => {
  const timestamp = buildTuissTimestamp(new Date(2026, 11, 13, 20, 45, 9));

  assert.deepEqual([...timestamp], [
    0xff, 0x78, 0xea, 0x41, 0x02, 0x00,
    0x1a, 0x0c, 0x0d, 0x14, 0x2d, 0x09,
  ]);
});

test('recognizes the TS5200 Tuiss status response', () => {
  const response = parseResponse(new DataView(Uint8Array.from([
    0xff, 0x01, 0x02, 0x03, 0xd4, 0x00, 0x00,
  ]).buffer));

  assert.deepEqual(response, {
    type: 'status',
    protocol: 'tuiss',
    batteryLow: false,
  });
  assert.deepEqual([...TUISS.STATUS_QUERY], [0xff, 0x78, 0xea, 0x41, 0xf0, 0x03, 0x01]);
});

test('recognizes TS5200 D2 status responses with battery level', () => {
  const response = parseResponse(new DataView(Uint8Array.from([
    0xff, 0x01, 0x02, 0x03, 0xd2, 0x02, 0x62, 0xdb, 0x03,
  ]).buffer));

  assert.deepEqual(response, {
    type: 'status',
    protocol: 'tuiss',
    battery: 98,
    batteryLow: false,
  });
});

test('recognizes captured TS5200 D2 status variants', () => {
  for (const frame of [
    [0xff, 0x01, 0x02, 0x03, 0xd2, 0x02, 0x61, 0xd2, 0x03],
    [0xff, 0x01, 0x02, 0x03, 0xd2, 0x02, 0x62, 0xd8, 0x03],
  ]) {
    const response = parseResponse(new DataView(Uint8Array.from(frame).buffer));
    assert.equal(response.type, 'status');
    assert.equal(response.protocol, 'tuiss');
  }
});

test('builds Tuiss open, close, stop, and position commands', () => {
  assert.deepEqual([...buildTuissOpenCmd()], [0xff, 0x78, 0xea, 0x41, 0xbf, 0x03, 0x00, 0x00]);
  assert.deepEqual([...buildTuissCloseCmd()], [0xff, 0x78, 0xea, 0x41, 0xbf, 0x03, 0xe8, 0x03]);
  assert.deepEqual([...buildTuissStopCmd()], [0xff, 0x78, 0xea, 0x41, 0x5f, 0x03, 0x01]);
  assert.deepEqual([...buildTuissPositionCmd(50)], [0xff, 0x78, 0xea, 0x41, 0xbf, 0x03, 0xf4, 0x01]);
});

test('connects to Tuiss with its handshake, timestamp, and status query', async () => {
  const writes = [];
  const commandCharacteristic = {
    uuid: TUISS.CMD_CHAR,
    properties: { write: true, writeWithoutResponse: false },
    writeValueWithResponse: async value => writes.push([...value]),
  };
  const notifyCharacteristic = {
    uuid: TUISS.NOTIFY_CHAR,
    properties: { notify: true },
    startNotifications: async () => notifyCharacteristic,
    addEventListener() {},
  };
  const service = {
    getCharacteristics: async () => [commandCharacteristic, notifyCharacteristic],
  };
  const server = {
    connected: true,
    connect: async () => server,
    getPrimaryService: async uuid => {
      if (uuid === TUISS.SERVICE) return service;
      throw new Error('Service not found');
    },
    disconnect() {
      server.connected = false;
    },
  };
  const device = {
    id: 'ts5200-test',
    name: 'TS5200',
    gatt: { connect: async () => server },
    addEventListener() {},
    removeEventListener() {},
  };

  await connect(device);
  await queryStatus(device.id);

  assert.deepEqual(writes[0], [...TUISS.CONNECT_MSG]);
  assert.deepEqual(writes[1].slice(0, 6), [0xff, 0x78, 0xea, 0x41, 0x02, 0x00]);
  assert.deepEqual(writes[2], [...TUISS.STATUS_QUERY]);
  disconnect(device.id);
});
