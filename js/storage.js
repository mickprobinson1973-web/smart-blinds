const BLINDS_KEY = 'smart-blinds-devices';

/**
 * Get all saved blinds.
 * @returns {Array<{id: string, name: string, deviceId: string, protocol: string}>}
 */
export function getBlinds() {
  try {
    return JSON.parse(localStorage.getItem(BLINDS_KEY)) || [];
  } catch {
    return [];
  }
}

/**
 * Save a new blind or update an existing one.
 */
export function saveBlind(blind) {
  const blinds = getBlinds();
  const idx = blinds.findIndex(b => b.id === blind.id);
  if (idx >= 0) {
    blinds[idx] = { ...blinds[idx], ...blind };
  } else {
    blinds.push(blind);
  }
  localStorage.setItem(BLINDS_KEY, JSON.stringify(blinds));
}

/**
 * Remove a saved blind by id.
 */
export function removeBlind(id) {
  const blinds = getBlinds().filter(b => b.id !== id);
  localStorage.setItem(BLINDS_KEY, JSON.stringify(blinds));
}

/**
 * Generate a simple unique id.
 */
export function generateId() {
  return crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2);
}
