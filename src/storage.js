import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY_SESSION = '@zerodha_session';
const KEY_SUGGESTED_TRADES = '@suggested_trades';

export async function saveSession(data) {
  await AsyncStorage.setItem(KEY_SESSION, JSON.stringify(data));
}

export async function getSession() {
  const raw = await AsyncStorage.getItem(KEY_SESSION);
  return raw ? JSON.parse(raw) : null;
}

export async function clearSession() {
  await AsyncStorage.removeItem(KEY_SESSION);
}

/** Suggested trades cache (Nifty 50 closure suggestions, latest on top). */
export async function getSuggestedTrades() {
  const raw = await AsyncStorage.getItem(KEY_SUGGESTED_TRADES);
  if (!raw) return [];
  try {
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export async function saveSuggestedTrades(list) {
  await AsyncStorage.setItem(KEY_SUGGESTED_TRADES, JSON.stringify(list));
}

export async function clearSuggestedTrades() {
  await AsyncStorage.setItem(KEY_SUGGESTED_TRADES, JSON.stringify([]));
}

const KEY_ADDED_INSTRUMENTS = '@kite_added_instruments';

/** User-added instruments for Nifty Indicies search. Shape: [{ key, name }, ...]. */
export async function getAddedInstruments() {
  const raw = await AsyncStorage.getItem(KEY_ADDED_INSTRUMENTS);
  if (!raw) return [];
  try {
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export async function setAddedInstruments(list) {
  await AsyncStorage.setItem(KEY_ADDED_INSTRUMENTS, JSON.stringify(list || []));
}

const KEY_IBT_ADDED_INSTRUMENTS = '@kite_ibt_added_instruments';

/** IBT added instruments. Shape: [{ key, name }, ...]. */
export async function getIbtAddedInstruments() {
  const raw = await AsyncStorage.getItem(KEY_IBT_ADDED_INSTRUMENTS);
  if (!raw) return [];
  try {
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export async function setIbtAddedInstruments(list) {
  await AsyncStorage.setItem(KEY_IBT_ADDED_INSTRUMENTS, JSON.stringify(list || []));
}

const KEY_IBT_TEST_ADDED_INSTRUMENTS = '@kite_ibt_test_added_instruments';

export async function getIbtTestAddedInstruments() {
  const raw = await AsyncStorage.getItem(KEY_IBT_TEST_ADDED_INSTRUMENTS);
  if (!raw) return [];
  try {
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export async function setIbtTestAddedInstruments(list) {
  await AsyncStorage.setItem(KEY_IBT_TEST_ADDED_INSTRUMENTS, JSON.stringify(list || []));
}

const KEY_GBT_ADDED_INSTRUMENTS = '@kite_gbt_added_instruments';

/** GBT added instruments. Shape: [{ key, name }, ...]. */
export async function getGbtAddedInstruments() {
  const raw = await AsyncStorage.getItem(KEY_GBT_ADDED_INSTRUMENTS);
  if (!raw) return [];
  try {
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export async function setGbtAddedInstruments(list) {
  await AsyncStorage.setItem(KEY_GBT_ADDED_INSTRUMENTS, JSON.stringify(list || []));
}

const KEY_OBT_ADDED_INSTRUMENTS = '@kite_obt_added_instruments';

/** OBT (option-based) added instruments. Shape: [{ key, name }, ...]. Option symbols only (e.g. NFO:...CE/PE). */
export async function getObtAddedInstruments() {
  const raw = await AsyncStorage.getItem(KEY_OBT_ADDED_INSTRUMENTS);
  if (!raw) return [];
  try {
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export async function setObtAddedInstruments(list) {
  await AsyncStorage.setItem(KEY_OBT_ADDED_INSTRUMENTS, JSON.stringify(list || []));
}

const KEY_LBT_ADDED_INSTRUMENTS = '@kite_lbt_added_instruments';

/** LBT (same as OBT) added instruments. Shape: [{ key, name }, ...]. */
export async function getLbtAddedInstruments() {
  const raw = await AsyncStorage.getItem(KEY_LBT_ADDED_INSTRUMENTS);
  if (!raw) return [];
  try {
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export async function setLbtAddedInstruments(list) {
  await AsyncStorage.setItem(KEY_LBT_ADDED_INSTRUMENTS, JSON.stringify(list || []));
}

const KEY_RBT_ADDED_INSTRUMENTS = '@kite_rbt_added_instruments';

/** RBT (real-time tick) added instruments. Shape: [{ key, name, instrument_token }, ...]. instrument_token for WebSocket subscribe. */
export async function getRbtAddedInstruments() {
  const raw = await AsyncStorage.getItem(KEY_RBT_ADDED_INSTRUMENTS);
  if (!raw) return [];
  try {
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export async function setRbtAddedInstruments(list) {
  await AsyncStorage.setItem(KEY_RBT_ADDED_INSTRUMENTS, JSON.stringify(list || []));
}

const KEY_NIFTY_WATCHED = '@kite_nifty_watched';

/** Watched positions for auto target/stop-loss. Shape: { [instrumentKey]: { boughtPrice, target, stopLoss, quantity } }. */
export async function getNiftyWatchedPositions() {
  const raw = await AsyncStorage.getItem(KEY_NIFTY_WATCHED);
  if (!raw) return {};
  try {
    const obj = JSON.parse(raw);
    return typeof obj === 'object' && obj !== null ? obj : {};
  } catch {
    return {};
  }
}

export async function setNiftyWatchedPositions(obj) {
  await AsyncStorage.setItem(KEY_NIFTY_WATCHED, JSON.stringify(obj || {}));
}

const KEY_PNL_LISTEN_ENABLED = '@kite_pnl_listen_enabled';
const KEY_VOICE_CMD_ENABLED = '@kite_voice_cmd_enabled';

export async function getPnlListenEnabled() {
  const raw = await AsyncStorage.getItem(KEY_PNL_LISTEN_ENABLED);
  return raw === 'true';
}

export async function setPnlListenEnabled(enabled) {
  await AsyncStorage.setItem(KEY_PNL_LISTEN_ENABLED, enabled ? 'true' : 'false');
}

export async function getVoiceCommandEnabled() {
  const raw = await AsyncStorage.getItem(KEY_VOICE_CMD_ENABLED);
  // Default to true (mic active) when never set – avoids time-consuming toggle when urgent
  return raw === null ? true : raw === 'true';
}

export async function setVoiceCommandEnabled(enabled) {
  await AsyncStorage.setItem(KEY_VOICE_CMD_ENABLED, enabled ? 'true' : 'false');
}

const KEY_OHLC_CACHE = '@kite_ohlc_cache';
const OHLC_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

/** Cached OHLC from Kite quote/ohlc API. Shape: { timestamp, data: { "NSE:INFY": { last_price, ohlc }, ... } }. */
export async function getCachedOhlc() {
  const raw = await AsyncStorage.getItem(KEY_OHLC_CACHE);
  if (!raw) return null;
  try {
    const obj = JSON.parse(raw);
    if (!obj?.data || typeof obj.timestamp !== 'number') return null;
    if (Date.now() - obj.timestamp > OHLC_CACHE_TTL_MS) return null; // expired
    return obj;
  } catch {
    return null;
  }
}

export async function setCachedOhlc(data) {
  await AsyncStorage.setItem(
    KEY_OHLC_CACHE,
    JSON.stringify({ timestamp: Date.now(), data })
  );
}

const KEY_THEME = '@app_theme';

/** Selected theme key: 'default' | 'dark' | 'ocean' | 'forest' | 'sunset' */
export async function getTheme() {
  const raw = await AsyncStorage.getItem(KEY_THEME);
  return raw || 'default';
}

export async function setTheme(themeKey) {
  await AsyncStorage.setItem(KEY_THEME, themeKey);
}
