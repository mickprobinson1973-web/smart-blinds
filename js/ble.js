import { MOTIONBLINDS, TUISS, buildStatusQuery, parseResponse } from './protocol.js';

const connections = new Map(); // deviceId -> { device, server, cmdChar, notifyChar, protocol }
const listeners = new Map();  // deviceId -> Set<callback>

/**
 * Scan for blinds using Web Bluetooth.
 * Must be called from a user gesture (click/tap).
 * Tries MotionBlinds service first, falls back to Tuiss.
 */
export async function scanForBlinds() {
  const device = await navigator.bluetooth.requestDevice({
    filters: [
      { services: [MOTIONBLINDS.SERVICE] },
      { services: [TUISS.SERVICE] },
    ],
    optionalServices: [MOTIONBLINDS.SERVICE, TUISS.SERVICE],
  });
  return device;
}

/**
 * Connect to a blind device and discover services.
 */
export async function connect(device) {
  if (connections.has(device.id)) {
    return connections.get(device.id);
  }

  const server = await device.gatt.connect();

  // Try MotionBlinds first
  let protocol = 'motionblinds';
  let service, cmdChar, notifyChar;

  try {
    service = await server.getPrimaryService(MOTIONBLINDS.SERVICE);
    cmdChar = await service.getCharacteristic(MOTIONBLINDS.CMD_CHAR);
    notifyChar = await service.getCharacteristic(MOTIONBLINDS.NOTIFY_CHAR);
  } catch {
    // Fall back to Tuiss
    protocol = 'tuiss';
    service = await server.getPrimaryService(TUISS.SERVICE);
    const chars = await service.getCharacteristics();
    // Tuiss uses the notification characteristic for communication
    notifyChar = chars.find(c => c.uuid === TUISS.NOTIFY_CHAR) || chars[0];
    cmdChar = chars.find(c => c.properties.write || c.properties.writeWithoutResponse) || notifyChar;

    // Send Tuiss connection handshake
    await cmdChar.writeValueWithoutResponse(TUISS.CONNECT_MSG);
  }

  // Subscribe to notifications
  await notifyChar.startNotifications();
  notifyChar.addEventListener('characteristicvaluechanged', (event) => {
    const dataView = event.target.value;
    const parsed = parseResponse(dataView);
    const cbs = listeners.get(device.id);
    if (cbs) {
      for (const cb of cbs) {
        cb(parsed);
      }
    }
  });

  // Listen for disconnection
  device.addEventListener('gattserverdisconnected', () => {
    connections.delete(device.id);
    const cbs = listeners.get(device.id);
    if (cbs) {
      for (const cb of cbs) {
        cb({ type: 'disconnected' });
      }
    }
  });

  const conn = { device, server, cmdChar, notifyChar, protocol };
  connections.set(device.id, conn);
  return conn;
}

/**
 * Send a command to a connected blind.
 */
export async function sendCommand(deviceId, commandBytes) {
  const conn = connections.get(deviceId);
  if (!conn) throw new Error('Not connected');
  await conn.cmdChar.writeValueWithoutResponse(commandBytes);
}

/**
 * Query current status of a connected blind.
 */
export async function queryStatus(deviceId) {
  await sendCommand(deviceId, buildStatusQuery());
}

/**
 * Disconnect from a blind.
 */
export function disconnect(deviceId) {
  const conn = connections.get(deviceId);
  if (conn && conn.server.connected) {
    conn.server.disconnect();
  }
  connections.delete(deviceId);
}

/**
 * Register a callback for notifications from a blind.
 */
export function onNotification(deviceId, callback) {
  if (!listeners.has(deviceId)) {
    listeners.set(deviceId, new Set());
  }
  listeners.get(deviceId).add(callback);
  return () => listeners.get(deviceId).delete(callback);
}

/**
 * Check if a device is currently connected.
 */
export function isConnected(deviceId) {
  const conn = connections.get(deviceId);
  return conn && conn.server.connected;
}

/**
 * Get the protocol type for a connected device.
 */
export function getProtocol(deviceId) {
  const conn = connections.get(deviceId);
  return conn ? conn.protocol : null;
}
