// Everything permanent, kept on this phone. Two copies, so one damaged write never loses your gold cards.
import { CARDS } from './data/cards.js';
import { FOUND, UNLOCK_KILLS } from './data/guns.js';

const KEY = 'last-lift-out:save', OLD = `${KEY}-old`, DAY = 'last-lift-out:day', VERSION = 1;
const CITIES = ['downtown'];
const SETTINGS = { sound: true, shake: true, blood: true, shadows: true, swapSticks: false };
const GOLD = new Map(CARDS.filter(c => c.type === 'gold').map(c => [c.id, c.max]));
/** UPGRADES[n] turns a version n save into version n + 1. */
const UPGRADES = {};

const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const amount = v => (Number.isFinite(v) && v > 0 ? v : 0);
const whole = v => Math.floor(amount(v));
const timeOrNull = v => (amount(v) || null);
const freshCity = () => ({ best: 0, longest: 0, kills: 0, fastest: null, escapedDay: null, yesterday: null });

const canStart = (data, gun) => gun === 'pistol' || (FOUND.includes(gun) && (data.gunKills[gun] ?? 0) >= UNLOCK_KILLS);

/** Copies only known fields, repairing odd values. Returns null if it isn't a save at all. */
function clean(raw) {
  if (!isObj(raw) || !isObj(raw.gold) || !Number.isInteger(raw.dayNo) || raw.dayNo < 1) return null;
  const from = k => (isObj(raw[k]) ? raw[k] : {}), data = { version: VERSION, dayNo: raw.dayNo, gold: {}, gunKills: {}, city: {}, unlocked: [...CITIES], settings: {} };
  for (const [id, max] of GOLD) { const l = Math.min(max, whole(raw.gold[id])); if (l) data.gold[id] = l; }
  for (const g of FOUND) { const n = whole(from('gunKills')[g]); if (n) data.gunKills[g] = n; }
  data.startGun = canStart(data, raw.startGun) ? raw.startGun : 'pistol';
  for (const k of CITIES) {
    const c = isObj(from('city')[k]) ? from('city')[k] : {}, y = c.yesterday;
    data.city[k] = { best: whole(c.best), longest: amount(c.longest), kills: whole(c.kills), fastest: timeOrNull(c.fastest), escapedDay: timeOrNull(c.escapedDay), yesterday: isObj(y) && Number.isFinite(y.t) ? y : null };
  }
  for (const k of Object.keys(SETTINGS)) data.settings[k] = typeof from('settings')[k] === 'boolean' ? raw.settings[k] : SETTINGS[k];
  return data;
}

/** -> { data } or { newer: true } or { bad: true } */
function read(text) {
  try {
    let raw = JSON.parse(text);
    if (raw?.version > VERSION) return { newer: true };
    if (!Number.isInteger(raw?.version)) return { bad: true };
    while (raw.version < VERSION) raw = UPGRADES[raw.version](raw);
    const data = clean(raw);
    return data ? { data } : { bad: true };
  } catch { return { bad: true }; }
}

function checksum(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function openSave(storage) {
  let data = clean({ dayNo: 1, gold: {} }), status = 'fresh', locked = false, lastGood = null;
  const lock = () => { locked = true; status = 'blocked'; };

  try {
    const main = storage.getItem(KEY), old = storage.getItem(OLD);
    const a = main === null ? {} : read(main), b = old === null ? {} : read(old);
    // Written by a later version of the game: leave it exactly as it is
    if (a.newer || b.newer) lock();
    else {
      const good = a.data ?? b.data;
      if (good) { data = good; lastGood = a.data ? main : old; status = a.data ? 'ok' : 'recovered'; }
      if (a.bad || (b.bad && !good)) {
        try { storage.setItem(`${KEY}:damaged`, a.bad ? main : old); } catch { if (!good) lock(); }
      }
    }
  } catch { lock(); }

  function write() {
    if (locked) return;
    const text = JSON.stringify(data);
    try {
      if (lastGood !== null) storage.setItem(OLD, lastGood);
      storage.setItem(KEY, text);
      lastGood = text; status = 'ok';
    } catch { status = 'blocked'; }
  }
  const attempt = fn => { if (locked) return null; try { return fn(); } catch { return null; } };

  const save = {
    get data() { return data; },
    /** fresh, ok, recovered, or blocked (nothing is being kept) */
    get status() { return status; },
    addGold(id) {
      if (!GOLD.has(id)) return;
      data.gold[id] = Math.min(GOLD.get(id), (data.gold[id] ?? 0) + 1); write();
    },
    canStart: gun => canStart(data, gun),
    setStartGun(gun) { if (canStart(data, gun)) { data.startGun = gun; write(); } },
    setSetting(k, v) { if (k in SETTINGS) { data.settings[k] = Boolean(v); write(); } },
    endDay({ city = 'downtown', escaped = false, gunKills = {}, ...result }) {
      const c = data.city[city] ??= freshCity();
      c.best = Math.max(c.best, whole(result.score)); c.longest = Math.max(c.longest, amount(result.t)); c.kills = Math.max(c.kills, whole(result.kills));
      if (escaped) { c.fastest = Math.min(c.fastest ?? Infinity, result.t); c.escapedDay ??= data.dayNo; }
      c.yesterday = { ...result, escaped };
      for (const g of FOUND) { const n = whole(gunKills[g]); if (n) data.gunKills[g] = (data.gunKills[g] ?? 0) + n; }
      data.dayNo++; write(); save.clearDay();
    },
    saveDay(day) { attempt(() => storage.setItem(DAY, JSON.stringify({ version: VERSION, day }))); },
    loadDay() {
      return attempt(() => { const d = JSON.parse(storage.getItem(DAY)); return d?.version === VERSION && isObj(d.day) ? d.day : null; });
    },
    clearDay() { attempt(() => storage.removeItem(DAY)); },
    exportCode() {
      const bytes = new TextEncoder().encode(JSON.stringify(data)), body = btoa(Array.from(bytes, b => String.fromCharCode(b)).join('')).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
      return `LLO1.${body}.${checksum(body)}`;
    },
    /** Replaces everything with a backup. Returns false, changing nothing, if the code isn't right. */
    importCode(text) {
      const m = /^LLO1\.([\w-]+)\.([0-9a-f]{8})$/.exec(String(text).replace(/\s+/g, ''));
      if (locked || !m || checksum(m[1]) !== m[2]) return false;
      let found;
      try { found = read(new TextDecoder().decode(Uint8Array.from(atob(m[1].replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0)))); } catch { return false; }
      if (!found.data) return false;
      data = found.data; write(); save.clearDay();
      return true;
    },
  };
  return save;
}
