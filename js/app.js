import { renderBlinds, addBlind, showSettings, toggleDebug } from './ui.js';

// Check for Web Bluetooth support
function checkBluetooth() {
  if (!navigator.bluetooth) {
    const msg = document.getElementById('ble-unsupported');
    if (msg) msg.style.display = '';
    return false;
  }
  return true;
}

function init() {
  const supported = checkBluetooth();

  // Wire up header buttons
  document.getElementById('btn-add').addEventListener('click', () => {
    if (!supported) {
      alert('Web Bluetooth is not supported in this browser. On iPhone, use the Bluefy app.');
      return;
    }
    addBlind();
  });

  document.getElementById('btn-settings').addEventListener('click', showSettings);
  document.getElementById('btn-debug').addEventListener('click', toggleDebug);

  // Empty state add button
  document.getElementById('btn-add-first')?.addEventListener('click', () => {
    if (!supported) {
      alert('Web Bluetooth is not supported in this browser. On iPhone, use the Bluefy app.');
      return;
    }
    addBlind();
  });

  // Render saved blinds
  renderBlinds();
}

// Register service worker
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

init();
