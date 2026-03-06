/**
 * Parse voice/text command into order params.
 * Supports equity and options: "buy 10 reliance", "buy 1 lot nifty 24500 ce"
 */

import { resolveSymbol, buildOptionSymbol, isOptionSymbol, OPTION_LOT_SIZE } from '../kite';

const BUY_PATTERNS = /\b(buy|purchase|bought)\b/i;
const SELL_PATTERNS = /\b(sell|sold)\b/i;

// Limit price: "at 2500", "limit 2500", "@ 2500", "for 2500"
const PRICE_PATTERN = /\b(?:at|@|limit|price|for)\s*(?:rs\.?|₹)?\s*(\d+(?:\.\d+)?)\b/i;

// Option: "nifty 24500 ce", "bank nifty 40000 pe", "1 lot nifty 24500 call"
const NIFTY_OPTION = /\b(nifty|nifty\s*50)\s+(\d+)\s*(ce|pe|call|put)\b/i;
const BANKNIFTY_OPTION = /\b(bank\s*nifty|nifty\s*bank)\s+(\d+)\s*(ce|pe|call|put)\b/i;
// Full NFO symbol: NIFTY24FEB2824500CE or NIFTY08FEB2424500CE (DDMMMYY)
const FULL_OPTION_SYMBOL = /\b(NIFTY|BANKNIFTY)\d{2}[A-Z]{3}\d{2}\d+(CE|PE)\b/i;

function parseOptionCommand(t, isBuy, transaction_type) {
  const lotMatch = t.match(/\b(\d+)\s*lots?\b/i);
  const lots = lotMatch ? parseInt(lotMatch[1], 10) : 1;

  let underlying, strike, type;
  let match = t.match(BANKNIFTY_OPTION);
  if (match) {
    underlying = 'BANKNIFTY';
    strike = match[2];
    type = /pe|put/i.test(match[3]) ? 'PE' : 'CE';
  } else {
    match = t.match(NIFTY_OPTION);
    if (match) {
      underlying = 'NIFTY';
      strike = match[2];
      type = /pe|put/i.test(match[3]) ? 'PE' : 'CE';
    }
  }
  if (!match) return null;

  const lotSize = OPTION_LOT_SIZE[underlying] || 25;
  const quantity = lots * lotSize;
  const tradingsymbol = buildOptionSymbol(underlying, strike, type);
  const product = /\b(mis|intraday)\b/i.test(t) ? 'MIS' : 'NRML';
  const priceMatch = t.match(PRICE_PATTERN);
  const price = priceMatch ? parseFloat(priceMatch[1]) : null;
  const order_type = price != null && price > 0 ? 'LIMIT' : 'MARKET';

  const result = {
    transaction_type,
    quantity,
    tradingsymbol,
    order_type,
    product,
    exchange: 'NFO',
    validity: 'DAY',
    isOption: true,
  };
  if (order_type === 'LIMIT' && price != null) result.price = price;
  return result;
}

function parseFullOptionSymbol(t) {
  const match = t.match(FULL_OPTION_SYMBOL);
  if (!match) return null;
  const tradingsymbol = match[0].toUpperCase();
  const rest = t.replace(match[0], ' ').replace(/\b(buy|sell|purchase|sold)\b/gi, ' ').trim();
  const qMatch = rest.match(/\b(\d+)\s*(?:lots?|qty|quantity)?\b/i) || rest.match(/\b(\d+)\b/);
  const quantity = qMatch ? parseInt(qMatch[1], 10) : (tradingsymbol.startsWith('BANKNIFTY') ? OPTION_LOT_SIZE.BANKNIFTY : OPTION_LOT_SIZE.NIFTY);
  return { tradingsymbol, quantity, exchange: 'NFO', product: 'NRML', isOption: true };
}

/**
 * Parse a command string into order params (equity or options).
 * @param {string} text - e.g. "buy 10 reliance", "buy 1 lot nifty 24500 ce"
 * @returns {{ transaction_type, quantity, tradingsymbol, order_type, product, exchange, ... } | null}
 */
export function parseVoiceCommand(text) {
  if (!text || typeof text !== 'string') return null;
  const t = text.trim();
  if (!t.length) return null;

  const isBuy = BUY_PATTERNS.test(t);
  const isSell = SELL_PATTERNS.test(t);
  if (!isBuy && !isSell) return null;

  const transaction_type = isBuy ? 'BUY' : 'SELL';

  // 1) Full NFO symbol: "buy 25 NIFTY24FEB2824500CE"
  const fullOption = parseFullOptionSymbol(t);
  if (fullOption) {
    const priceMatch = t.match(PRICE_PATTERN);
    const price = priceMatch ? parseFloat(priceMatch[1]) : null;
    return {
      transaction_type,
      quantity: fullOption.quantity,
      tradingsymbol: fullOption.tradingsymbol,
      order_type: price != null && price > 0 ? 'LIMIT' : 'MARKET',
      product: fullOption.product,
      exchange: fullOption.exchange,
      validity: 'DAY',
      isOption: true,
      ...(price != null && price > 0 && { price }),
    };
  }

  // 2) Option phrase: "buy 1 lot nifty 24500 ce"
  const optionResult = parseOptionCommand(t, isBuy, transaction_type);
  if (optionResult) return optionResult;

  // 3) Equity
  const priceMatch = t.match(PRICE_PATTERN);
  const price = priceMatch ? parseFloat(priceMatch[1]) : null;
  const isLimit = price != null && price > 0;
  const order_type = isLimit ? 'LIMIT' : (/\b(market|at market)\b/i.test(t) ? 'MARKET' : 'MARKET');
  const product = /\b(cnc|delivery|intraday|mis)\b/i.test(t)
    ? (/\b(cnc|delivery)\b/i.test(t) ? 'CNC' : 'MIS')
    : 'MIS';

  const numMatch = t.match(/\b(\d+)\s*(?:shares?|qty|quantity|lots?)?\b/i) || t.match(/\b(\d+)\b/);
  const quantity = numMatch ? parseInt(numMatch[1], 10) : 0;
  if (!quantity || quantity < 1) return null;

  let withoutAction = t
    .replace(/\b(buy|sell|purchase|market|at market)\b/gi, '')
    .replace(/\b\d+\s*(?:shares?|qty|quantity|lots?)?\b/gi, '')
    .replace(PRICE_PATTERN, '')
    .replace(/\b(cnc|delivery|mis|intraday)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  const symbolPart = withoutAction;
  if (!symbolPart) return null;

  const tradingsymbol = resolveSymbol(symbolPart);
  if (!tradingsymbol) return null;

  const result = {
    transaction_type,
    quantity,
    tradingsymbol,
    order_type,
    product,
    exchange: 'NSE',
    validity: 'DAY',
  };
  if (isLimit && price != null) result.price = price;
  return result;
}
