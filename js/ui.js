import * as ble from './ble.js';
import * as protocol from './protocol.js';
import * as storage from './storage.js';

const blindsList = document.getElementById('blinds-list');
const emptyState = document.getElementById('empty-state');
const settingsPanel = document.getElementById('settings-panel');
const debugLog = document.getElementById('debug-log');
const debugOutput = document.getElementById('debug-output');

// Track UI state per blind
const blindState = new Map(); // id -> { position, battery, connected }

export function log(msg) {
  if (!debugOutput) return;
  const line = `[${new Date().toLocaleTimeString()}] ${msg}`;
  debugOutput.textContent = line + '\n' + debugOutput.textContent;
  // Keep last 50 lines
  const lines = debugOutput.textContent.split('\n');
  if (lines.length > 50) {
    debugOutput.textContent = lines.slice(0, 50).join('\n');
  }
}

function getState(id) {
  if (!blindState.has(id)) {
    blindState.set(id, { position: null, battery: null, connected: false });
  }
  return blindState.get(id);
}

function updateConnectionStatus(id, connected) {
  const state = getState(id);
  state.connected = connected;
  const card = document.querySelector(`[data-blind-id="${id}"]`);
  if (!card) return;

  const dot = card.querySelector('.status-dot');
  const statusText = card.querySelector('.status-text');
  const controls = card.querySelector('.blind-controls');
  const connectBtn = card.querySelector('.btn-connect');

  dot.className = `status-dot ${connected ? 'connected' : 'disconnected'}`;
  statusText.textContent = connected ? 'Connected' : 'Disconnected';

  if (controls) controls.style.display = connected ? '' : 'none';
  if (connectBtn) connectBtn.style.display = connected ? 'none' : '';
}

function updatePosition(id, position) {
  const state = getState(id);
  state.position = position;
  const card = document.querySelector(`[data-blind-id="${id}"]`);
  if (!card) return;

  const slider = card.querySelector('.position-slider');
  const label = card.querySelector('.position-label');
  if (slider && !slider.matches(':active')) {
    slider.value = position;
  }
  if (label) {
    label.textContent = `${position}%`;
  }
}

function updateBattery(id, battery, charging) {
  const state = getState(id);
  state.battery = battery;
  const card = document.querySelector(`[data-blind-id="${id}"]`);
  if (!card) return;
  const batteryEl = card.querySelector('.battery-info');
  if (batteryEl) {
    batteryEl.textContent = `${battery}%${charging ? ' (charging)' : ''}`;
    batteryEl.style.display = '';
  }
}

async function handleConnect(blind) {
  const card = document.querySelector(`[data-blind-id="${blind.id}"]`);
  const connectBtn = card?.querySelector('.btn-connect');
  if (connectBtn) {
    connectBtn.textContent = 'Connecting...';
    connectBtn.disabled = true;
  }

  try {
    // Need to re-scan since Web Bluetooth can't reconnect without user gesture
    log(`Scanning for ${blind.name}...`);
    const device = await ble.scanForBlinds();
    log(`Found ${device.name || device.id}, connecting...`);

    const conn = await ble.connect(device);
    log(`Connected via ${conn.protocol} protocol`);

    // Update stored deviceId and protocol
    storage.saveBlind({ ...blind, deviceId: device.id, protocol: conn.protocol });

    // Listen for responses
    ble.onNotification(device.id, (data) => {
      if (!data) return;
      if (data.type === 'disconnected') {
        updateConnectionStatus(blind.id, false);
        log(`${blind.name} disconnected`);
        return;
      }
      log(`${blind.name}: ${JSON.stringify(data)}`);
      if (data.type === 'feedback') {
        updatePosition(blind.id, data.position);
      } else if (data.type === 'status') {
        updatePosition(blind.id, data.position);
        updateBattery(blind.id, data.battery, data.charging);
      }
    });

    // Map the blind's internal id to the BLE device id for commands
    blind._deviceId = device.id;
    updateConnectionStatus(blind.id, true);

    // Query initial status
    await ble.queryStatus(device.id);
  } catch (err) {
    log(`Connection failed: ${err.message}`);
    updateConnectionStatus(blind.id, false);
  } finally {
    if (connectBtn) {
      connectBtn.textContent = 'Connect';
      connectBtn.disabled = false;
    }
  }
}

async function handleCommand(blind, commandFn) {
  const deviceId = blind._deviceId;
  if (!deviceId || !ble.isConnected(deviceId)) {
    log(`${blind.name} not connected`);
    return;
  }
  try {
    const cmd = commandFn();
    await ble.sendCommand(deviceId, cmd);
    log(`Sent command to ${blind.name}`);
  } catch (err) {
    log(`Command failed: ${err.message}`);
  }
}

function createBlindCard(blind) {
  const card = document.createElement('div');
  card.className = 'blind-card';
  card.dataset.blindId = blind.id;

  const state = getState(blind.id);

  card.innerHTML = `
    <div class="blind-header">
      <div class="blind-name-row">
        <h3 class="blind-name">${blind.name}</h3>
        <span class="battery-info" style="display:none"></span>
      </div>
      <div class="blind-status">
        <span class="status-dot disconnected"></span>
        <span class="status-text">Disconnected</span>
      </div>
    </div>
    <button class="btn btn-connect">Connect</button>
    <div class="blind-controls" style="display:none">
      <div class="position-row">
        <input type="range" min="0" max="100" value="${state.position ?? 0}" class="position-slider">
        <span class="position-label">${state.position ?? 0}%</span>
      </div>
      <div class="button-row">
        <button class="btn btn-action btn-open">Open</button>
        <button class="btn btn-action btn-stop">Stop</button>
        <button class="btn btn-action btn-close">Close</button>
      </div>
    </div>
  `;

  // Wire events
  card.querySelector('.btn-connect').addEventListener('click', () => handleConnect(blind));

  card.querySelector('.btn-open').addEventListener('click', () =>
    handleCommand(blind, protocol.buildOpenCmd));

  card.querySelector('.btn-stop').addEventListener('click', () =>
    handleCommand(blind, protocol.buildStopCmd));

  card.querySelector('.btn-close').addEventListener('click', () =>
    handleCommand(blind, protocol.buildCloseCmd));

  // Position slider with debounce
  let sliderTimeout;
  const slider = card.querySelector('.position-slider');
  const label = card.querySelector('.position-label');

  slider.addEventListener('input', () => {
    label.textContent = `${slider.value}%`;
  });

  slider.addEventListener('change', () => {
    clearTimeout(sliderTimeout);
    sliderTimeout = setTimeout(() => {
      const pct = parseInt(slider.value);
      handleCommand(blind, () => protocol.buildPositionCmd(pct));
    }, 300);
  });

  return card;
}

export function renderBlinds() {
  const blinds = storage.getBlinds();
  blindsList.innerHTML = '';

  if (blinds.length === 0) {
    emptyState.style.display = '';
    return;
  }

  emptyState.style.display = 'none';
  for (const blind of blinds) {
    blindsList.appendChild(createBlindCard(blind));
  }
}

export async function addBlind() {
  try {
    log('Scanning for blinds...');
    const device = await ble.scanForBlinds();
    log(`Found: ${device.name || device.id}`);

    const conn = await ble.connect(device);
    log(`Connected via ${conn.protocol}`);

    const name = prompt('Name this blind:', device.name || 'Blind');
    if (!name) {
      ble.disconnect(device.id);
      return;
    }

    const blind = {
      id: storage.generateId(),
      name,
      deviceId: device.id,
      protocol: conn.protocol,
    };

    storage.saveBlind(blind);

    // Set up notification listener
    blind._deviceId = device.id;
    ble.onNotification(device.id, (data) => {
      if (!data) return;
      if (data.type === 'disconnected') {
        updateConnectionStatus(blind.id, false);
        log(`${blind.name} disconnected`);
        return;
      }
      log(`${blind.name}: ${JSON.stringify(data)}`);
      if (data.type === 'feedback') {
        updatePosition(blind.id, data.position);
      } else if (data.type === 'status') {
        updatePosition(blind.id, data.position);
        updateBattery(blind.id, data.battery, data.charging);
      }
    });

    renderBlinds();
    updateConnectionStatus(blind.id, true);

    await ble.queryStatus(device.id);
  } catch (err) {
    log(`Scan failed: ${err.message}`);
  }
}

export function showSettings() {
  settingsPanel.style.display = settingsPanel.style.display === 'none' ? '' : 'none';
  renderSettings();
}

function renderSettings() {
  const list = settingsPanel.querySelector('.settings-list');
  const blinds = storage.getBlinds();
  list.innerHTML = '';

  for (const blind of blinds) {
    const item = document.createElement('div');
    item.className = 'settings-item';
    item.innerHTML = `
      <span class="settings-name">${blind.name}</span>
      <div class="settings-actions">
        <button class="btn btn-small btn-rename">Rename</button>
        <button class="btn btn-small btn-forget">Forget</button>
      </div>
    `;

    item.querySelector('.btn-rename').addEventListener('click', () => {
      const newName = prompt('New name:', blind.name);
      if (newName) {
        storage.saveBlind({ ...blind, name: newName });
        renderBlinds();
        renderSettings();
      }
    });

    item.querySelector('.btn-forget').addEventListener('click', () => {
      if (confirm(`Forget "${blind.name}"?`)) {
        ble.disconnect(blind.deviceId);
        storage.removeBlind(blind.id);
        renderBlinds();
        renderSettings();
      }
    });

    list.appendChild(item);
  }

  if (blinds.length === 0) {
    list.innerHTML = '<p class="settings-empty">No saved blinds</p>';
  }
}

export function toggleDebug() {
  debugLog.style.display = debugLog.style.display === 'none' ? '' : 'none';
}
