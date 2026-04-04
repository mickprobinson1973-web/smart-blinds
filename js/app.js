import { renderBlinds, addBlind, showSettings, toggleDebug, log } from './ui.js';

// Detect the BLE environment
function detectEnvironment() {
  const ua = navigator.userAgent;
  const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const hasBluetooth = !!navigator.bluetooth;

  let env;
  if (hasBluetooth && !isIOS) {
    env = 'chrome'; // Chrome/Edge/Brave on desktop or Android
  } else if (hasBluetooth && isIOS) {
    env = 'ios-ble'; // Bluefy or iOSWebBLE providing Web Bluetooth
  } else if (isIOS) {
    env = 'ios-no-ble'; // Safari or standalone PWA without BLE extension
  } else {
    env = 'unsupported'; // Firefox or other browser without Web Bluetooth
  }

  return { env, isIOS, isStandalone, hasBluetooth };
}

function showSetupGuide(envInfo) {
  const { env, isIOS, isStandalone } = envInfo;
  const guide = document.getElementById('setup-guide');
  const banner = document.getElementById('ble-unsupported');

  if (env === 'chrome') {
    // All good, BLE works natively
    return;
  }

  if (env === 'ios-ble') {
    // BLE is available on iOS — user has iOSWebBLE or Bluefy
    if (isStandalone) {
      log('Running as standalone PWA with BLE support');
    } else {
      // Suggest adding to home screen for better experience
      banner.innerHTML = `
        <strong>Tip:</strong> Tap the Share button and "Add to Home Screen" for a full-screen app experience.
      `;
      banner.className = 'banner banner-info';
      banner.style.display = '';
    }
    return;
  }

  if (env === 'ios-no-ble') {
    // iOS without BLE — show setup guide
    guide.style.display = '';
    return;
  }

  // Unsupported browser (Firefox, etc.)
  banner.innerHTML = 'Web Bluetooth is not supported in this browser. Use <strong>Chrome</strong> on desktop/Android.';
  banner.style.display = '';
}

function init() {
  const envInfo = detectEnvironment();
  const supported = envInfo.hasBluetooth;

  log(`Environment: ${envInfo.env}, standalone: ${envInfo.isStandalone}, BLE: ${envInfo.hasBluetooth}`);

  showSetupGuide(envInfo);

  // Wire up header buttons
  document.getElementById('btn-add').addEventListener('click', () => {
    if (!supported) {
      document.getElementById('setup-guide').style.display = '';
      return;
    }
    addBlind();
  });

  document.getElementById('btn-settings').addEventListener('click', showSettings);
  document.getElementById('btn-debug').addEventListener('click', toggleDebug);

  // Empty state add button
  document.getElementById('btn-add-first')?.addEventListener('click', () => {
    if (!supported) {
      document.getElementById('setup-guide').style.display = '';
      return;
    }
    addBlind();
  });

  // Dismiss setup guide
  document.getElementById('btn-dismiss-guide')?.addEventListener('click', () => {
    document.getElementById('setup-guide').style.display = 'none';
  });

  // Dismiss onboarding if already seen
  if (localStorage.getItem('smart-blinds-onboarded')) {
    document.getElementById('setup-guide').style.display = 'none';
  }

  // Render saved blinds
  renderBlinds();
}

// Register service worker
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

init();
