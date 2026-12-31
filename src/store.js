// On-device storage. Every key is prefixed with the app name, because GitHub Pages puts all of
// Oli's apps on one origin (guitarmanj55.github.io) and they would otherwise share localStorage.
// Pure: takes the storage object, so tests can pass a Map-backed fake.

export const PREFIX = 'last-lift-out:';

export function makeStore(storage, prefix = PREFIX) {
  return {
    get(key, fallback = null) {
      try {
        const raw = storage.getItem(prefix + key);
        return raw == null ? fallback : JSON.parse(raw);
      } catch {
        return fallback; // blocked storage or corrupt JSON: start fresh rather than crash
      }
    },
    set(key, value) {
      try {
        storage.setItem(prefix + key, JSON.stringify(value));
        return true;
      } catch {
        return false; // quota or private mode
      }
    },
  };
}

export function addItem(items, text, now = Date.now()) {
  const clean = String(text).trim();
  if (!clean) return items;
  return [{ id: now.toString(36) + Math.random().toString(36).slice(2, 6), text: clean, at: now }, ...items];
}
