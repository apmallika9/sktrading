/**
 * Zerodha Kite Connect – token exchange and API helpers (in-app, no backend).
 * For personal/private use only; api_secret is in app config.
 */

import * as Crypto from 'expo-crypto';
import config from './config';

const KITE_BASE = 'https://api.kite.trade';

const isWeb = typeof window !== 'undefined';

const FETCH_TIMEOUT_MS = 25000;

/** fetch with timeout to avoid hanging and get clearer errors */
async function fetchWithTimeout(url, options, timeoutMs = FETCH_TIMEOUT_MS) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    clearTimeout(id);
    return res;
  } catch (e) {
    clearTimeout(id);
    if (e?.name === 'AbortError') {
      throw new Error('Request timed out – server took too long to respond.');
    }
    throw e;
  }
}

/** Normalize fetch/network errors to a user-friendly message */
function normalizeNetworkError(e) {
  const msg = e?.message || String(e);
  if (/network request failed|failed to fetch|network failure|network error|networkconnection/i.test(msg) || e?.name === 'TypeError') {
    const hint = 'Check: internet connection, try mobile data if on WiFi (or vice versa), and that api.kite.trade is not blocked by VPN/firewall.';
    return new Error(`Network error – ${hint}`);
  }
  return e instanceof Error ? e : new Error(msg);
}

/** SHA-256 for checksum: use Web Crypto on web, expo-crypto on native */
async function getChecksum(requestToken) {
  const str = config.KITE_API_KEY + requestToken + config.KITE_API_SECRET;
  if (isWeb && typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = new TextEncoder().encode(str);
    const hash = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(hash))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, str);
}

/**
 * Exchange request_token (from WebView login) for access_token.
 */
export async function exchangeToken(requestToken) {
  const checksum = await getChecksum(requestToken);
  const body = new URLSearchParams({
    api_key: config.KITE_API_KEY,
    request_token: requestToken,
    checksum,
  }).toString();

  const res = await fetchWithTimeout(`${KITE_BASE}/session/token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'X-Kite-Version': '3',
    },
    body,
  }).catch((e) => { throw normalizeNetworkError(e); });

  const json = await res.json();
  if (json.status !== 'success') {
    throw new Error(json.message || 'Token exchange failed');
  }
  return json.data;
}

/**
 * Call Kite API with access token (e.g. profile, margins).
 */
export async function kiteGet(path, accessToken) {
  const auth = `token ${config.KITE_API_KEY}:${accessToken}`;
  const res = await fetchWithTimeout(`${KITE_BASE}${path}`, {
    headers: {
      'X-Kite-Version': '3',
      Authorization: auth,
    },
  }).catch((e) => { throw normalizeNetworkError(e); });
  const json = await res.json();
  if (json.status !== 'success') {
    throw new Error(json.message || 'API request failed');
  }
  return json.data;
}

/** Kite instrument keys for indices (for quote/ltp). */
export const INDEX_KEYS = {
  NIFTY: 'NSE:NIFTY 50',
  BANKNIFTY: 'NSE:NIFTY BANK',
  SENSEX: 'BSE:SENSEX',
  GIFT_NIFTY: 'NSEIX:GIFT NIFTY',
  INDIA_VIX: 'NSE:INDIA VIX',
};

/** Strike interval by underlying (Nifty 50 pts, Bank Nifty 100 pts, Sensex 100 pts). */
export const STRIKE_INTERVAL = { NIFTY: 50, BANKNIFTY: 100, SENSEX: 100 };

/** Default strikes for index options (this week) – used by getIndexOptionInstrumentKeys. */
export const NIFTY_OPTION_STRIKES = [24400, 24500, 24600, 24700];
const BANKNIFTY_OPTION_STRIKES = [49800, 49900, 50000];

/** Index key for LTP by underlying (NIFTY → Nifty 50, BANKNIFTY → NIFTY BANK, SENSEX → Sensex). */
export function getIndexKeyForUnderlying(underlying) {
  if (underlying === 'BANKNIFTY') return INDEX_KEYS.BANKNIFTY;
  if (underlying === 'SENSEX') return INDEX_KEYS.SENSEX;
  return INDEX_KEYS.NIFTY;
}

/**
 * Fetch LTP for one or more instruments. Keys: e.g. 'NSE:NIFTY 50', 'BSE:SENSEX'.
 * Returns { "NSE:NIFTY 50": { instrument_token, last_price }, ... }.
 */
export async function getQuoteLtp(accessToken, instrumentKeys) {
  const keys = Array.isArray(instrumentKeys) ? instrumentKeys : [instrumentKeys];
  const query = keys.map((k) => `i=${encodeURIComponent(k)}`).join('&');
  return kiteGet(`/quote/ltp?${query}`, accessToken);
}

/**
 * Fetch OHLC + LTP for one or more instruments. Returns { "NSEIX:GIFT NIFTY": { last_price, ohlc: { open, high, low, close } }, ... }.
 */
export async function getQuoteOhlc(accessToken, instrumentKeys) {
  const keys = Array.isArray(instrumentKeys) ? instrumentKeys : [instrumentKeys];
  const query = keys.map((k) => `i=${encodeURIComponent(k)}`).join('&');
  return kiteGet(`/quote/ohlc?${query}`, accessToken);
}

/**
 * Suggest next move based on GIFT NIFTY: current price vs day's open.
 * quoteOhlc: result of getQuoteOhlc for GIFT NIFTY only; key INDEX_KEYS.GIFT_NIFTY.
 * Returns { bias: 'Bullish'|'Bearish'|'Neutral', message, pctChange }.
 */
export function getGiftNiftySuggestion(quoteOhlc) {
  const key = INDEX_KEYS.GIFT_NIFTY;
  const data = quoteOhlc?.[key];
  if (!data?.last_price || data.ohlc?.open == null) {
    return { bias: 'Neutral', message: 'Insufficient data for suggestion.', pctChange: 0 };
  }
  const last = Number(data.last_price);
  const open = Number(data.ohlc.open);
  if (open === 0) return { bias: 'Neutral', message: 'Insufficient data.', pctChange: 0 };
  const pctChange = ((last - open) / open) * 100;
  const threshold = 0.05;
  if (pctChange > threshold) {
    return {
      bias: 'Bullish',
      message: "GIFT NIFTY is above day's open. Nifty 50 may open with positive bias. Consider bullish strategies.",
      pctChange,
    };
  }
  if (pctChange < -threshold) {
    return {
      bias: 'Bearish',
      message: "GIFT NIFTY is below day's open. Nifty 50 may open under pressure. Consider defensive or bearish strategies.",
      pctChange,
    };
  }
  return {
    bias: 'Neutral',
    message: "GIFT NIFTY is trading near day's open. Wait for clearer direction.",
    pctChange,
  };
}

/**
 * Suggest trades based on Nifty 50 today's closure: current LTP vs day's open.
 * quoteOhlc: result of getQuoteOhlc for Nifty 50 only; key INDEX_KEYS.NIFTY.
 * Returns { bias: 'Bullish'|'Bearish'|'Neutral', message, pctChange, open, last }.
 */
export function getNifty50ClosureSuggestion(quoteOhlc) {
  const key = INDEX_KEYS.NIFTY;
  const data = quoteOhlc?.[key];
  if (!data?.last_price || data.ohlc?.open == null) {
    return { bias: 'Neutral', message: 'Insufficient data for Nifty 50 suggestion.', pctChange: 0, open: null, last: null };
  }
  const last = Number(data.last_price);
  const open = Number(data.ohlc.open);
  if (open === 0) return { bias: 'Neutral', message: 'Insufficient data.', pctChange: 0, open, last };
  const pctChange = ((last - open) / open) * 100;
  const threshold = 0.03;
  if (pctChange > threshold) {
    return {
      bias: 'Bullish',
      message: "Nifty 50 is above today's open. Consider bullish (CE) strategies based on today's closure.",
      pctChange,
      open,
      last,
    };
  }
  if (pctChange < -threshold) {
    return {
      bias: 'Bearish',
      message: "Nifty 50 is below today's open. Consider bearish (PE) or defensive strategies.",
      pctChange,
      open,
      last,
    };
  }
  return {
    bias: 'Neutral',
    message: "Nifty 50 is trading near today's open. Wait for clearer direction or trade both sides.",
    pctChange,
    open,
    last,
  };
}

/**
 * Suggest trades based on SENSEX today's closure: current LTP vs day's open.
 * quoteOhlc: result of getQuoteOhlc for SENSEX only; key INDEX_KEYS.SENSEX.
 * Returns { bias: 'Bullish'|'Bearish'|'Neutral', message, pctChange, open, last }.
 */
export function getSensexClosureSuggestion(quoteOhlc) {
  const key = INDEX_KEYS.SENSEX;
  const data = quoteOhlc?.[key];
  if (!data?.last_price || data.ohlc?.open == null) {
    return { bias: 'Neutral', message: 'Insufficient data for SENSEX suggestion.', pctChange: 0, open: null, last: null };
  }
  const last = Number(data.last_price);
  const open = Number(data.ohlc.open);
  if (open === 0) return { bias: 'Neutral', message: 'Insufficient data.', pctChange: 0, open, last };
  const pctChange = ((last - open) / open) * 100;
  const threshold = 0.03;
  if (pctChange > threshold) {
    return {
      bias: 'Bullish',
      message: "SENSEX is above today's open. Consider bullish (CE) strategies.",
      pctChange,
      open,
      last,
    };
  }
  if (pctChange < -threshold) {
    return {
      bias: 'Bearish',
      message: "SENSEX is below today's open. Consider bearish (PE) or defensive strategies.",
      pctChange,
      open,
      last,
    };
  }
  return {
    bias: 'Neutral',
    message: "SENSEX is trading near today's open. Wait for clearer direction or trade both sides.",
    pctChange,
    open,
    last,
  };
}

/** Nifty index option strike interval (points). */
const NIFTY_STRIKE_INTERVAL = 50;

/** Round to nearest strike for underlying (Nifty 50, Bank Nifty 100). */
export function roundToStrike(underlying, ltp) {
  const n = Number(ltp);
  if (!Number.isFinite(n) || n <= 0) return null;
  const interval = STRIKE_INTERVAL[underlying] || NIFTY_STRIKE_INTERVAL;
  return Math.round(n / interval) * interval;
}

/** Round Nifty spot to nearest strike (50-point interval). */
export function roundToNiftyStrike(ltp) {
  return roundToStrike('NIFTY', ltp);
}

/**
 * Strikes around ATM for watch-one-strike (e.g. ATM-2, ATM-1, ATM, ATM+1, ATM+2).
 * underlying: 'NIFTY' | 'BANKNIFTY', ltp: index LTP, count: number of strikes each side of ATM.
 */
export function getStrikesAroundAtm(underlying, ltp, count = 3) {
  const atm = roundToStrike(underlying, ltp);
  if (atm == null) return [];
  const interval = STRIKE_INTERVAL[underlying] || 50;
  const strikes = [];
  for (let i = -count; i <= count; i++) strikes.push(atm + i * interval);
  return strikes.filter((s) => s > 0);
}

/**
 * Suggest NIFTY option strikes to trade based on GIFT NIFTY bias and Nifty 50 LTP.
 * Returns [ { strike, type: 'CE'|'PE', label: '24600 CE' }, ... ].
 */
export function getSuggestedNiftyStrikes(bias, niftyLtp) {
  const atm = roundToNiftyStrike(niftyLtp);
  if (atm == null) return [];
  const out = [];
  if (bias === 'Bullish') {
    out.push({ strike: atm, type: 'CE', label: `Nifty ${atm} CE` });
    out.push({ strike: atm + NIFTY_STRIKE_INTERVAL, type: 'CE', label: `Nifty ${atm + NIFTY_STRIKE_INTERVAL} CE` });
  } else if (bias === 'Bearish') {
    out.push({ strike: atm, type: 'PE', label: `Nifty ${atm} PE` });
    out.push({ strike: Math.max(0, atm - NIFTY_STRIKE_INTERVAL), type: 'PE', label: `Nifty ${Math.max(0, atm - NIFTY_STRIKE_INTERVAL)} PE` });
  } else {
    out.push({ strike: atm, type: 'CE', label: `Nifty ${atm} CE` });
    out.push({ strike: atm, type: 'PE', label: `Nifty ${atm} PE` });
  }
  return out;
}

/** Index display name for underlying. */
export function getIndexDisplayName(underlying) {
  if (underlying === 'SENSEX') return 'SENSEX';
  if (underlying === 'BANKNIFTY') return 'Bank Nifty';
  return 'Nifty 50';
}

/**
 * Suggest a single strike for Nifty 50 or SENSEX based on bias and index LTP.
 * underlying: 'NIFTY' | 'SENSEX', bias: 'Bullish'|'Bearish'|'Neutral', ltp: index last price.
 * Returns one { strike, type: 'CE'|'PE', label } or null.
 */
export function getSuggestedSingleStrike(underlying, bias, ltp) {
  const atm = roundToStrike(underlying, ltp);
  if (atm == null) return null;
  const name = getIndexDisplayName(underlying);
  if (bias === 'Bullish') {
    return { strike: atm, type: 'CE', label: `${name} ${atm} CE` };
  }
  if (bias === 'Bearish') {
    return { strike: atm, type: 'PE', label: `${name} ${atm} PE` };
  }
  return { strike: atm, type: 'CE', label: `${name} ${atm} CE` };
}

/**
 * POST to Kite API (e.g. place order).
 */
export async function kitePost(path, accessToken, body) {
  const auth = `token ${config.KITE_API_KEY}:${accessToken}`;
  const formBody = typeof body === 'string' ? body : new URLSearchParams(body).toString();
  const res = await fetchWithTimeout(`${KITE_BASE}${path}`, {
    method: 'POST',
    headers: {
      'X-Kite-Version': '3',
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: auth,
    },
    body: formBody,
  }).catch((e) => { throw normalizeNetworkError(e); });
  const json = await res.json();
  if (json.status !== 'success') {
    throw new Error(json.message || json.errors?.transaction_type?.[0] || 'Request failed');
  }
  return json.data;
}

/**
 * Check if NSE market is open (9:15–15:30 IST, Mon–Fri).
 */
export function isNseMarketOpen() {
  const now = new Date();
  const dayStr = now.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short' });
  if (dayStr === 'Sat' || dayStr === 'Sun') return false;
  const hour = parseInt(now.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', hour12: false }), 10) || 0;
  const minute = parseInt(now.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', minute: '2-digit' }), 10) || 0;
  const totalMins = hour * 60 + minute;
  const openMins = 9 * 60 + 15;   // 9:15
  const closeMins = 15 * 60 + 30; // 15:30
  return totalMins >= openMins && totalMins < closeMins;
}

/**
 * Place a regular order. Params: tradingsymbol, exchange, transaction_type, order_type, quantity, product, validity, price? (LIMIT), trigger_price? (SL/SL-M).
 */
export async function placeOrder(accessToken, params) {
  return kitePost('/orders/regular', accessToken, params);
}

/** Common NSE equity symbols for voice (name/slug -> tradingsymbol). */
export const SYMBOL_MAP = {
  reliance: 'RELIANCE',
  infy: 'INFY',
  infosys: 'INFY',
  sbin: 'SBIN',
  sbi: 'SBIN',
  tcs: 'TCS',
  hdfc: 'HDFCBANK',
  hdfcbank: 'HDFCBANK',
  'hdfc bank': 'HDFCBANK',
  tatasteel: 'TATASTEEL',
  'tata steel': 'TATASTEEL',
  icici: 'ICICIBANK',
  icicibank: 'ICICIBANK',
  'icici bank': 'ICICIBANK',
  wipro: 'WIPRO',
  hcl: 'HCLTECH',
  hcltech: 'HCLTECH',
  bajaj: 'BAJFINANCE',
  'bajaj finance': 'BAJFINANCE',
  bajfinance: 'BAJFINANCE',
  axis: 'AXISBANK',
  axisbank: 'AXISBANK',
  'axis bank': 'AXISBANK',
  itc: 'ITC',
  kotak: 'KOTAKBANK',
  kotakbank: 'KOTAKBANK',
  'kotak bank': 'KOTAKBANK',
  bharti: 'BHARTIARTL',
  'bharti airtel': 'BHARTIARTL',
  airtel: 'BHARTIARTL',
  maruti: 'MARUTI',
  'maruti suzuki': 'MARUTI',
  lt: 'LT',
  larsen: 'LT',
  'larsen toubro': 'LT',
  'asian paints': 'ASIANPAINT',
  asianpaint: 'ASIANPAINT',
  nestle: 'NESTLEIND',
  'nestle india': 'NESTLEIND',
  ultratech: 'ULTRACEMCO',
  'sun pharma': 'SUNPHARMA',
  sunpharma: 'SUNPHARMA',
  // More NSE symbols
  acc: 'ACC',
  ambuja: 'AMBUJACEM',
  'ambuja cement': 'AMBUJACEM',
  apollo: 'APOLLOHOSP',
  'apollo hospitals': 'APOLLOHOSP',
  'ashok leyland': 'ASHOKLEY',
  ashokley: 'ASHOKLEY',
  'bajaj auto': 'BAJAJ-AUTO',
  bajajauto: 'BAJAJ-AUTO',
  bandhan: 'BANDHANBNK',
  'bandhan bank': 'BANDHANBNK',
  berger: 'BERGEPAINT',
  'berger paint': 'BERGEPAINT',
  bpcl: 'BPCL',
  britannia: 'BRITANNIA',
  cipla: 'CIPLA',
  'coal india': 'COALINDIA',
  coalindia: 'COALINDIA',
  divislab: 'DIVISLAB',
  'dr reddy': 'DRREDDY',
  drreddy: 'DRREDDY',
  eicher: 'EICHERMOT',
  'eicher motors': 'EICHERMOT',
  godrej: 'GODREJCP',
  'godrej consumer': 'GODREJCP',
  grasim: 'GRASIM',
  hero: 'HEROMOTOCO',
  'hero motocorp': 'HEROMOTOCO',
  hindalco: 'HINDALCO',
  hindunilvr: 'HINDUNILVR',
  'hindustan unilever': 'HINDUNILVR',
  hul: 'HINDUNILVR',
  indusind: 'INDUSINDBK',
  'indusind bank': 'INDUSINDBK',
  'jsw steel': 'JSWSTEEL',
  jswsteel: 'JSWSTEEL',
  'm&m': 'M&M',
  mahindra: 'M&M',
  'mahindra mahindra': 'M&M',
  mcdowell: 'MCDOWELL-N',
  mindtree: 'MINDTREE',
  mphasis: 'MPHASIS',
  mrf: 'MRF',
  nifty: 'NIFTY 50',
  ntpc: 'NTPC',
  ongc: 'ONGC',
  piramal: 'PIRAMAL',
  'power grid': 'POWERGRID',
  powergrid: 'POWERGRID',
  pnb: 'PNB',
  'punjab national bank': 'PNB',
  sail: 'SAIL',
  'sbi life': 'SBILIFE',
  sbilife: 'SBILIFE',
  'shree cement': 'SHREECEM',
  shreecem: 'SHREECEM',
  siemens: 'SIEMENS',
  titan: 'TITAN',
  upl: 'UPL',
  vedanta: 'VEDL',
  'yes bank': 'YESBANK',
  yesbank: 'YESBANK',
  zeel: 'ZEE',
  zee: 'ZEE',
  'zee entertainment': 'ZEE',
};

/** Resolve voice symbol to NSE tradingsymbol. Returns uppercase symbol or null. */
export function resolveSymbol(input) {
  if (!input || typeof input !== 'string') return null;
  const key = input.trim().toLowerCase().replace(/\s+/g, ' ');
  const found = SYMBOL_MAP[key];
  if (found) return found;
  return input.trim().toUpperCase();
}

// --- Options (NFO) ---

/** Lot sizes for index options (NSE NFO, BSE BFO for SENSEX). SENSEX/BFO lot size = 20. */
export const OPTION_LOT_SIZE = { NIFTY: 65, BANKNIFTY: 30, SENSEX: 20 };

const MONTHS = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];

/** Tuesday = 2, Thursday = 4 (0 = Sun). NIFTY weekly = Tue; Sensex/BANKNIFTY weekly = Thu. */
const TUESDAY = 2;
const THURSDAY = 4;

/**
 * This week's Tuesday (NIFTY weekly expiry).
 * If today is Sun–Tue → returns Tuesday of this week.
 * If today is Wed–Sat → this week's Tuesday has passed, so returns next Tuesday.
 */
export function getThisWeekTuesday() {
  const d = new Date();
  const day = d.getDay();
  let daysToAdd;
  if (day <= TUESDAY) {
    daysToAdd = TUESDAY - day;
  } else {
    daysToAdd = TUESDAY + 7 - day;
  }
  d.setDate(d.getDate() + daysToAdd);
  return d;
}

/**
 * This week's Thursday (Sensex / BANKNIFTY weekly expiry).
 * If today is Sun–Thu → returns Thursday of this week.
 * If today is Fri–Sat → this week's Thursday has passed, so returns next Thursday.
 */
export function getThisWeekThursday() {
  const d = new Date();
  const day = d.getDay();
  let daysToAdd;
  if (day <= THURSDAY) {
    daysToAdd = THURSDAY - day;
  } else {
    daysToAdd = THURSDAY + 7 - day;
  }
  d.setDate(d.getDate() + daysToAdd);
  return d;
}

/** Next Thursday from today (for "next week expiry" if we add that later). */
export function getNextThursday() {
  const d = new Date();
  const day = d.getDay();
  let days = THURSDAY - day;
  if (days <= 0) days += 7;
  d.setDate(d.getDate() + days);
  return d;
}

/** Format date as DDMMMYY for NFO symbol (e.g. 08FEB24). */
export function formatOptionExpiry(date) {
  const dd = String(date.getDate()).padStart(2, '0');
  const mmm = MONTHS[date.getMonth()];
  const yy = String(date.getFullYear()).slice(-2);
  return dd + mmm + yy;
}

/** Next or this week's Tuesday (NIFTY weekly expiry). Last Tue of month = monthly expiry. */
export function getNiftyExpiryTuesday() {
  return getThisWeekTuesday();
}

/** True if the given date is the last Tuesday of its month. */
export function isLastTuesdayOfMonth(date) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const nextTue = new Date(d);
  nextTue.setDate(nextTue.getDate() + 7);
  return nextTue.getMonth() !== d.getMonth();
}

/**
 * Nifty expiry string for tradingsymbol.
 * Monthly (last Tue): YY + MMM e.g. 26FEB.
 * Weekly: YY + M + DD; Jan–Sep = 1–9, Oct = O, Nov = N, Dec = D. e.g. 26224 = 24 Feb 2026.
 */
export function formatNiftyExpiryForSymbol(date) {
  const yy = String(date.getFullYear()).slice(-2);
  const month = date.getMonth();
  const dd = date.getDate();
  if (isLastTuesdayOfMonth(date)) {
    return yy + MONTHS[month];
  }
  const weeklyMonthChar = month <= 8 ? String(month + 1) : (month === 9 ? 'O' : month === 10 ? 'N' : 'D');
  const ddStr = String(dd).padStart(2, '0');
  return yy + weeklyMonthChar + ddStr;
}

/**
 * Build NIFTY option tradingsymbol using weekly/monthly expiry rules.
 * Monthly: NIFTY26FEB22500CE. Weekly: NIFTY2622422500CE.
 */
export function buildNiftyOptionSymbol(expiryDate, strike, type) {
  const expiry = formatNiftyExpiryForSymbol(expiryDate);
  const cePe = (type || 'CE').toUpperCase() === 'PE' ? 'PE' : 'CE';
  return `NIFTY${expiry}${strike}${cePe}`;
}

/**
 * Get 5 CE and 5 PE NIFTY option instrument keys for OBT (closest to ATM).
 * Uses next/this Tuesday; weekly vs monthly format per NSE rules.
 * niftyLtp: Nifty 50 index LTP. countPerSide: 5 = 5 CE + 5 PE.
 * Returns { expiryDate, expiryLabel, keys: ['NFO:NIFTY...CE', ...], strikes }.
 */
export function getNiftyObtOptionKeys(niftyLtp, countPerSide = 5) {
  const expiryDate = getNiftyExpiryTuesday();
  const isMonthly = isLastTuesdayOfMonth(expiryDate);
  const expiryLabel = isMonthly
    ? `${MONTHS[expiryDate.getMonth()]} ${expiryDate.getFullYear()} (monthly)`
    : `Weekly ${expiryDate.getDate()}/${expiryDate.getMonth() + 1}/${String(expiryDate.getFullYear()).slice(-2)}`;
  const atm = roundToNiftyStrike(niftyLtp);
  const interval = STRIKE_INTERVAL.NIFTY;
  const half = Math.floor(countPerSide / 2);
  const strikes = [];
  for (let i = -half; i <= half; i++) strikes.push(atm + i * interval);
  const keys = [];
  for (const strike of strikes) {
    keys.push(`NFO:${buildNiftyOptionSymbol(expiryDate, strike, 'CE')}`);
    keys.push(`NFO:${buildNiftyOptionSymbol(expiryDate, strike, 'PE')}`);
  }
  return { expiryDate, expiryLabel, keys, strikes };
}

/** Next or this week's Thursday (SENSEX weekly expiry). Last Thu of month = monthly expiry. */
export function getSensexExpiryThursday() {
  return getThisWeekThursday();
}

/** True if the given date is the last Thursday of its month. */
export function isLastThursdayOfMonth(date) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const nextThu = new Date(d);
  nextThu.setDate(nextThu.getDate() + 7);
  return nextThu.getMonth() !== d.getMonth();
}

/**
 * SENSEX (BFO) expiry string for tradingsymbol. BFO uses DDMMM (no year).
 * e.g. 26FEB = 26 Feb, 24FEB = 24 Feb. Result: SENSEX26FEB82000CE, SENSEX26FEB82000PE.
 */
export function formatSensexExpiryForSymbol(date) {
  const dd = String(date.getDate()).padStart(2, '0');
  const mmm = MONTHS[date.getMonth()];
  return dd + mmm;
}

/**
 * Build SENSEX option tradingsymbol (BFO). Uses DDMMM (no year): SENSEX26FEB82000CE, SENSEX26FEB82000PE.
 */
export function buildSensexOptionSymbol(expiryDate, strike, type) {
  const expiry = formatSensexExpiryForSymbol(expiryDate);
  const cePe = (type || 'CE').toUpperCase() === 'PE' ? 'PE' : 'CE';
  return `SENSEX${expiry}${strike}${cePe}`;
}

/**
 * Get 5 CE and 5 PE SENSEX option instrument keys for OBT (closest to ATM).
 * Weekly = Thursday; monthly = last Thursday of month. BFO (BSE F&O) exchange.
 * sensexLtp: SENSEX index LTP. countPerSide: 5 = 5 CE + 5 PE.
 */
export function getSensexObtOptionKeys(sensexLtp, countPerSide = 5) {
  const expiryDate = getSensexExpiryThursday();
  const isMonthly = isLastThursdayOfMonth(expiryDate);
  const expiryLabel = isMonthly
    ? `${MONTHS[expiryDate.getMonth()]} ${expiryDate.getFullYear()} (monthly)`
    : `Weekly ${expiryDate.getDate()}/${expiryDate.getMonth() + 1}/${String(expiryDate.getFullYear()).slice(-2)}`;
  const atm = roundToStrike('SENSEX', sensexLtp);
  const interval = STRIKE_INTERVAL.SENSEX;
  const half = Math.floor(countPerSide / 2);
  const strikes = [];
  for (let i = -half; i <= half; i++) strikes.push(atm + i * interval);
  const keys = [];
  for (const strike of strikes) {
    keys.push(`BFO:${buildSensexOptionSymbol(expiryDate, strike, 'CE')}`);
    keys.push(`BFO:${buildSensexOptionSymbol(expiryDate, strike, 'PE')}`);
  }
  return { expiryDate, expiryLabel, keys, strikes };
}

/**
 * Build NFO/BSE option tradingsymbol: NIFTY/BANKNIFTY/SENSEX + DDMMMYY + strike + CE/PE.
 * NIFTY weekly expiry = Tuesday; Sensex/BANKNIFTY weekly expiry = Thursday.
 */
export function buildOptionSymbol(underlying, strike, type) {
  const u = (underlying || 'NIFTY').toUpperCase().replace(/\s+/g, '');
  const expiryDate = u === 'NIFTY' ? getThisWeekTuesday() : getThisWeekThursday();
  const expiry = formatOptionExpiry(expiryDate);
  const cePe = (type || 'CE').toUpperCase() === 'PE' ? 'PE' : 'CE';
  return `${u}${expiry}${strike}${cePe}`;
}

/** Display label for option instrument, e.g. "NIFTY FEB 25800 CE". */
export function formatOptionDisplayLabel(underlying, strike, type) {
  const u = (underlying || 'NIFTY').toUpperCase().replace(/\s+/g, '');
  const expiryDate = u === 'NIFTY' ? getThisWeekTuesday() : getThisWeekThursday();
  const month = MONTHS[expiryDate.getMonth()];
  const cePe = (type || 'CE').toUpperCase() === 'PE' ? 'PE' : 'CE';
  return `${u} ${month} ${strike} ${cePe}`;
}

/** Exchange for index options: NFO for Nifty/Bank Nifty, BFO for SENSEX (BSE F&O). */
export function getOptionExchange(underlying) {
  return (underlying || '').toUpperCase() === 'SENSEX' ? 'BFO' : 'NFO';
}

/** True if string looks like an NFO index option symbol (NIFTY/BANKNIFTY + expiry + strike + CE/PE). */
export function isOptionSymbol(symbol) {
  if (!symbol || typeof symbol !== 'string') return false;
  const s = symbol.trim().toUpperCase();
  return /^(NIFTY|BANKNIFTY)\d{2}[A-Z]{3}\d{2}\d+(CE|PE)$/.test(s);
}

/**
 * Instrument keys for this week's index options (Nifty + Bank Nifty CE/PE at a few strikes).
 * Use with getQuoteLtp(accessToken, keys).
 */
export function getIndexOptionInstrumentKeys() {
  const keys = [];
  for (const strike of NIFTY_OPTION_STRIKES) {
    keys.push(`NFO:${buildOptionSymbol('NIFTY', strike, 'CE')}`);
    keys.push(`NFO:${buildOptionSymbol('NIFTY', strike, 'PE')}`);
  }
  for (const strike of BANKNIFTY_OPTION_STRIKES) {
    keys.push(`NFO:${buildOptionSymbol('BANKNIFTY', strike, 'CE')}`);
    keys.push(`NFO:${buildOptionSymbol('BANKNIFTY', strike, 'PE')}`);
  }
  return keys;
}

/**
 * Get instrument key for NFO/BFO option (e.g. NFO:NIFTY18FEB2524500CE, BFO:SENSEX26FEB82000CE) for LTP/positions.
 */
export function getOptionInstrumentKey(underlying, strike, type) {
  const exchange = getOptionExchange(underlying);
  return `${exchange}:${buildOptionSymbol(underlying, strike, type)}`;
}

/** Parse instrument key "EXCHANGE:SYMBOL" into { exchange, tradingsymbol }. */
export function parseInstrumentKey(instrumentKey) {
  if (!instrumentKey || typeof instrumentKey !== 'string') return null;
  const idx = instrumentKey.indexOf(':');
  if (idx === -1) return null;
  return {
    exchange: instrumentKey.slice(0, idx),
    tradingsymbol: instrumentKey.slice(idx + 1),
  };
}

/** Searchable instruments for Nifty Indicies menu (indices + equities). */
export const NIFTY_INDICES_INSTRUMENTS = [
  { key: 'NSE:NIFTY 50', name: 'NIFTY 50' },
  { key: 'BSE:SENSEX', name: 'SENSEX' },
  { key: 'NSE:NIFTY BANK', name: 'NIFTY BANK' },
  { key: 'NSEIX:GIFT NIFTY', name: 'GIFT NIFTY' },
  { key: 'NSE:INFY', name: 'INFY - Infosys' },
  { key: 'NSE:RELIANCE', name: 'RELIANCE' },
  { key: 'NSE:TCS', name: 'TCS' },
  { key: 'NSE:HDFCBANK', name: 'HDFC Bank' },
  { key: 'NSE:ICICIBANK', name: 'ICICI Bank' },
  { key: 'NSE:SBIN', name: 'SBI' },
  { key: 'NSE:BHARTIARTL', name: 'Bharti Airtel' },
  { key: 'NSE:ITC', name: 'ITC' },
  { key: 'NSE:KOTAKBANK', name: 'Kotak Bank' },
  { key: 'NSE:AXISBANK', name: 'Axis Bank' },
  { key: 'NSE:INDIA VIX', name: 'INDIA VIX' },
];

/** Build list of option instruments (key, name) for search – Nifty, Bank Nifty, SENSEX, this week. */
function buildOptionInstrumentsForSearch() {
  const list = [];
  const niftyStrikes = [];
  for (let s = 24300; s <= 24800; s += 50) niftyStrikes.push(s);
  const bankNiftyStrikes = [];
  for (let s = 49700; s <= 50300; s += 100) bankNiftyStrikes.push(s);
  const sensexStrikes = [];
  for (let s = 71900; s <= 72500; s += 100) sensexStrikes.push(s);
  for (const strike of niftyStrikes) {
    list.push({ key: getOptionInstrumentKey('NIFTY', strike, 'CE'), name: formatOptionDisplayLabel('NIFTY', strike, 'CE') });
    list.push({ key: getOptionInstrumentKey('NIFTY', strike, 'PE'), name: formatOptionDisplayLabel('NIFTY', strike, 'PE') });
  }
  for (const strike of bankNiftyStrikes) {
    list.push({ key: getOptionInstrumentKey('BANKNIFTY', strike, 'CE'), name: formatOptionDisplayLabel('BANKNIFTY', strike, 'CE') });
    list.push({ key: getOptionInstrumentKey('BANKNIFTY', strike, 'PE'), name: formatOptionDisplayLabel('BANKNIFTY', strike, 'PE') });
  }
  for (const strike of sensexStrikes) {
    list.push({ key: getOptionInstrumentKey('SENSEX', strike, 'CE'), name: formatOptionDisplayLabel('SENSEX', strike, 'CE') });
    list.push({ key: getOptionInstrumentKey('SENSEX', strike, 'PE'), name: formatOptionDisplayLabel('SENSEX', strike, 'PE') });
  }
  return list;
}

/** Instrument keys to fetch via quote/ohlc API for search cache (same as NIFTY_INDICES_INSTRUMENTS keys). */
export function getOhlcInstrumentKeys() {
  return NIFTY_INDICES_INSTRUMENTS.map((i) => i.key);
}

/** Build search list from cached OHLC (indices only; no built-in options). User-added options via Add option. */
export function getSearchableInstrumentsFromOhlcCache(cachedOhlc) {
  if (!cachedOhlc?.data || typeof cachedOhlc.data !== 'object') {
    return [...NIFTY_INDICES_INSTRUMENTS];
  }
  const fromCache = Object.keys(cachedOhlc.data).map((key) => {
    const known = NIFTY_INDICES_INSTRUMENTS.find((i) => i.key === key);
    return { key, name: known?.name ?? key };
  });
  return fromCache;
}

export function getLoginUrl() {
  return `https://kite.zerodha.com/connect/login?v=3&api_key=${config.KITE_API_KEY}`;
}

export function getRedirectUrl() {
  return config.KITE_REDIRECT_URL;
}

export function getKiteApiKey() {
  return config.KITE_API_KEY;
}

/**
 * Get instrument_token for a single instrument key (e.g. 'NFO:NIFTY24FEB25800CE', 'NSEIX:GIFT NIFTY').
 * Uses quote/ltp and quote/ohlc APIs. For NSEIX/GIFT NIFTY, tries OHLC first (reliably returns instrument_token).
 */
export async function getInstrumentToken(accessToken, instrumentKey) {
  const keysToTry = [
    instrumentKey,
    instrumentKey.replace(/^([A-Z]+):/, '$1: '),
    instrumentKey.replace(/\s+/g, '+'),
  ].filter((k, i, a) => a.indexOf(k) === i);
  const isNseix = /NSEIX|GIFT\s*NIFTY/i.test(instrumentKey);
  let data;
  let raw = null;
  if (isNseix) {
    data = await getQuoteOhlc(accessToken, [instrumentKey]);
    for (const k of keysToTry) {
      raw = data?.[k];
      if (raw?.instrument_token != null) return Number(raw.instrument_token);
    }
  }
  data = await getQuoteLtp(accessToken, [instrumentKey]);
  for (const k of keysToTry) {
    raw = data?.[k];
    if (raw != null) break;
  }
  let token = raw?.instrument_token;
  if (token == null && isNseix) {
    data = await getQuoteOhlc(accessToken, [instrumentKey]);
    for (const k of keysToTry) {
      raw = data?.[k];
      if (raw?.instrument_token != null) {
        token = raw.instrument_token;
        break;
      }
    }
  }
  return token != null ? Number(token) : null;
}

const KITE_WS_BASE = 'wss://ws.kite.trade';

/** Big-endian byte array to unsigned 32-bit number */
function buf2long(buf) {
  const b = new Uint8Array(buf);
  let val = 0;
  const len = b.length;
  for (let i = 0, j = len - 1; i < len; i++, j--) {
    val += b[j] << (i * 8);
  }
  return val >>> 0;
}

/** Split Kite binary message into per-tick packets. Format: [2B num][2B size1][tick1][2B size2][tick2]... */
function splitPackets(arrayBuffer) {
  const bin = new Uint8Array(arrayBuffer);
  if (bin.length < 2) return [];
  const num = (bin[0] << 8) | bin[1];
  const packets = [];
  let j = 2;
  for (let i = 0; i < num && j + 2 <= bin.length; i++) {
    const size = (bin[j] << 8) | bin[j + 1];
    j += 2;
    if (j + size > bin.length) break;
    packets.push(arrayBuffer.slice(j, j + size));
    j += size;
  }
  return packets;
}

/** Parse LTP tick from 8-byte packet. Returns { instrument_token, last_price } with price divisor applied. */
function parseLtpPacket(packet) {
  if (packet.byteLength !== 8) return null;
  const instrument_token = buf2long(packet.slice(0, 4));
  const segment = instrument_token & 0xff;
  let divisor = 100;
  if (segment === 3) divisor = 10000000; // NseCD
  else if (segment === 6) divisor = 10000; // BseCD
  const last_price = buf2long(packet.slice(4, 8)) / divisor;
  return { instrument_token, last_price };
}

/**
 * Create Kite WebSocket tick stream using the environment's native WebSocket (works in React Native and web).
 * KiteTicker from kiteconnect uses Node's `ws`, which does not work in RN. This implementation uses the same
 * Kite protocol: wss://ws.kite.trade, JSON subscribe/mode, binary LTP parsing.
 * callbacks: { onConnect?, onTick(instrumentToken, lastPrice), onClose?, onError?(e) }
 */
export function createKiteTicker(apiKey, accessToken, callbacks) {
  let subscribedTokens = [];
  let intentionalClose = false;
  let isConnected = false;
  let ws = null;
  let reconnectCount = 0;
  const maxReconnectTries = 5;
  const reconnectIntervalMs = 2000;
  let reconnectTimer = null;

  function send(msg) {
    if (!ws || ws.readyState !== 1) return; // 1 = OPEN
    try {
      ws.send(typeof msg === 'object' ? JSON.stringify(msg) : msg);
    } catch (e) {
      callbacks.onError?.(e);
    }
  }

  function subscribeNow() {
    if (subscribedTokens.length === 0) return;
    const tokens = subscribedTokens.map((t) => Number(t));
    send({ a: 'subscribe', v: tokens });
    send({ a: 'mode', v: ['ltp', tokens] });
    if (typeof console !== 'undefined' && console.warn) {
      console.warn('[Kite WS] Subscribed to instrument token(s):', tokens);
    }
  }

  function connect() {
    if (ws && (ws.readyState === 0 || ws.readyState === 1)) return; // CONNECTING or OPEN
    const url = `${KITE_WS_BASE}/?api_key=${encodeURIComponent(apiKey)}&access_token=${encodeURIComponent(accessToken)}&uid=${Date.now()}`;
    try {
      ws = new WebSocket(url);
    } catch (e) {
      callbacks.onError?.(e);
      return;
    }
    ws.binaryType = 'arraybuffer';
    ws.onopen = () => {
      reconnectCount = 0;
      isConnected = true;
      subscribeNow();
      callbacks.onConnect?.();
    };
    ws.onmessage = (e) => {
      let data = e.data;
      if (!data) return;
      if (data instanceof Blob) {
        const reader = new FileReader();
        reader.onload = () => {
          const ab = reader.result;
          if (ab && ab.byteLength > 2) {
            const packets = splitPackets(ab);
            packets.forEach((p) => {
              const tick = parseLtpPacket(p);
              if (tick) callbacks.onTick?.(tick.instrument_token, tick.last_price);
            });
          }
        };
        reader.readAsArrayBuffer(data);
        return;
      }
      if (data instanceof ArrayBuffer && data.byteLength > 2) {
        const packets = splitPackets(data);
        packets.forEach((p) => {
          const tick = parseLtpPacket(p);
          if (tick) callbacks.onTick?.(tick.instrument_token, tick.last_price);
        });
      }
    };
    ws.onerror = (err) => callbacks.onError?.(err);
    ws.onclose = () => {
      ws = null;
      isConnected = false;
      callbacks.onClose?.();
      if (!intentionalClose && reconnectCount < maxReconnectTries) {
        reconnectCount += 1;
        reconnectTimer = setTimeout(connect, reconnectIntervalMs);
      }
    };
  }

  connect();

  return {
    subscribe(tokens) {
      const next = (Array.isArray(tokens) ? [...tokens] : [tokens]).map((t) => Number(t));
      subscribedTokens = next;
      if (isConnected) subscribeNow();
    },
    unsubscribe(tokens) {
      const toRemove = new Set((Array.isArray(tokens) ? tokens : [tokens]).map((t) => Number(t)));
      subscribedTokens = subscribedTokens.filter((t) => !toRemove.has(Number(t)));
      if (isConnected && toRemove.size > 0) {
        send({ a: 'unsubscribe', v: [...toRemove] });
      }
    },
    close() {
      intentionalClose = true;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (ws && ws.readyState !== 2 && ws.readyState !== 3) {
        try {
          ws.close();
        } catch (_) {}
      }
      ws = null;
      subscribedTokens = [];
      isConnected = false;
    },
  };
}
