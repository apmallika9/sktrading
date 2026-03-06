import React, { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  RefreshControl,
  Alert,
  TextInput,
  useWindowDimensions,
  PanResponder,
} from 'react-native';
import { kiteGet, getQuoteLtp, getQuoteOhlc, getOptionExchange, getOptionInstrumentKey, parseInstrumentKey, OPTION_LOT_SIZE, INDEX_KEYS, getIndexOptionInstrumentKeys, getNiftyObtOptionKeys, placeOrder, isNseMarketOpen, getInstrumentToken, createKiteTicker, getKiteApiKey } from '../kite';
import { getSession, clearSession, getLbtAddedInstruments, setLbtAddedInstruments, getRbtAddedInstruments, setRbtAddedInstruments, getTheme } from '../storage';
import { THEMES } from '../themes';

export default function HomeScreen({ session: initialSession, onLogout }) {
  const [session, setSession] = useState(initialSession);
  const [positions, setPositions] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastDataUpdatedAt, setLastDataUpdatedAt] = useState(null);
  const [toastMessage, setToastMessage] = useState(null);
  const toastTimeoutRef = useRef(null);
  const [menu, setMenu] = useState('LBT');
  const [activeTab, setActiveTab] = useState('Trade');
  const [themeKey, setThemeKey] = useState('default');
  const portfolioIntervalRef = useRef(null);
  const [holdings, setHoldings] = useState(null);

  // LBT
  const LBT_POLL_MS = 3000;
  const LBT_MAX_LOTS = 27;
  const [lbtAddedInstruments, setLbtAddedInstrumentsState] = useState([]);
  const [lbtAddInput, setLbtAddInput] = useState('');
  const [lbtAddLoading, setLbtAddLoading] = useState(false);
  const [lbtAddError, setLbtAddError] = useState(null);
  const [lbtSelectedInstrument, setLbtSelectedInstrument] = useState(null);
  const [lbtLot, setLbtLot] = useState('0');
  const [lbtTarget, setLbtTarget] = useState('');
  const [lbtStopLoss, setLbtStopLoss] = useState('');
  const [lbtBuyOperator, setLbtBuyOperator] = useState('<=');
  const [lbtBuyValue, setLbtBuyValue] = useState('');
  const [lbtSellOperator, setLbtSellOperator] = useState('>=');
  const [lbtSellValue, setLbtSellValue] = useState('');
  const [lbtSellOperator2, setLbtSellOperator2] = useState('<=');
  const [lbtSellValue2, setLbtSellValue2] = useState('');
  const [lbtLtp, setLbtLtp] = useState(null);
  const [lbtOhlc, setLbtOhlc] = useState(null);
  const [lbtPhase, setLbtPhase] = useState('idle');
  const [lbtBoughtPrice, setLbtBoughtPrice] = useState(null);
  const [lbtSoldPrice, setLbtSoldPrice] = useState(null);
  const [lbtTradesCount, setLbtTradesCount] = useState(0);
  const [lbtTotalPnl, setLbtTotalPnl] = useState(0);
  const [lbtPointsCaptured, setLbtPointsCaptured] = useState(null);
  const [lbtBuyTriggerReason, setLbtBuyTriggerReason] = useState(null);
  const [lbtSellTriggerReason, setLbtSellTriggerReason] = useState(null);
  const [lbtStatus, setLbtStatus] = useState('');
  const [lbtIndexUnderlying, setLbtIndexUnderlying] = useState('NIFTY');
  const [lbtCePeFilter, setLbtCePeFilter] = useState('all');
  const [lbtInstrumentsLtp, setLbtInstrumentsLtp] = useState({});
  const [lbtConditionsCollapsed, setLbtConditionsCollapsed] = useState(false);
  const lbtLtpRef = useRef(null);
  const lbtPollRef = useRef(null);
  // LBT minute-boundary: fetch every 1s; at :00 capture prev H/L/C; BUY when :00 LTP > prev low
  const [lbtMinuteRunning, setLbtMinuteRunning] = useState(false);
  const [lbtMinuteStatus, setLbtMinuteStatus] = useState('');
  const [lbtClockMMSS, setLbtClockMMSS] = useState('');
  const [lbtCurrentMinuteLow, setLbtCurrentMinuteLow] = useState(null);
  const [lbtCurrentMinuteClose, setLbtCurrentMinuteClose] = useState(null);
  const [lbtCurrentMinuteHigh, setLbtCurrentMinuteHigh] = useState(null);
  const [lbtPrevMinuteHigh, setLbtPrevMinuteHigh] = useState(null);
  const [lbtPrevMinuteLow, setLbtPrevMinuteLow] = useState(null);
  const [lbtPrevMinuteClose, setLbtPrevMinuteClose] = useState(null);
  const [lbtPrevMinuteOpen, setLbtPrevMinuteOpen] = useState(null);
  const [lbtLastOpen, setLbtLastOpen] = useState(null);
  const [lbtBuyTriggeredMsg, setLbtBuyTriggeredMsg] = useState(null);
  const [lbtBuyTriggerCondition, setLbtBuyTriggerCondition] = useState(null);
  const LBT_BUY_CONDITIONS = [
    { id: 'prev_low', label: 'Open >= prev low and >= prev close', short: 'Prev Low' },
    { id: 'prev_high', label: 'Open > prev high', short: 'Prev High' },
    { id: 'prev_close', label: 'Open > prev close', short: 'Prev Close' },
    { id: 'prev_open', label: 'Open > prev open', short: 'Prev Open' },
  ];
  const [lbtBuyConditionType, setLbtBuyConditionType] = useState('prev_low');
  const lbtBuyConditionTypeRef = useRef('prev_low');
  const [lbtTestMode, setLbtTestMode] = useState(false);
  const lbtMinuteLowRef = useRef(null);
  const lbtMinuteHighRef = useRef(null);
  const lbtMinuteCloseRef = useRef(null);
  const lbtPrevCloseRef = useRef(null);
  const lbtLastOpenRef = useRef(null);
  const lbtPrevMinuteLowRef = useRef(null);
  const lbtPrevMinuteHighRef = useRef(null);
  const lbtPrevMinuteOpenRef = useRef(null);
  const lbtBoughtPriceRef = useRef(null);
  const lbtMinuteIntervalRef = useRef(null);
  const lbtMinutePollRef = useRef(null);
  const lbtMinuteFirstBoundaryDoneRef = useRef(false);
  const [lbtPositionLtp, setLbtPositionLtp] = useState(null);
  const lbtPositionPollRef = useRef(null);
  const lbtSoldRef = useRef(false);
  const LBT_TEST_INSTRUMENT_MIN = 138;
  const LBT_TEST_INSTRUMENT_MAX = 258;
  const [lbtUseTestInstrument, setLbtUseTestInstrument] = useState(false);
  const [lbtUseGiftNiftyForTest, setLbtUseGiftNiftyForTest] = useState(false);
  const [lbtTestInstrumentPrice, setLbtTestInstrumentPrice] = useState(200);
  const lbtTestPriceRef = useRef(200);

  const [rbtAddedInstruments, setRbtAddedInstrumentsState] = useState([]);
  const [rbtSelectedInstrument, setRbtSelectedInstrument] = useState(null);
  const [rbtAddInput, setRbtAddInput] = useState('');
  const [rbtAddError, setRbtAddError] = useState(null);
  const [rbtAddLoading, setRbtAddLoading] = useState(false);
  const [rbtMinuteRunning, setRbtMinuteRunning] = useState(false);
  const [rbtCurrentMinuteOpen, setRbtCurrentMinuteOpen] = useState(null);
  const [rbtCurrentMinuteHigh, setRbtCurrentMinuteHigh] = useState(null);
  const [rbtCurrentMinuteLow, setRbtCurrentMinuteLow] = useState(null);
  const [rbtCurrentMinuteClose, setRbtCurrentMinuteClose] = useState(null);
  const [rbtPrevMinuteOpen, setRbtPrevMinuteOpen] = useState(null);
  const [rbtPrevMinuteHigh, setRbtPrevMinuteHigh] = useState(null);
  const [rbtPrevMinuteLow, setRbtPrevMinuteLow] = useState(null);
  const [rbtPrevMinuteClose, setRbtPrevMinuteClose] = useState(null);
  const [rbtClockMMSS, setRbtClockMMSS] = useState('');
  const rbtTickerRef = useRef(null);
  const rbtMinuteOpenRef = useRef(null);
  const rbtMinuteHighRef = useRef(null);
  const rbtMinuteLowRef = useRef(null);
  const rbtMinuteCloseRef = useRef(null);
  const rbtLastMinuteRef = useRef(-1);
  const rbtLastTickPriceRef = useRef(null);
  const rbtLastTickAtRef = useRef(null);
  const rbtTickCountRef = useRef(0);
  const rbtTickLogAtRef = useRef(0);
  const [rbtLastTickPrice, setRbtLastTickPrice] = useState(null);
  const [rbtLastTickAt, setRbtLastTickAt] = useState(null);
  const [rbtTickCount, setRbtTickCount] = useState(0);
  const [rbtBuyConditionType, setRbtBuyConditionType] = useState('prev_low');
  const rbtBuyConditionTypeRef = useRef('prev_low');
  const [rbtTradesCount, setRbtTradesCount] = useState(0);
  const [rbtTotalPnl, setRbtTotalPnl] = useState(0);
  const [rbtWsError, setRbtWsError] = useState(null);
  const [rbtLot, setRbtLot] = useState('1');
  const [rbtBoughtPrice, setRbtBoughtPrice] = useState(null);
  const [rbtBuyTriggeredMsg, setRbtBuyTriggeredMsg] = useState('');
  const rbtBoughtPriceRef = useRef(null);
  const rbtLotRef = useRef('1');
  const [rbtTarget, setRbtTarget] = useState('');
  const [rbtStopLoss, setRbtStopLoss] = useState('');
  const rbtTargetRef = useRef('');
  const rbtStopLossRef = useRef('');
  const rbtTargetSlFiredRef = useRef(false);

  const tradeSwipeRef = useRef(null);
  const swipeMenuIdxRef = useRef(0);
  const swipeMenusRef = useRef([]);

  const BOTTOM_TABS = [
    { key: 'Trade', label: 'Trades', subMenus: [{ key: 'LBT', label: 'LBT' }, { key: 'RBT', label: 'RBT' }] },
  ];

  /** Real-time: refresh positions and holdings P&L. Runs on an interval when session is real and market is open. */
  const refreshPortfolioPnl = async () => {
    if (!isNseMarketOpen()) return;
    const s = session || (await getSession());
    if (!s?.access_token || s.demo) return;
    try {
      const [positionsRes, holdingsRes] = await Promise.all([
        kiteGet('/portfolio/positions', s.access_token).catch(() => null),
        kiteGet('/portfolio/holdings', s.access_token).catch(() => null),
      ]);
      if (positionsRes?.net != null) setPositions({ net: positionsRes.net, day: positionsRes.day });
      if (holdingsRes != null && Array.isArray(holdingsRes)) setHoldings(holdingsRes);
      setLastDataUpdatedAt(Date.now());
    } catch (_) {}
  };

  const load = async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const s = session || (await getSession());
      if (!s?.access_token) {
        onLogout();
        return;
      }
      setSession(s);

      if (s.demo) {
        setPositions({
          net: [
            { tradingsymbol: 'NIFTY24FEB2524500CE', exchange: 'NFO', product: 'NRML', quantity: 25, average_price: 85.5, last_price: 92, pnl: 162.5, unrealised: 162.5 },
            { tradingsymbol: 'SBIN', exchange: 'NSE', product: 'MIS', quantity: 10, average_price: 758, last_price: 762, pnl: 40, unrealised: 40 },
          ],
        });
        setHoldings([
          { tradingsymbol: 'RELIANCE', exchange: 'NSE', quantity: 5, average_price: 2450, last_price: 2480, pnl: 150 },
        ]);
        setLastDataUpdatedAt(Date.now());
      } else {
        const [positionsRes, holdingsRes] = await Promise.all([
          kiteGet('/portfolio/positions', s.access_token).catch(() => null),
          kiteGet('/portfolio/holdings', s.access_token).catch(() => null),
        ]);
        setPositions(positionsRes?.net != null ? { net: positionsRes.net, day: positionsRes.day } : null);
        setHoldings(Array.isArray(holdingsRes) ? holdingsRes : null);
        setLastDataUpdatedAt(Date.now());
      }
    } catch (e) {
      if (e.message?.includes('invalid') || e.message?.includes('token')) {
        await clearSession();
        onLogout();
      } else {
        const msg = e.message || 'Failed to load data';
        setToastMessage(msg);
        if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
        toastTimeoutRef.current = setTimeout(() => { setToastMessage(null); toastTimeoutRef.current = null; }, 4000);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const lastUpdatedTimeStr = lastDataUpdatedAt
    ? new Date(lastDataUpdatedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
    : null;

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    getTheme().then(setThemeKey);
  }, []);

  /** Real-time P&L: poll positions and holdings every 5s when we have a real session. */
  useEffect(() => {
    if (!session?.access_token || session?.demo) return;
    refreshPortfolioPnl();
    portfolioIntervalRef.current = setInterval(refreshPortfolioPnl, 5000);
    return () => {
      if (portfolioIntervalRef.current) clearInterval(portfolioIntervalRef.current);
      portfolioIntervalRef.current = null;
    };
  }, [session?.access_token, session?.demo]);

  const handleLbtAddOption = useCallback(async () => {
    const raw = lbtAddInput.trim();
    if (!raw) return;
    const key = raw.includes(':')
      ? raw
      : `${getOptionExchange(raw.toUpperCase().startsWith('SENSEX') ? 'SENSEX' : 'NIFTY')}:${raw}`;
    if (lbtAddedInstruments.some((i) => i.key === key)) {
      setLbtAddError('Already added');
      return;
    }
    const s = session || (await getSession());
    if (!s?.access_token || s?.demo) {
      setLbtAddError('Login required');
      return;
    }
    setLbtAddError(null);
    setLbtAddLoading(true);
    try {
      const [ltpRes, ohlcRes] = await Promise.all([
        getQuoteLtp(s.access_token, [key]),
        getQuoteOhlc(s.access_token, [key]),
      ]);
      if (!ltpRes?.[key]) throw new Error('Instrument not found');
      const name = key.split(':')[1] || key;
      const next = [...lbtAddedInstruments, { key, name }];
      setLbtAddedInstrumentsState(next);
      await setLbtAddedInstruments(next);
      setLbtAddInput('');
      if (ohlcRes?.[key]) setLbtOhlc(ohlcRes[key]);
      setLbtSelectedInstrument(key);
      const ltp = ltpRes?.[key]?.last_price ?? ohlcRes?.[key]?.last_price;
      if (ltp != null) setLbtLtp(ltp);
    } catch (e) {
      setLbtAddError(e?.message || 'Fetch failed – check symbol');
    } finally {
      setLbtAddLoading(false);
    }
  }, [lbtAddInput, lbtAddedInstruments, session]);

  const handleLbtRemoveInstrument = useCallback(async (instrumentKey) => {
    const next = lbtAddedInstruments.filter((i) => i.key !== instrumentKey);
    setLbtAddedInstrumentsState(next);
    await setLbtAddedInstruments(next);
    if (lbtSelectedInstrument === instrumentKey) setLbtSelectedInstrument(null);
  }, [lbtAddedInstruments, lbtSelectedInstrument]);

  const handleRbtAddOption = useCallback(async () => {
    const raw = rbtAddInput.trim();
    if (!raw) return;
    const key = raw.includes(':')
      ? raw
      : `${getOptionExchange(raw.toUpperCase().startsWith('SENSEX') ? 'SENSEX' : 'NIFTY')}:${raw}`;
    if (rbtAddedInstruments.some((i) => i.key === key)) {
      setRbtAddError('Already added');
      return;
    }
    const s = session || (await getSession());
    if (!s?.access_token || s?.demo) {
      setRbtAddError('Login required');
      return;
    }
    setRbtAddError(null);
    setRbtAddLoading(true);
    try {
      const ltpRes = await getQuoteLtp(s.access_token, [key]);
      const rawRow = ltpRes?.[key] ?? ltpRes?.[key.replace(/^([A-Z]+):/, '$1: ')];
      if (!rawRow) throw new Error('Instrument not found');
      const instrumentToken = rawRow.instrument_token != null ? Number(rawRow.instrument_token) : null;
      if (instrumentToken == null) throw new Error('instrument_token not in response');
      const name = key.split(':')[1] || key;
      const next = [...rbtAddedInstruments, { key, name, instrument_token: instrumentToken }];
      setRbtAddedInstrumentsState(next);
      await setRbtAddedInstruments(next);
      setRbtAddInput('');
      setRbtSelectedInstrument(key);
    } catch (e) {
      setRbtAddError(e?.message || 'Fetch failed – check symbol');
    } finally {
      setRbtAddLoading(false);
    }
  }, [rbtAddInput, rbtAddedInstruments, session]);

  const handleRbtRemoveInstrument = useCallback(async (instrumentKey) => {
    const next = rbtAddedInstruments.filter((i) => i.key !== instrumentKey);
    setRbtAddedInstrumentsState(next);
    await setRbtAddedInstruments(next);
    if (rbtSelectedInstrument === instrumentKey) setRbtSelectedInstrument(null);
  }, [rbtAddedInstruments, rbtSelectedInstrument]);

  const handleRbtExitPosition = useCallback(async () => {
    if (!rbtSelectedInstrument || rbtBoughtPriceRef.current == null) return;
    const parsed = parseInstrumentKey(rbtSelectedInstrument);
    if (!parsed?.tradingsymbol) return;
    const sym = (parsed.tradingsymbol || '').toUpperCase();
    const lotSize = sym.startsWith('BANKNIFTY') ? (OPTION_LOT_SIZE.BANKNIFTY ?? 15) : sym.startsWith('SENSEX') ? (OPTION_LOT_SIZE.SENSEX ?? 20) : (OPTION_LOT_SIZE.NIFTY ?? 25);
    const lot = parseInt(rbtLot, 10) || 1;
    const qty = Math.min(lot * lotSize, LBT_MAX_LOTS * lotSize);
    const bought = rbtBoughtPriceRef.current;
    const exitPrice = rbtLastTickPriceRef.current ?? bought;
    const s = session || (await getSession());
    if (!s?.access_token || s?.demo) return;
    try {
      await placeOrder(s.access_token, {
        tradingsymbol: parsed.tradingsymbol,
        exchange: parsed.exchange || 'NFO',
        transaction_type: 'SELL',
        order_type: 'MARKET',
        quantity: qty,
        product: 'MIS',
        validity: 'DAY',
      });
      rbtBoughtPriceRef.current = null;
      setRbtBoughtPrice(null);
      setRbtTradesCount((c) => c + 1);
      setRbtTotalPnl((p) => p + (exitPrice - bought) * qty);
      setRbtBuyTriggeredMsg(`Exited at ₹${exitPrice.toFixed(2)}`);
    } catch (e) {
      setRbtBuyTriggeredMsg(`Exit failed: ${e?.message || e}`);
    }
  }, [rbtSelectedInstrument, rbtLot, session]);

  const handleLbtExitPosition = useCallback(async () => {
    if (!lbtSelectedInstrument || lbtBoughtPrice == null) return;
    const sellPrice = lbtPositionLtp ?? lbtBoughtPrice;
    const lbtLotNum = parseInt(lbtLot, 10) || 1;
    let lbtLotSizeVal = 25;
    if (lbtSelectedInstrument) {
      const parsed = parseInstrumentKey(lbtSelectedInstrument);
      if (parsed) {
        const sym = (parsed.tradingsymbol || '').toUpperCase();
        lbtLotSizeVal = sym.startsWith('BANKNIFTY') ? (OPTION_LOT_SIZE.BANKNIFTY ?? 15) : sym.startsWith('SENSEX') ? (OPTION_LOT_SIZE.SENSEX ?? 20) : (OPTION_LOT_SIZE.NIFTY ?? 25);
      }
    }
    const exitQty = lbtLotNum * lbtLotSizeVal;
    if (lbtTestMode) {
      lbtSoldRef.current = true;
      setLbtSoldPrice(sellPrice);
      setLbtTradesCount((c) => c + 1);
      setLbtTotalPnl((p) => p + (sellPrice - lbtBoughtPrice) * exitQty);
      lbtBoughtPriceRef.current = null;
      setLbtMinuteRunning(false);
      setLbtPhase('idle');
      setLbtPositionLtp(null);
      setLbtBuyTriggeredMsg(`Test: Exit position (no real order) – Sold at ₹${sellPrice.toFixed(2)}`);
      return;
    }
    const s = session || (await getSession());
    if (!s?.access_token || s?.demo) return;
    const parsed = parseInstrumentKey(lbtSelectedInstrument);
    if (!parsed) return;
    const sym = (parsed.tradingsymbol || '').toUpperCase();
    const liveLotSize = sym.startsWith('BANKNIFTY') ? (OPTION_LOT_SIZE.BANKNIFTY ?? 15) : sym.startsWith('SENSEX') ? (OPTION_LOT_SIZE.SENSEX ?? 20) : (OPTION_LOT_SIZE.NIFTY ?? 25);
    const liveLot = parseInt(lbtLot, 10) || 1;
    const liveQty = Math.min(liveLot * liveLotSize, LBT_MAX_LOTS * liveLotSize);
    try {
      await placeOrder(s.access_token, {
        tradingsymbol: parsed.tradingsymbol,
        exchange: parsed.exchange || 'NFO',
        transaction_type: 'SELL',
        order_type: 'MARKET',
        quantity: liveQty,
        product: 'MIS',
        validity: 'DAY',
      });
      lbtSoldRef.current = true;
      setLbtSoldPrice(sellPrice);
      setLbtTradesCount((c) => c + 1);
      setLbtTotalPnl((p) => p + (sellPrice - lbtBoughtPrice) * liveQty);
      lbtBoughtPriceRef.current = null;
      setLbtMinuteRunning(false);
      setLbtPhase('idle');
      setLbtPositionLtp(null);
      setLbtBuyTriggeredMsg(`Exited manually – SELL placed at ₹${sellPrice.toFixed(2)}`);
    } catch (e) {
      setLbtBuyTriggeredMsg(`Exit failed: ${e?.message || e}`);
    }
  }, [lbtSelectedInstrument, lbtBoughtPrice, lbtPositionLtp, lbtLot, lbtTestMode, session]);

  const handleLbtFetchNifty5Ce5Pe = useCallback(async () => {
    const s = session || (await getSession());
    if (!s?.access_token || s?.demo) {
      setLbtAddError('Login required');
      return;
    }
    let niftyLtp;
    try {
      const res = await getQuoteLtp(s.access_token, [INDEX_KEYS.NIFTY]);
      niftyLtp = res?.[INDEX_KEYS.NIFTY]?.last_price;
    } catch (_) {}
    if (niftyLtp == null) {
      setLbtAddError('Nifty LTP not available');
      return;
    }
    setLbtAddError(null);
    setLbtAddLoading(true);
    try {
      const { keys, expiryLabel } = getNiftyObtOptionKeys(niftyLtp, 5);
      const ltpRes = await getQuoteLtp(s.access_token, keys);
      const existingKeys = new Set(lbtAddedInstruments.map((i) => i.key));
      const toAdd = [];
      for (const key of keys) {
        if (existingKeys.has(key)) continue;
        const name = key.replace(/^NFO:/, '');
        toAdd.push({ key, name });
      }
      if (toAdd.length === 0) {
        setLbtAddError('All 5 CE + 5 PE already added');
        return;
      }
      const next = [...lbtAddedInstruments];
      for (const { key, name } of toAdd) next.push({ key, name });
      setLbtAddedInstrumentsState(next);
      await setLbtAddedInstruments(next);
      setLbtAddInput('');
      setLbtAddError(null);
      if (toAdd.length < keys.length) setLbtAddError(`Added ${toAdd.length} (${keys.length - toAdd.length} already present). Expiry: ${expiryLabel}`);
    } catch (e) {
      setLbtAddError(e?.message || 'Fetch failed');
    } finally {
      setLbtAddLoading(false);
    }
  }, [session, lbtAddedInstruments]);

  const lbtConditionPoll = useCallback(async () => {
    if (menu !== 'LBT') return;
    const s = session || (await getSession());
    if (!s?.access_token || s?.demo || !lbtSelectedInstrument) return;
    if (lbtPhase !== 'watching' && lbtPhase !== 'eandw') return;
    const instrumentLtp = lbtLtpRef.current;
    if (instrumentLtp == null) return;
    const buyVal = lbtBuyValue.trim() ? Number(lbtBuyValue) : null;
    const sellVal = lbtSellValue.trim() ? Number(lbtSellValue) : null;
    const parsed = parseInstrumentKey(lbtSelectedInstrument);
    if (!parsed) return;
    const lot = parseInt(lbtLot, 10) || 0;
    if (lot < 1) return;
    const targetVal = lbtTarget.trim() ? Number(lbtTarget) : null;
    const slVal = lbtStopLoss.trim() ? Number(lbtStopLoss) : null;
    const sym = parsed.tradingsymbol || '';
    const lotSize = sym.startsWith('BANKNIFTY') ? (OPTION_LOT_SIZE.BANKNIFTY ?? 15) : sym.startsWith('SENSEX') ? (OPTION_LOT_SIZE.SENSEX ?? 10) : (OPTION_LOT_SIZE.NIFTY ?? 25);
    const totalQty = lot * lotSize;

    const placeSplitOrders = async (txType) => {
      let remaining = lot;
      while (remaining > 0) {
        const chunk = Math.min(remaining, LBT_MAX_LOTS);
        const qty = chunk * lotSize;
        await placeOrder(s.access_token, { tradingsymbol: parsed.tradingsymbol, exchange: parsed.exchange || 'NFO', transaction_type: txType, order_type: 'MARKET', quantity: qty, product: 'MIS', validity: 'DAY' });
        remaining -= chunk;
      }
    };

    if (lbtPhase === 'watching') {
      const buyMet = buyVal != null && (lbtBuyOperator === '<=' ? instrumentLtp <= buyVal : instrumentLtp >= buyVal);
      if (buyMet) {
        if (!isNseMarketOpen()) {
          setLbtStatus('Market is closed. Trading hours: 9:15–15:30 IST (Mon–Fri).');
          return;
        }
        const buyReason = `Option LTP ${lbtBuyOperator} ${buyVal}`;
        setLbtBuyTriggerReason(buyReason);
        setLbtSellTriggerReason(null);
        setLbtPhase('eandw');
        setLbtBoughtPrice(instrumentLtp);
        setLbtStatus(`Option LTP ₹${instrumentLtp.toFixed(2)} ${lbtBuyOperator} ${buyVal}. Placing BUY…`);
        try {
          await placeSplitOrders('BUY');
          setLbtStatus(`BUY placed at ₹${instrumentLtp.toFixed(2)}. Entered.`);
        } catch (e) {
          setLbtPhase('watching');
          setLbtBoughtPrice(null);
          setLbtStatus(`Failed: ${e.message}`);
        }
        return;
      }
      setLbtStatus(`Watching. Option LTP: ₹${instrumentLtp.toFixed(2)}`);
      return;
    }

    if (lbtPhase === 'eandw') {
      const boughtPrice = lbtBoughtPrice;
      if (boughtPrice == null) return;
      const sellVal2 = lbtSellValue2.trim() ? Number(lbtSellValue2) : null;
      const sellCondMet = sellVal != null && (lbtSellOperator === '<=' ? instrumentLtp <= sellVal : instrumentLtp >= sellVal);
      const sellCondMet2 = sellVal2 != null && (lbtSellOperator2 === '<=' ? instrumentLtp <= sellVal2 : instrumentLtp >= sellVal2);
      const targetHit = targetVal != null && instrumentLtp >= boughtPrice + targetVal;
      const slHit = slVal != null && instrumentLtp <= boughtPrice - slVal;
      const shouldSell = sellCondMet || sellCondMet2 || targetHit || slHit;
      if (shouldSell) {
        if (!isNseMarketOpen()) {
          setLbtStatus('Market is closed. Trading hours: 9:15–15:30 IST (Mon–Fri).');
          return;
        }
        const sellReason = sellCondMet ? `Option LTP ${lbtSellOperator} ${sellVal}` : sellCondMet2 ? `Option LTP ${lbtSellOperator2} ${sellVal2}` : targetHit ? `Target ₹${targetVal} hit` : `SL ₹${slVal} hit`;
        const soldPrice = instrumentLtp;
        setLbtSellTriggerReason(sellReason);
        setLbtPhase('exited');
        setLbtSoldPrice(soldPrice);
        setLbtPointsCaptured(soldPrice - boughtPrice);
        setLbtStatus(`${sellReason}. Placing SELL…`);
        try {
          await placeSplitOrders('SELL');
          setLbtTradesCount((c) => c + 1);
          setLbtTotalPnl((p) => p + (instrumentLtp - boughtPrice) * totalQty);
          setLbtStatus(`SELL placed. Exited. P&L: ₹${((instrumentLtp - boughtPrice) * totalQty).toFixed(2)}`);
        } catch (e) {
          setLbtPhase('eandw');
          setLbtSoldPrice(null);
          setLbtPointsCaptured(null);
          setLbtStatus(`Failed: ${e.message}`);
        }
        return;
      }
      setLbtStatus(`Entered. Option LTP: ₹${instrumentLtp.toFixed(2)}`);
    }
  }, [session, menu, lbtSelectedInstrument, lbtLot, lbtTarget, lbtStopLoss, lbtBuyOperator, lbtBuyValue, lbtSellOperator, lbtSellValue, lbtSellOperator2, lbtSellValue2, lbtPhase, lbtBoughtPrice]);

  const handleLbtExitAll = useCallback(async () => {
    if (lbtPhase !== 'eandw' || !lbtSelectedInstrument || lbtBoughtPrice == null) return;
    if (!isNseMarketOpen()) {
      setLbtStatus('Market is closed. Trading hours: 9:15–15:30 IST (Mon–Fri).');
      return;
    }
    const parsed = parseInstrumentKey(lbtSelectedInstrument);
    if (!parsed) return;
    const lot = parseInt(lbtLot, 10) || 0;
    if (lot < 1) return;
    const sym = parsed.tradingsymbol || '';
    const lotSize = sym.startsWith('BANKNIFTY') ? (OPTION_LOT_SIZE.BANKNIFTY ?? 15) : sym.startsWith('SENSEX') ? (OPTION_LOT_SIZE.SENSEX ?? 10) : (OPTION_LOT_SIZE.NIFTY ?? 25);
    const totalQty = lot * lotSize;
    const soldPrice = lbtLtpRef.current ?? lbtBoughtPrice;
    const s = session || (await getSession());
    setLbtSellTriggerReason('Manual exit all');
    setLbtPhase('exited');
    setLbtSoldPrice(soldPrice);
    setLbtPointsCaptured(soldPrice - lbtBoughtPrice);
        setLbtStatus('Exit all – placing SELL…');
    try {
      if (s?.access_token && !s?.demo) {
        let remaining = lot;
        while (remaining > 0) {
          const chunk = Math.min(remaining, LBT_MAX_LOTS);
          const qty = chunk * lotSize;
          await placeOrder(s.access_token, { tradingsymbol: parsed.tradingsymbol, exchange: parsed.exchange || 'NFO', transaction_type: 'SELL', order_type: 'MARKET', quantity: qty, product: 'MIS', validity: 'DAY' });
          remaining -= chunk;
        }
        setLbtTradesCount((c) => c + 1);
        setLbtTotalPnl((p) => p + (soldPrice - lbtBoughtPrice) * totalQty);
        setLbtStatus(`SELL placed (exit all). P&L: ₹${((soldPrice - lbtBoughtPrice) * totalQty).toFixed(2)}`);
      } else {
        setLbtStatus('Login required for real-time LBT.');
      }
    } catch (e) {
      setLbtPhase('eandw');
      setLbtSoldPrice(null);
      setLbtPointsCaptured(null);
      setLbtSellTriggerReason(null);
      setLbtStatus(`Failed: ${e.message}`);
    }
  }, [session, lbtSelectedInstrument, lbtLot, lbtPhase, lbtBoughtPrice]);

  useEffect(() => {
    if (menu === 'LBT' && lbtPhase !== 'eandw') {
      setLbtLot('30');
      setLbtTarget('20');
      setLbtStopLoss('20');
    }
  }, [menu, lbtPhase]);

  useEffect(() => {
    getLbtAddedInstruments().then(setLbtAddedInstrumentsState);
    getRbtAddedInstruments().then(setRbtAddedInstrumentsState);
  }, []);

  /** RBT: WebSocket tick stream – subscribe to selected added instrument (token), receive ticks. Build current minute O/H/L/C; at minute change copy current → previous; BUY when condition met */
  useEffect(() => {
    const useAddedInstrument = rbtSelectedInstrument && rbtAddedInstruments.find((i) => i.key === rbtSelectedInstrument);
    const token = useAddedInstrument?.instrument_token;
    const parsed = rbtSelectedInstrument ? parseInstrumentKey(rbtSelectedInstrument) : null;

    if (menu !== 'RBT' || !rbtMinuteRunning || !rbtSelectedInstrument || !session?.access_token || session?.demo || token == null) {
      if (rbtTickerRef.current) {
        rbtTickerRef.current.close();
        rbtTickerRef.current = null;
      }
      rbtLastMinuteRef.current = -1;
      setRbtWsError(null);
      return;
    }
    setRbtWsError(null);
    const apiKey = getKiteApiKey();
    const ticker = createKiteTicker(apiKey, session.access_token, {
      onConnect() {
        setRbtWsError(null);
      },
      onTick(instrumentToken, lastPrice) {
        if (Number(instrumentToken) !== Number(token)) return;
        rbtLastTickPriceRef.current = lastPrice;
        rbtLastTickAtRef.current = new Date().toLocaleTimeString('en-IN', { hour12: false });
        rbtTickCountRef.current = (rbtTickCountRef.current || 0) + 1;
        const now = Date.now();
        if (rbtTickCountRef.current === 1) console.warn('[RBT] First tick received:', lastPrice);
        if (now - (rbtTickLogAtRef.current || 0) >= 5000) {
          rbtTickLogAtRef.current = now;
          console.warn('[RBT] Ticks received:', rbtTickCountRef.current);
        }
        setRbtLastTickPrice(lastPrice);
        setRbtLastTickAt(rbtLastTickAtRef.current);
        setRbtTickCount(rbtTickCountRef.current);
        // In position: check target / stop loss from ticks
        const bought = rbtBoughtPriceRef.current;
        if (bought != null && parsed?.tradingsymbol && !rbtTargetSlFiredRef.current) {
          const targetVal = (rbtTargetRef.current || '').trim() ? Number(rbtTargetRef.current) : null;
          const slVal = (rbtStopLossRef.current || '').trim() ? Number(rbtStopLossRef.current) : null;
          const targetPrice = targetVal != null ? bought + targetVal : null;
          const slPrice = slVal != null ? bought - slVal : null;
          const targetHit = targetPrice != null && lastPrice >= targetPrice;
          const slHit = slPrice != null && lastPrice <= slPrice;
          if (targetHit || slHit) {
            rbtTargetSlFiredRef.current = true;
            const sym = (parsed.tradingsymbol || '').toUpperCase();
            const lotSize = sym.startsWith('BANKNIFTY') ? (OPTION_LOT_SIZE.BANKNIFTY ?? 15) : sym.startsWith('SENSEX') ? (OPTION_LOT_SIZE.SENSEX ?? 20) : (OPTION_LOT_SIZE.NIFTY ?? 25);
            const lot = parseInt(rbtLotRef.current, 10) || 1;
            const qty = Math.min(lot * lotSize, LBT_MAX_LOTS * lotSize);
            getSession().then((s) => {
              if (!s?.access_token || s?.demo) return;
              placeOrder(s.access_token, {
                tradingsymbol: parsed.tradingsymbol,
                exchange: parsed.exchange || 'NFO',
                transaction_type: 'SELL',
                order_type: 'MARKET',
                quantity: qty,
                product: 'MIS',
                validity: 'DAY',
              })
                .then(() => {
                  rbtBoughtPriceRef.current = null;
                  setRbtBoughtPrice(null);
                  setRbtTradesCount((c) => c + 1);
                  setRbtTotalPnl((p) => p + (lastPrice - bought) * qty);
                  setRbtBuyTriggeredMsg(targetHit ? `Target +₹${targetVal} hit – SELL at ₹${lastPrice.toFixed(2)}` : `SL -₹${slVal} hit – SELL at ₹${lastPrice.toFixed(2)}`);
                })
                .catch((e) => {
                  rbtTargetSlFiredRef.current = false;
                  setRbtBuyTriggeredMsg((targetHit ? 'Target' : 'SL') + ` hit but SELL failed: ${e?.message || e}`);
                });
            });
          }
        }
        const nowDate = new Date();
        const currentMin = nowDate.getMinutes();
        if (rbtLastMinuteRef.current !== currentMin) {
          if (rbtLastMinuteRef.current >= 0) {
            const prevOpen = rbtMinuteOpenRef.current;
            const prevHigh = rbtMinuteHighRef.current;
            const prevLow = rbtMinuteLowRef.current;
            const prevClose = rbtMinuteCloseRef.current;
            setRbtPrevMinuteOpen(prevOpen);
            setRbtPrevMinuteHigh(prevHigh);
            setRbtPrevMinuteLow(prevLow);
            setRbtPrevMinuteClose(prevClose);
            const openNew = lastPrice;
            const cond = rbtBuyConditionTypeRef.current;
            const inPosition = rbtBoughtPriceRef.current != null;
            if (!inPosition && parsed?.tradingsymbol) {
              let conditionPassed = false;
              if (cond === 'prev_low') {
                conditionPassed = prevLow != null && prevClose != null && openNew >= prevLow && openNew >= prevClose;
              } else if (cond === 'prev_high') {
                conditionPassed = prevHigh != null && openNew > prevHigh;
              } else if (cond === 'prev_close') {
                conditionPassed = prevClose != null && openNew > prevClose;
              } else if (cond === 'prev_open') {
                conditionPassed = prevOpen != null && openNew > prevOpen;
              }
              if (conditionPassed) {
                const sym = (parsed.tradingsymbol || '').toUpperCase();
                const lotSize = sym.startsWith('BANKNIFTY') ? (OPTION_LOT_SIZE.BANKNIFTY ?? 15) : sym.startsWith('SENSEX') ? (OPTION_LOT_SIZE.SENSEX ?? 20) : (OPTION_LOT_SIZE.NIFTY ?? 25);
                const lot = parseInt(rbtLotRef.current, 10) || 1;
                const qty = Math.min(lot * lotSize, LBT_MAX_LOTS * lotSize);
                getSession().then((s) => {
                  if (!s?.access_token || s?.demo) return;
                  placeOrder(s.access_token, {
                    tradingsymbol: parsed.tradingsymbol,
                    exchange: parsed.exchange || 'NFO',
                    transaction_type: 'BUY',
                    order_type: 'MARKET',
                    quantity: qty,
                    product: 'MIS',
                    validity: 'DAY',
                  })
                    .then(() => {
                      rbtBoughtPriceRef.current = openNew;
                      rbtTargetSlFiredRef.current = false;
                      setRbtBoughtPrice(openNew);
                      setRbtBuyTriggeredMsg(`BUY placed at ₹${openNew.toFixed(2)} (${qty} qty)`);
                    })
                    .catch((e) => {
                      setRbtBuyTriggeredMsg(`BUY failed: ${e?.message || e}`);
                    });
                });
              }
            }
          }
          rbtLastMinuteRef.current = currentMin;
          rbtMinuteOpenRef.current = lastPrice;
          rbtMinuteHighRef.current = lastPrice;
          rbtMinuteLowRef.current = lastPrice;
          rbtMinuteCloseRef.current = lastPrice;
          setRbtCurrentMinuteOpen(lastPrice);
          setRbtCurrentMinuteHigh(lastPrice);
          setRbtCurrentMinuteLow(lastPrice);
          setRbtCurrentMinuteClose(lastPrice);
        } else {
          const h = Math.max(rbtMinuteHighRef.current ?? lastPrice, lastPrice);
          const l = Math.min(rbtMinuteLowRef.current ?? lastPrice, lastPrice);
          rbtMinuteHighRef.current = h;
          rbtMinuteLowRef.current = l;
          rbtMinuteCloseRef.current = lastPrice;
          setRbtCurrentMinuteHigh(h);
          setRbtCurrentMinuteLow(l);
          setRbtCurrentMinuteClose(lastPrice);
        }
      },
      onClose() {
        rbtTickerRef.current = null;
      },
      onError(e) {
        const msg = e?.message || String(e);
        console.warn('[RBT WebSocket]', msg);
        setRbtWsError(/network|failed|connection/i.test(msg) ? 'Connection failed – check internet' : msg);
      },
    });
    rbtTickerRef.current = ticker;
    // Subscribe to instrument token first; Kite will stream ticks only for subscribed tokens
    ticker.subscribe([Number(token)]);
    return () => {
      ticker.close();
      rbtTickerRef.current = null;
      rbtLastMinuteRef.current = -1;
      rbtTickCountRef.current = 0;
      rbtTickLogAtRef.current = 0;
    };
  }, [menu, rbtMinuteRunning, rbtSelectedInstrument, rbtAddedInstruments, session?.access_token, session?.demo]);

  /** RBT: live MM:SS clock */
  useEffect(() => {
    if (menu !== 'RBT') return;
    const pad = (n) => String(n).padStart(2, '0');
    const update = () => {
      const d = new Date();
      setRbtClockMMSS(`${pad(d.getMinutes())}:${pad(d.getSeconds())}`);
    };
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [menu]);

  useEffect(() => {
    if (menu !== 'LBT' || !lbtSelectedInstrument || !session?.access_token || session?.demo) return;
    const key = lbtSelectedInstrument;
    const fetchLbt = () => {
      Promise.all([
        getQuoteLtp(session.access_token, [key]),
        getQuoteOhlc(session.access_token, [key]),
      ]).then(([ltpRes, ohlcRes]) => {
        if (ohlcRes?.[key]) setLbtOhlc(ohlcRes[key]);
        const ltp = ltpRes?.[key]?.last_price ?? ohlcRes?.[key]?.last_price;
        if (ltp != null) setLbtLtp(ltp);
      }).catch(() => {});
    };
    fetchLbt();
    const id = setInterval(fetchLbt, 5000);
    return () => clearInterval(id);
  }, [menu, lbtSelectedInstrument, session?.access_token, session?.demo]);

  useEffect(() => {
    if (menu !== 'LBT' || (lbtPhase !== 'watching' && lbtPhase !== 'eandw')) {
      if (lbtPollRef.current) clearInterval(lbtPollRef.current);
      lbtPollRef.current = null;
      return;
    }
    if (session?.demo || !session?.access_token) return;
    lbtConditionPoll();
    lbtPollRef.current = setInterval(lbtConditionPoll, LBT_POLL_MS);
    return () => {
      if (lbtPollRef.current) clearInterval(lbtPollRef.current);
      lbtPollRef.current = null;
    };
  }, [menu, lbtPhase, session?.demo, session?.access_token, lbtConditionPoll]);

  lbtLtpRef.current = lbtLtp;

  /** Fetch LTP for all LBT added instruments (for list display). */
  useEffect(() => {
    if (menu !== 'LBT' || lbtAddedInstruments.length === 0) {
      if (menu !== 'LBT') setLbtInstrumentsLtp({});
      return;
    }
    let cancelled = false;
    const keys = lbtAddedInstruments.map((i) => i.key);
    const fetchAll = async () => {
      const s = session || (await getSession());
      if (!s?.access_token || s?.demo || cancelled) return;
      try {
        const nfoKeys = keys.filter((k) => k.startsWith('NFO:'));
        const bfoKeys = keys.filter((k) => k.startsWith('BFO:'));
        const requests = [];
        if (nfoKeys.length) requests.push(getQuoteLtp(s.access_token, nfoKeys));
        if (bfoKeys.length) requests.push(getQuoteLtp(s.access_token, bfoKeys));
        const results = await Promise.all(requests);
        const res = Object.assign({}, ...results.filter(Boolean));
        if (!cancelled && res && typeof res === 'object' && Object.keys(res).length > 0) {
          const normalized = {};
          for (const k of Object.keys(res)) {
            const keyNorm = k.replace(/:\s+/, ':');
            normalized[keyNorm] = res[k];
            if (keyNorm !== k) normalized[k] = res[k];
          }
          setLbtInstrumentsLtp(normalized);
        }
      } catch (e) {
        console.warn('[LBT LTP] Error:', e?.message || e);
      }
    };
    fetchAll();
    const id = setInterval(fetchAll, 5000);
    return () => { cancelled = true; clearInterval(id); };
  }, [menu, session?.access_token, session?.demo, lbtAddedInstruments]);

  /** LBT: live MM:SS timer (current minute:second) when on LBT screen */
  useEffect(() => {
    if (menu !== 'LBT') return;
    const pad = (n) => String(n).padStart(2, '0');
    const update = () => {
      const d = new Date();
      setLbtClockMMSS(`${pad(d.getMinutes())}:${pad(d.getSeconds())}`);
    };
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [menu]);

  /** Keep LBT BUY condition ref in sync for use inside minute interval */
  useEffect(() => {
    lbtBuyConditionTypeRef.current = lbtBuyConditionType;
  }, [lbtBuyConditionType]);

  /** Keep RBT BUY condition ref in sync */
  useEffect(() => {
    rbtBuyConditionTypeRef.current = rbtBuyConditionType;
  }, [rbtBuyConditionType]);

  useEffect(() => {
    rbtLotRef.current = rbtLot;
  }, [rbtLot]);

  /** Keep RBT target/SL refs in sync for use inside WebSocket onTick */
  useEffect(() => {
    rbtTargetRef.current = rbtTarget;
    rbtStopLossRef.current = rbtStopLoss;
  }, [rbtTarget, rbtStopLoss]);

  /** LBT minute-boundary: fetch every 1s; at :00 capture prev minute H/L/C; BUY when selected condition met */
  useEffect(() => {
    if (menu !== 'LBT' || !lbtMinuteRunning || (!lbtSelectedInstrument && !lbtUseTestInstrument && !lbtUseGiftNiftyForTest)) {
      if (lbtMinuteIntervalRef.current) clearInterval(lbtMinuteIntervalRef.current);
      lbtMinuteIntervalRef.current = null;
      if (lbtMinutePollRef.current) clearInterval(lbtMinutePollRef.current);
      lbtMinutePollRef.current = null;
      return;
    }
    const key = lbtUseGiftNiftyForTest ? INDEX_KEYS.GIFT_NIFTY : (lbtSelectedInstrument || 'TEST:TEST');
    const parsed = parseInstrumentKey(key);
    const useTestPrice = lbtUseTestInstrument;
    const useGiftNiftyTest = lbtUseGiftNiftyForTest;

    const placeLbtBuy = async (accessToken) => {
      if (!parsed || !parsed.tradingsymbol) return;
      const sym = (parsed.tradingsymbol || '').toUpperCase();
      const lotSize = sym.startsWith('BANKNIFTY') ? (OPTION_LOT_SIZE.BANKNIFTY ?? 15) : sym.startsWith('SENSEX') ? (OPTION_LOT_SIZE.SENSEX ?? 20) : (OPTION_LOT_SIZE.NIFTY ?? 25);
      const lot = parseInt(lbtLot, 10) || 1;
      const qty = Math.min(lot * lotSize, LBT_MAX_LOTS * lotSize);
      await placeOrder(accessToken, {
        tradingsymbol: parsed.tradingsymbol,
        exchange: parsed.exchange || 'NFO',
        transaction_type: 'BUY',
        order_type: 'MARKET',
        quantity: qty,
        product: 'MIS',
        validity: 'DAY',
      });
    };

    let lastSeconds = -1;
    const tickMs = 1000;
    const pollMs = 1000;

    const onMinuteBoundary = async () => {
      let s = null;
      if (!useTestPrice) {
        s = session || (await getSession());
        if (!s?.access_token || s?.demo) return;
      }
      const isFirstBoundary = !lbtMinuteFirstBoundaryDoneRef.current;
      if (isFirstBoundary) {
        /* Start capturing from this :00 – previous minute stays empty */
        lbtMinuteFirstBoundaryDoneRef.current = true;
        setLbtBuyTriggeredMsg('First :00 – capturing this minute; BUY check from next :00');
      }
      /* At :00 we do NOT set previous minute here – that is done at :59. We only start the new current minute. */

      /* New minute: OPEN = LTP at this :00 */
      let openNew = null;
      let fetchError = null;
      if (useTestPrice) {
        openNew = lbtTestPriceRef.current;
      } else {
        try {
          const res = await getQuoteLtp(s.access_token, [key]);
          const raw = res?.[key] ?? res?.[key.replace(/^([A-Z]+):/, '$1: ')];
          openNew = raw?.last_price != null ? Number(raw.last_price) : null;
        } catch (e) {
          fetchError = e?.message || String(e);
          console.warn('[LBT :00] LTP fetch failed:', fetchError);
        }
      }
      if (fetchError) {
        setLbtBuyTriggeredMsg(`:00 LTP fetch failed – ${fetchError}`);
      }
      if (openNew == null && !fetchError) {
        console.warn('[LBT :00] No LTP from API for key:', key);
      }
      if (openNew != null) {
        setLbtLastOpen(openNew);
        lbtLastOpenRef.current = openNew;
        if (!isFirstBoundary) {
          const alreadyInPosition = lbtBoughtPriceRef.current != null;
          if (alreadyInPosition) {
            console.warn('[LBT :00] No BUY: already in position (exit target/SL or manual first)');
            setLbtBuyTriggeredMsg('No BUY: already in position – exit (target/SL or manual) first');
          } else {
          const cond = lbtBuyConditionTypeRef.current;
          let threshold = null;
          let thresholdLabel = '';
          let conditionPassed = false;
          if (cond === 'prev_low') {
            const prevLow = lbtPrevMinuteLowRef.current;
            const prevClose = lbtPrevCloseRef.current;
            threshold = prevLow;
            thresholdLabel = 'previous minute low';
            conditionPassed = prevLow != null && prevClose != null && openNew >= prevLow && openNew >= prevClose;
          } else {
            if (cond === 'prev_high') { threshold = lbtPrevMinuteHighRef.current; thresholdLabel = 'previous minute high'; }
            else if (cond === 'prev_close') { threshold = lbtPrevCloseRef.current; thresholdLabel = 'previous minute close'; }
            else if (cond === 'prev_open') { threshold = lbtPrevMinuteOpenRef.current; thresholdLabel = 'previous minute open'; }
            conditionPassed = threshold != null && openNew > threshold;
          }
          const prevCloseVal = cond === 'prev_low' ? lbtPrevCloseRef.current : null;
          console.warn('[LBT :00] BUY check:', {
            isFirstBoundary,
            alreadyInPosition,
            cond,
            openNew,
            threshold: threshold != null ? threshold : null,
            prevClose: prevCloseVal != null ? prevCloseVal : null,
            thresholdLabel,
            conditionPassed,
            willBUY: conditionPassed,
          });
          if (conditionPassed) {
          lbtBoughtPriceRef.current = openNew;
          const sym = parsed?.tradingsymbol ? (parsed.tradingsymbol || '').toUpperCase() : 'NIFTY';
          const lotSize = sym.startsWith('BANKNIFTY') ? (OPTION_LOT_SIZE.BANKNIFTY ?? 15) : sym.startsWith('SENSEX') ? (OPTION_LOT_SIZE.SENSEX ?? 20) : (OPTION_LOT_SIZE.NIFTY ?? 25);
          const lot = parseInt(lbtLot, 10) || 1;
          const qty = Math.min(lot * lotSize, LBT_MAX_LOTS * lotSize);
          const triggerText = cond === 'prev_low'
            ? `:00 LTP (₹${openNew.toFixed(2)}) >= prev low (₹${(lbtPrevMinuteLowRef.current || 0).toFixed(2)}) and >= prev close (₹${(lbtPrevCloseRef.current || 0).toFixed(2)})`
            : `:00 LTP (₹${openNew.toFixed(2)}) > ${thresholdLabel} (₹${threshold.toFixed(2)})`;
          setLbtBuyTriggerCondition(triggerText);
          if (useGiftNiftyTest) {
            setLbtSoldPrice(null);
            setLbtBoughtPrice(openNew);
            lbtSoldRef.current = false;
            setLbtBuyTriggeredMsg(`Test (GIFT NIFTY): BUY would have been placed at ₹${openNew.toFixed(2)} – no order`);
          } else if (lbtTestMode || (!useTestPrice && (session?.demo))) {
            setLbtSoldPrice(null);
            setLbtBoughtPrice(openNew);
            lbtSoldRef.current = false;
            setLbtBuyTriggeredMsg(cond === 'prev_low' ? `Test: BUY would have been placed at ₹${openNew.toFixed(2)} (qty: ${qty}, open >= prev low & >= prev close)` : `Test: BUY would have been placed at ₹${openNew.toFixed(2)} (qty: ${qty})`);
          } else if (!useTestPrice && parsed && parsed.tradingsymbol) {
            try {
              await placeLbtBuy(s.access_token);
              setLbtSoldPrice(null);
              setLbtBoughtPrice(openNew);
              lbtSoldRef.current = false;
              setLbtBuyTriggeredMsg(`BUY placed at ₹${openNew.toFixed(2)} (:00 LTP >= prev low and >= prev close)`);
            } catch (e) {
              setLbtBuyTriggeredMsg(`BUY failed: ${e?.message || e}`);
            }
          } else if (useTestPrice) {
            setLbtSoldPrice(null);
            setLbtBoughtPrice(openNew);
            lbtSoldRef.current = false;
            setLbtBuyTriggeredMsg(`Test instrument: BUY triggered at ₹${openNew.toFixed(2)} (:00 LTP >= prev low and >= prev close)`);
          }
        } else {
          if (cond === 'prev_low') {
            const pl = lbtPrevMinuteLowRef.current;
            const pc = lbtPrevCloseRef.current;
            if (pl == null || pc == null) {
              setLbtBuyTriggeredMsg('No BUY: need previous minute low & close (wait for :59 first)');
            } else {
              const parts = [];
              if (openNew < pl) parts.push(`open < prev low (₹${pl.toFixed(2)})`);
              if (openNew < pc) parts.push(`open < prev close (₹${pc.toFixed(2)})`);
              setLbtBuyTriggeredMsg(`No BUY: ${parts.join(', ')}`);
            }
          } else if (threshold == null) {
            setLbtBuyTriggeredMsg('No BUY: no previous minute value (need at least one :59 first)');
          } else {
            setLbtBuyTriggeredMsg(`No BUY: open ₹${openNew.toFixed(2)} not > ${thresholdLabel} ₹${threshold.toFixed(2)}`);
          }
        }
        }
        }
        lbtMinuteLowRef.current = openNew;
        lbtMinuteHighRef.current = openNew;
        lbtMinuteCloseRef.current = openNew;
        setLbtCurrentMinuteLow(openNew);
        setLbtCurrentMinuteHigh(openNew);
        setLbtCurrentMinuteClose(openNew);
      }
    };

    const on59Boundary = () => {
      if (!lbtMinuteFirstBoundaryDoneRef.current) return;
      const openVal = lbtLastOpenRef.current;
      const highVal = lbtMinuteHighRef.current;
      const lowVal = lbtMinuteLowRef.current;
      const closeVal = lbtMinuteCloseRef.current;
      /* Only set previous minute when we have all four (avoid null refs at :00) */
      if (openVal != null && highVal != null && lowVal != null && closeVal != null) {
        setLbtPrevMinuteOpen(openVal);
        lbtPrevMinuteOpenRef.current = openVal;
        setLbtPrevMinuteHigh(highVal);
        lbtPrevMinuteHighRef.current = highVal;
        setLbtPrevMinuteLow(lowVal);
        lbtPrevMinuteLowRef.current = lowVal;
        setLbtPrevMinuteClose(closeVal);
        lbtPrevCloseRef.current = closeVal;
      } else {
        console.warn('[LBT :59] Skipped setting prev minute – missing data:', { openVal, highVal, lowVal, closeVal });
      }
    };

    const intervalId = setInterval(async () => {
      const now = new Date();
      const sec = now.getSeconds();
      if (sec === 59 && lastSeconds !== 59) {
        lastSeconds = 59;
        on59Boundary();
      } else if (sec === 0 && lastSeconds !== 0) {
        lastSeconds = 0;
        await onMinuteBoundary();
        const t = now.toTimeString().slice(0, 5);
        setLbtMinuteStatus(`Minute ${t} – at :59 current → previous; at :00 new current minute starts`);
      } else {
        lastSeconds = sec;
      }
    }, tickMs);

    const pollId = setInterval(async () => {
      /* Only update minute High/Low/Close after we've started capturing from a :00 (first boundary done) */
      if (!lbtMinuteFirstBoundaryDoneRef.current) return;
      if (useTestPrice) {
        const ltp = lbtTestPriceRef.current;
        const lowRef = lbtMinuteLowRef.current;
        const highRef = lbtMinuteHighRef.current;
        const closeRef = lbtMinuteCloseRef.current;
        lbtMinuteLowRef.current = lowRef == null ? ltp : Math.min(lowRef, ltp);
        lbtMinuteHighRef.current = highRef == null ? ltp : Math.max(highRef, ltp);
        lbtMinuteCloseRef.current = ltp;
        setLbtCurrentMinuteLow(lbtMinuteLowRef.current);
        setLbtCurrentMinuteHigh(lbtMinuteHighRef.current);
        setLbtCurrentMinuteClose(ltp);
        return;
      }
      const s = session || (await getSession());
      if (!s?.access_token || s?.demo) return;
      try {
        const res = await getQuoteLtp(s.access_token, [key]);
        const raw = res?.[key] ?? res?.[key.replace(/^([A-Z]+):/, '$1: ')];
        const ltp = raw?.last_price != null ? Number(raw.last_price) : null;
        if (ltp != null) {
          const lowRef = lbtMinuteLowRef.current;
          const highRef = lbtMinuteHighRef.current;
          const closeRef = lbtMinuteCloseRef.current;
          lbtMinuteLowRef.current = lowRef == null ? ltp : Math.min(lowRef, ltp);
          lbtMinuteHighRef.current = highRef == null ? ltp : Math.max(highRef, ltp);
          lbtMinuteCloseRef.current = ltp;
          setLbtCurrentMinuteLow(lbtMinuteLowRef.current);
          setLbtCurrentMinuteHigh(lbtMinuteHighRef.current);
          setLbtCurrentMinuteClose(ltp);
        }
      } catch (_) {}
    }, pollMs);

    lbtMinuteIntervalRef.current = intervalId;
    lbtMinutePollRef.current = pollId;
    setLbtMinuteStatus('Waiting for next :00 to start capturing (first minute will be Open/High/Low/Close from that :00)…');
    return () => {
      clearInterval(intervalId);
      clearInterval(pollId);
      lbtMinuteIntervalRef.current = null;
      lbtMinutePollRef.current = null;
    };
  }, [menu, lbtMinuteRunning, lbtSelectedInstrument, lbtUseTestInstrument, lbtUseGiftNiftyForTest, session?.access_token, session?.demo, lbtLot, lbtTestMode]);

  /** LBT test instrument: simulate price 138–258, update every 1s when enabled; visible up/down movement, ~20–40 pts range per minute */
  useEffect(() => {
    if (menu !== 'LBT' || !lbtUseTestInstrument) return;
    const id = setInterval(() => {
      const delta = (Math.random() - 0.5) * 2.2;
      const next = Math.round((lbtTestPriceRef.current + delta) * 100) / 100;
      lbtTestPriceRef.current = Math.max(LBT_TEST_INSTRUMENT_MIN, Math.min(LBT_TEST_INSTRUMENT_MAX, next));
      setLbtTestInstrumentPrice(lbtTestPriceRef.current);
    }, 1000);
    setLbtTestInstrumentPrice(lbtTestPriceRef.current);
    return () => clearInterval(id);
  }, [menu, lbtUseTestInstrument]);

  /** After LBT BUY: poll option LTP every 1s; if Target or SL hit, place SELL. Stops when LBT Stop is pressed (lbtMinuteRunning false). */
  useEffect(() => {
    if (menu !== 'LBT' || !lbtMinuteRunning || lbtBoughtPrice == null || (!lbtSelectedInstrument && !lbtUseTestInstrument && !lbtUseGiftNiftyForTest)) {
      if (lbtPositionPollRef.current) clearInterval(lbtPositionPollRef.current);
      lbtPositionPollRef.current = null;
      return;
    }
    const key = lbtUseGiftNiftyForTest ? INDEX_KEYS.GIFT_NIFTY : (lbtSelectedInstrument || 'TEST:TEST');
    const parsed = parseInstrumentKey(key);
    const useTestPrice = lbtUseTestInstrument;
    const useGiftNiftyTest = lbtUseGiftNiftyForTest;
    if (!useTestPrice && !useGiftNiftyTest && !parsed) return;

    const placeLbtSell = async (accessToken) => {
      const sym = (parsed.tradingsymbol || '').toUpperCase();
      const lotSize = sym.startsWith('BANKNIFTY') ? (OPTION_LOT_SIZE.BANKNIFTY ?? 15) : sym.startsWith('SENSEX') ? (OPTION_LOT_SIZE.SENSEX ?? 20) : (OPTION_LOT_SIZE.NIFTY ?? 25);
      const lot = parseInt(lbtLot, 10) || 1;
      const qty = Math.min(lot * lotSize, LBT_MAX_LOTS * lotSize);
      await placeOrder(accessToken, {
        tradingsymbol: parsed.tradingsymbol,
        exchange: parsed.exchange || 'NFO',
        transaction_type: 'SELL',
        order_type: 'MARKET',
        quantity: qty,
        product: 'MIS',
        validity: 'DAY',
      });
    };

    const pollInterval = 1000;
    const id = setInterval(async () => {
      let ltp = null;
      if (useTestPrice) {
        ltp = lbtTestPriceRef.current;
        setLbtPositionLtp(ltp);
      } else {
        const s = session || (await getSession());
        if (!s?.access_token || s?.demo || lbtSoldRef.current) return;
        try {
          const res = await getQuoteLtp(s.access_token, [key]);
          const raw = res?.[key] ?? res?.[key.replace(/^([A-Z]+):/, '$1: ')];
          ltp = raw?.last_price != null ? Number(raw.last_price) : null;
          if (ltp != null) setLbtPositionLtp(ltp);
        } catch (_) { return; }
      }
      if (ltp != null && !lbtSoldRef.current) {
          const targetVal = lbtTarget.trim() ? Number(lbtTarget) : null;
          const slVal = lbtStopLoss.trim() ? Number(lbtStopLoss) : null;
          const bought = lbtBoughtPrice;
          const targetPrice = targetVal != null && bought != null ? bought + targetVal : null;
          const slPrice = slVal != null && bought != null ? bought - slVal : null;
          if (targetPrice != null && ltp >= targetPrice) {
            lbtSoldRef.current = true;
            const totalQty = (() => { const sym = parsed ? (parsed.tradingsymbol || '').toUpperCase() : ''; const ls = sym.startsWith('BANKNIFTY') ? (OPTION_LOT_SIZE.BANKNIFTY ?? 15) : sym.startsWith('SENSEX') ? (OPTION_LOT_SIZE.SENSEX ?? 20) : (OPTION_LOT_SIZE.NIFTY ?? 25); const l = parseInt(lbtLot, 10) || 1; return Math.min(l * ls, LBT_MAX_LOTS * ls); })();
            setLbtSoldPrice(ltp);
            setLbtTradesCount((c) => c + 1);
            setLbtTotalPnl((p) => p + (ltp - bought) * totalQty);
            lbtBoughtPriceRef.current = null;
            setLbtMinuteRunning(false);
            setLbtPhase('idle');
            if (lbtTestMode || useTestPrice || useGiftNiftyTest) {
              setLbtBuyTriggeredMsg(`Test: Target +₹${targetVal} hit – SELL would have been placed at ₹${ltp.toFixed(2)}`);
              setLbtPositionLtp(null);
            } else {
              try {
                const s = session || (await getSession());
                await placeLbtSell(s.access_token);
                setLbtBuyTriggeredMsg(`Target +₹${targetVal} hit – SELL placed at ₹${ltp.toFixed(2)}`);
              } catch (e) {
                setLbtBuyTriggeredMsg(`Target hit but SELL failed: ${e?.message || e}`);
                lbtSoldRef.current = false;
              }
              setLbtPositionLtp(null);
            }
          } else if (slPrice != null && ltp <= slPrice) {
            lbtSoldRef.current = true;
            const totalQty = (() => { const sym = parsed ? (parsed.tradingsymbol || '').toUpperCase() : ''; const ls = sym.startsWith('BANKNIFTY') ? (OPTION_LOT_SIZE.BANKNIFTY ?? 15) : sym.startsWith('SENSEX') ? (OPTION_LOT_SIZE.SENSEX ?? 20) : (OPTION_LOT_SIZE.NIFTY ?? 25); const l = parseInt(lbtLot, 10) || 1; return Math.min(l * ls, LBT_MAX_LOTS * ls); })();
            setLbtSoldPrice(ltp);
            setLbtTradesCount((c) => c + 1);
            setLbtTotalPnl((p) => p + (ltp - bought) * totalQty);
            lbtBoughtPriceRef.current = null;
            setLbtMinuteRunning(false);
            setLbtPhase('idle');
            if (lbtTestMode || useTestPrice || useGiftNiftyTest) {
              setLbtBuyTriggeredMsg(`Test: SL -₹${slVal} hit – SELL would have been placed at ₹${ltp.toFixed(2)}`);
              setLbtPositionLtp(null);
            } else {
              try {
                const s = session || (await getSession());
                await placeLbtSell(s.access_token);
                setLbtBuyTriggeredMsg(`SL -₹${slVal} hit – SELL placed at ₹${ltp.toFixed(2)}`);
              } catch (e) {
                setLbtBuyTriggeredMsg(`SL hit but SELL failed: ${e?.message || e}`);
                lbtSoldRef.current = false;
              }
              setLbtPositionLtp(null);
            }
          }
        }
    }, pollInterval);

    lbtPositionPollRef.current = id;
    return () => {
      clearInterval(id);
      lbtPositionPollRef.current = null;
    };
  }, [menu, lbtMinuteRunning, lbtBoughtPrice, lbtSelectedInstrument, lbtUseTestInstrument, lbtUseGiftNiftyForTest, lbtTarget, lbtStopLoss, lbtLot, lbtTestMode, session?.access_token, session?.demo]);

  const handleLogout = () => {
    Alert.alert('Logout', 'Sign out and clear session?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Logout', style: 'destructive', onPress: async () => {
        await clearSession();
        onLogout();
      }},
    ]);
  };

  const { width: winWidth, height: winHeight } = useWindowDimensions();
  const isLandscape = winWidth > winHeight;
  const isNarrow = winWidth < 360;

  const theme = THEMES[themeKey] ?? THEMES.default;
  const styles = useMemo(() => createStyles(theme), [themeKey]);

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={theme.primary} />
        <Text style={styles.loadingText}>Loading…</Text>
      </View>
    );
  }

  const handleTabPress = (tab) => {
    setActiveTab(tab.key);
    if (tab.menu) {
      setMenu(tab.menu);
    } else if (tab.subMenus?.length) {
      const currentInSub = tab.subMenus.some((s) => s.key === menu);
      if (!currentInSub) setMenu(tab.subMenus[0].key);
    }
  };

  const handleSubMenuPress = (subKey) => setMenu(subKey);

  const currentTab = BOTTOM_TABS.find((t) => t.key === activeTab);
  const subMenus = currentTab?.subMenus;
  const isInSub = subMenus?.some((s) => s.key === menu);

  const canLbtStart = menu === 'LBT' && lbtPhase === 'idle' && (lbtSelectedInstrument || lbtUseTestInstrument || lbtUseGiftNiftyForTest) && parseInt(lbtLot, 10) >= 1 && lbtTarget.trim() && lbtStopLoss.trim() && (lbtUseGiftNiftyForTest || lbtUseTestInstrument ? true : (lbtBuyValue.trim() && lbtSellValue.trim()));
  const showFabStart = canLbtStart;

  const tradeSubMenus = subMenus?.filter((s) => ['LBT', 'RBT'].includes(s.key)) ?? [];
  swipeMenusRef.current = tradeSubMenus;
  swipeMenuIdxRef.current = tradeSubMenus.findIndex((s) => s.key === menu);
  if (!tradeSwipeRef.current && tradeSubMenus.length >= 2) {
    tradeSwipeRef.current = PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 40 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderRelease: (_, g) => {
        const menus = swipeMenusRef.current;
        const idx = swipeMenuIdxRef.current;
        if (g.dx < -50 && idx >= 0 && idx < menus.length - 1 && menus[idx + 1]) {
          setMenu(menus[idx + 1].key);
        } else if (g.dx > 50 && idx > 0 && menus[idx - 1]) {
          setMenu(menus[idx - 1].key);
        }
      },
    });
  }
  const tradeSwipeHandlers = (tradeSubMenus.length >= 2 && (menu === 'LBT' || menu === 'RBT')) ? (tradeSwipeRef.current?.panHandlers ?? {}) : {};

  const handleFabStart = () => {
    if (canLbtStart) setLbtPhase('watching');
  };

  return (
    <View style={styles.container}>
      {/* Sticky header and sub-tabs */}
      <View style={styles.stickyHeader}>
        <View style={styles.header}>
          <View style={styles.titleRow}>
            <Text style={styles.title}>sktrading</Text>
            {session?.demo && (
              <View style={styles.demoBadge}><Text style={styles.demoBadgeText}>Demo</Text></View>
            )}
          </View>
        </View>

        {session?.demo && (
          <TouchableOpacity
            style={styles.realLoginBanner}
            onPress={async () => {
              await clearSession();
              onLogout();
            }}
            activeOpacity={0.8}
          >
            <Text style={styles.realLoginBannerTitle}>Login with Zerodha</Text>
            <Text style={styles.realLoginBannerSub}>Use your API key for live prices and real orders</Text>
          </TouchableOpacity>
        )}

        {subMenus && subMenus.length > 0 && (
          <View style={styles.subTabRow} {...tradeSwipeHandlers}>
            {subMenus.map((sub) => (
              <TouchableOpacity
                key={sub.key}
                style={[styles.subTabItem, menu === sub.key && styles.subTabItemActive]}
                onPress={() => handleSubMenuPress(sub.key)}
              >
                <Text style={[styles.subTabText, menu === sub.key && styles.subTabTextActive]}>{sub.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[styles.content, { paddingBottom: 100 }]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => load(true)} />
        }
      >
      {/* Trade tab: Positions and Holdings for LBT/RBT */}
      {(menu === 'LBT' || menu === 'RBT') && positions?.net?.length > 0 && (() => {
        const tradePositionsPnl = (positions?.net || []).reduce((sum, p) => sum + (Number(p.pnl) || 0), 0);
        return (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Positions · <Text style={[tradePositionsPnl >= 0 ? styles.pnlPositive : styles.pnlNegative, { fontWeight: '600' }]}>₹{tradePositionsPnl.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</Text></Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={isNarrow} contentContainerStyle={isNarrow ? { minWidth: 320 } : undefined}>
          <View style={{ minWidth: isNarrow ? 320 : undefined }}>
          <View style={styles.positionHeader}>
            <Text style={styles.positionHeaderSymbol}>Symbol</Text>
            <Text style={styles.positionHeaderQty}>Qty</Text>
            <Text style={styles.positionHeaderPrice}>Avg / LTP</Text>
            <Text style={styles.positionHeaderPnl}>P&L</Text>
          </View>
          {(positions.net.filter((p) => Number(p.quantity) !== 0)).map((p) => {
            const pnl = Number(p.pnl) || 0;
            return (
              <View key={`${p.tradingsymbol}-${p.exchange}`} style={styles.positionRow}>
                <Text style={styles.positionSymbol} numberOfLines={1}>{p.tradingsymbol}</Text>
                <Text style={styles.positionQty}>{p.quantity}</Text>
                <Text style={styles.positionPrice}>
                  {Number(p.average_price || 0).toFixed(1)} / {Number(p.last_price || 0).toFixed(1)}
                </Text>
                <Text style={[styles.positionPnl, pnl >= 0 ? styles.pnlPositive : styles.pnlNegative]}>
                  ₹{pnl.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                </Text>
              </View>
            );
          })}
          </View>
          </ScrollView>
        </View>
      );
      })()}

      {(menu === 'LBT' || menu === 'RBT') && holdings?.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Holdings</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={isNarrow} contentContainerStyle={isNarrow ? { minWidth: 320 } : undefined}>
          <View style={{ minWidth: isNarrow ? 320 : undefined }}>
          <View style={styles.positionHeader}>
            <Text style={styles.positionHeaderSymbol}>Symbol</Text>
            <Text style={styles.positionHeaderQty}>Qty</Text>
            <Text style={styles.positionHeaderPrice}>Avg / LTP</Text>
            <Text style={styles.positionHeaderPnl}>P&L</Text>
          </View>
          {holdings.map((h) => {
            const pnl = Number(h.pnl) || 0;
            return (
              <View key={`${h.tradingsymbol}-${h.exchange}`} style={styles.positionRow}>
                <Text style={styles.positionSymbol} numberOfLines={1}>{h.tradingsymbol}</Text>
                <Text style={styles.positionQty}>{h.quantity}</Text>
                <Text style={styles.positionPrice}>
                  {Number(h.average_price || 0).toFixed(1)} / {Number(h.last_price || 0).toFixed(1)}
                </Text>
                <Text style={[styles.positionPnl, pnl >= 0 ? styles.pnlPositive : styles.pnlNegative]}>
                  ₹{pnl.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                </Text>
              </View>
            );
          })}
          </View>
          </ScrollView>
        </View>
      )}

      {menu === 'LBT' && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>LBT (Option-based)</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, flexWrap: 'wrap', gap: 8 }}>
            <Text style={styles.rowSmall}>Trades: <Text style={{ fontWeight: '600' }}>{lbtTradesCount}</Text>  ·  Total P&L: <Text style={{ fontWeight: '600', color: lbtTotalPnl >= 0 ? '#0a0' : '#c00' }}>₹{Number(lbtTotalPnl).toFixed(2)}</Text></Text>
            <TouchableOpacity onPress={() => { setLbtTradesCount(0); setLbtTotalPnl(0); }} style={{ paddingVertical: 6, paddingHorizontal: 12, backgroundColor: '#f0f0f0', borderRadius: 8 }}>
              <Text style={{ fontSize: 14, color: '#666' }}>Clear stats</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.rowSmall}>1) Choose a BUY condition below. 2) Fetch & Add an option, select it and tap Start. At :00 we BUY when the selected condition is met.</Text>

          <View style={{ marginTop: 12, marginBottom: 8 }}>
            <Text style={[styles.suggestedStrikesTitle, { marginBottom: 6 }]}>BUY condition (tap to select)</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexDirection: 'row', gap: 8, flexWrap: 'nowrap' }}>
              {LBT_BUY_CONDITIONS.map((c) => (
                <TouchableOpacity
                  key={c.id}
                  accessibilityLabel={`BUY when ${c.label}`}
                  accessibilityRole="button"
                  style={[styles.toggleBtn, lbtBuyConditionType === c.id && styles.toggleBtnActive, { paddingHorizontal: 12, paddingVertical: 10 }, lbtMinuteRunning && { opacity: 0.6 }]}
                  onPress={() => !lbtMinuteRunning && setLbtBuyConditionType(c.id)}
                  disabled={lbtMinuteRunning}
                >
                  <Text style={[styles.toggleBtnText, lbtBuyConditionType === c.id && styles.toggleBtnTextActive]} numberOfLines={1}>{c.short}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>

          <View style={styles.stepperSection}>
            <Text style={styles.stepperSectionTitle}>1. Instrument</Text>
            <View style={styles.addOptionBlock}>
              <Text style={styles.suggestedStrikesTitle}>Fetch & Add option</Text>
              <Text style={styles.rowSmall}>Enter symbol (e.g. NFO:NIFTY24FEB25800CE or BFO:SENSEX26FEB82000PE) and tap Fetch & Add.</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8, marginBottom: 4 }}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  value={lbtAddInput}
                  onChangeText={(t) => { setLbtAddInput(t); setLbtAddError(null); }}
                  placeholder="NFO:NIFTY24FEB25800CE"
                  autoCapitalize="characters"
                  editable={!lbtAddLoading}
                />
                <TouchableOpacity
                  accessibilityLabel="Fetch and add instrument"
                  accessibilityRole="button"
                  style={[styles.buyBtn, lbtAddLoading && styles.watchBtnDisabled]}
                  onPress={handleLbtAddOption}
                  disabled={lbtAddLoading}
                >
                  {lbtAddLoading ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.buyBtnText}>Fetch & Add</Text>}
                </TouchableOpacity>
              </View>
              {lbtAddError ? <Text style={styles.errorInline}>{lbtAddError}</Text> : null}
              {lbtAddedInstruments.length > 0 && (() => {
                const byIndex = lbtAddedInstruments.filter((i) =>
                  (lbtIndexUnderlying === 'NIFTY' && i.key.includes('NIFTY')) || (lbtIndexUnderlying === 'SENSEX' && i.key.includes('SENSEX'))
                );
                const byCePe = lbtCePeFilter === 'all' ? byIndex : byIndex.filter((i) => i.key.endsWith(lbtCePeFilter));
                return (
                <View style={{ marginTop: 12 }}>
                  <View style={[styles.conditionsRow, { marginBottom: 8 }]}>
                    <Text style={styles.label}>Filter: </Text>
                    <TouchableOpacity
                      accessibilityLabel="Show all options"
                      accessibilityRole="button"
                      style={[styles.toggleBtn, lbtCePeFilter === 'all' && styles.toggleBtnActive, { paddingHorizontal: 14 }]}
                      onPress={() => setLbtCePeFilter('all')}
                    >
                      <Text style={[styles.toggleBtnText, lbtCePeFilter === 'all' && styles.toggleBtnTextActive]}>All</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      accessibilityLabel="Show CE only"
                      accessibilityRole="button"
                      style={[styles.toggleBtn, lbtCePeFilter === 'CE' && styles.toggleBtnActive, { paddingHorizontal: 14 }]}
                      onPress={() => setLbtCePeFilter('CE')}
                    >
                      <Text style={[styles.toggleBtnText, lbtCePeFilter === 'CE' && styles.toggleBtnTextActive]}>CE</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      accessibilityLabel="Show PE only"
                      accessibilityRole="button"
                      style={[styles.toggleBtn, lbtCePeFilter === 'PE' && styles.toggleBtnActive, { paddingHorizontal: 14 }]}
                      onPress={() => setLbtCePeFilter('PE')}
                    >
                      <Text style={[styles.toggleBtnText, lbtCePeFilter === 'PE' && styles.toggleBtnTextActive]}>PE</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      accessibilityLabel="Filter NIFTY"
                      accessibilityRole="button"
                      style={[styles.toggleBtn, lbtIndexUnderlying === 'NIFTY' && styles.toggleBtnActive, { paddingHorizontal: 14 }]}
                      onPress={() => setLbtIndexUnderlying('NIFTY')}
                    >
                      <Text style={[styles.toggleBtnText, lbtIndexUnderlying === 'NIFTY' && styles.toggleBtnTextActive]}>NIFTY</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      accessibilityLabel="Filter SENSEX"
                      accessibilityRole="button"
                      style={[styles.toggleBtn, lbtIndexUnderlying === 'SENSEX' && styles.toggleBtnActive, { paddingHorizontal: 14 }]}
                      onPress={() => setLbtIndexUnderlying('SENSEX')}
                    >
                      <Text style={[styles.toggleBtnText, lbtIndexUnderlying === 'SENSEX' && styles.toggleBtnTextActive]}>SENSEX</Text>
                    </TouchableOpacity>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                    <Text style={styles.label}>{lbtIndexUnderlying} {lbtCePeFilter !== 'all' ? lbtCePeFilter + ' ' : ''}({byCePe.length}) – tap to select</Text>
                    <TouchableOpacity
                      onPress={async () => {
                        if (lbtBoughtPrice != null) return;
                        setLbtAddedInstrumentsState([]);
                        await setLbtAddedInstruments([]);
                        setLbtSelectedInstrument(null);
                      }}
                      disabled={lbtBoughtPrice != null}
                      style={{ paddingHorizontal: 12, paddingVertical: 6 }}
                    >
                      <Text style={{ color: '#c00', fontSize: 14 }}>Clear all</Text>
                    </TouchableOpacity>
                  </View>
                  <ScrollView style={{ maxHeight: 320 }} nestedScrollEnabled showsVerticalScrollIndicator>
                    {byCePe.map((i) => {
                      const ltp = lbtInstrumentsLtp[i.key]?.last_price ?? lbtInstrumentsLtp[i.key.replace(/^([A-Z]+):/, '$1: ')]?.last_price;
                      return (
                      <View key={i.key} style={[styles.addedOptionRow, lbtSelectedInstrument === i.key && styles.instrumentItemActive]}>
                        <TouchableOpacity style={{ flex: 1, minWidth: 0 }} onPress={() => setLbtSelectedInstrument(i.key)}>
                          <Text style={styles.instrumentKeyText} numberOfLines={1}>{i.name}</Text>
                          <Text style={[styles.rowSmall, { marginTop: 2, fontWeight: '600' }]}>
                            LTP: {ltp != null ? `₹${Number(ltp).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '–'}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity onPress={() => handleLbtRemoveInstrument(i.key)} hitSlop={{ top: 16, bottom: 16, left: 16, right: 16 }}>
                          <Text style={{ color: '#c00', fontSize: 14 }}>Remove</Text>
                        </TouchableOpacity>
                      </View>
                      );
                    })}
                  </ScrollView>
                </View>
                );
              })()}
            </View>
          </View>

          {(lbtSelectedInstrument || lbtUseTestInstrument) && (
            <View style={styles.stepperSection}>
              <Text style={styles.stepperSectionTitle}>2. Start</Text>
              <View style={styles.selectedInstrumentBlock}>
                <View style={[styles.conditionsRow, { marginBottom: 8 }]}>
                  <Text style={styles.label}>Test mode</Text>
                  <TouchableOpacity
                    accessibilityLabel="Test mode off"
                    accessibilityRole="button"
                    style={[styles.toggleBtn, !lbtTestMode && styles.toggleBtnActive, { paddingHorizontal: 14 }]}
                    onPress={() => setLbtTestMode(false)}
                  >
                    <Text style={[styles.toggleBtnText, !lbtTestMode && styles.toggleBtnTextActive]}>Live</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    accessibilityLabel="Test mode on"
                    accessibilityRole="button"
                    style={[styles.toggleBtn, lbtTestMode && styles.toggleBtnActive, { paddingHorizontal: 14 }]}
                    onPress={() => setLbtTestMode(true)}
                  >
                    <Text style={[styles.toggleBtnText, lbtTestMode && styles.toggleBtnTextActive]}>Test</Text>
                  </TouchableOpacity>
                  {lbtTestMode ? <Text style={[styles.rowSmall, { marginLeft: 8 }]}>No real orders</Text> : null}
                </View>
                <View style={[styles.conditionsRow, { marginBottom: 8 }]}>
                  <Text style={styles.label}>Test instrument (138–258)</Text>
                  <TouchableOpacity
                    accessibilityLabel="Use real option"
                    accessibilityRole="button"
                    style={[styles.toggleBtn, !lbtUseTestInstrument && !lbtUseGiftNiftyForTest && styles.toggleBtnActive, { paddingHorizontal: 14 }]}
                    onPress={() => { setLbtUseTestInstrument(false); setLbtUseGiftNiftyForTest(false); }}
                  >
                    <Text style={[styles.toggleBtnText, !lbtUseTestInstrument && !lbtUseGiftNiftyForTest && styles.toggleBtnTextActive]}>Off</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    accessibilityLabel="Use test instrument"
                    accessibilityRole="button"
                    style={[styles.toggleBtn, lbtUseTestInstrument && styles.toggleBtnActive, { paddingHorizontal: 14 }]}
                    onPress={() => { setLbtUseTestInstrument(true); setLbtUseGiftNiftyForTest(false); lbtTestPriceRef.current = 200; setLbtTestInstrumentPrice(200); }}
                  >
                    <Text style={[styles.toggleBtnText, lbtUseTestInstrument && styles.toggleBtnTextActive]}>On</Text>
                  </TouchableOpacity>
                  {lbtUseTestInstrument ? <Text style={[styles.rowSmall, { marginLeft: 8 }]}>Simulated: ₹{Number(lbtTestInstrumentPrice).toFixed(2)}</Text> : null}
                </View>
                <View style={[styles.conditionsRow, { marginBottom: 8 }]}>
                  <Text style={styles.label}>GIFT NIFTY (index LTP)</Text>
                  <TouchableOpacity
                    accessibilityLabel="Use real option or test instrument"
                    accessibilityRole="button"
                    style={[styles.toggleBtn, !lbtUseGiftNiftyForTest && styles.toggleBtnActive, { paddingHorizontal: 14 }]}
                    onPress={() => setLbtUseGiftNiftyForTest(false)}
                  >
                    <Text style={[styles.toggleBtnText, !lbtUseGiftNiftyForTest && styles.toggleBtnTextActive]}>Off</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    accessibilityLabel="Use GIFT NIFTY index for testing"
                    accessibilityRole="button"
                    style={[styles.toggleBtn, lbtUseGiftNiftyForTest && styles.toggleBtnActive, { paddingHorizontal: 14 }]}
                    onPress={() => { setLbtUseGiftNiftyForTest(true); setLbtUseTestInstrument(false); }}
                  >
                    <Text style={[styles.toggleBtnText, lbtUseGiftNiftyForTest && styles.toggleBtnTextActive]}>On</Text>
                  </TouchableOpacity>
                  {lbtUseGiftNiftyForTest ? <Text style={[styles.rowSmall, { marginLeft: 8 }]}>Test with real GIFT NIFTY LTP (no orders)</Text> : null}
                </View>
                <Text style={styles.suggestedStrikesTitle}>Selected</Text>
                {lbtUseGiftNiftyForTest ? (
                  <Text style={styles.suggestedStrike}>GIFT NIFTY (index LTP – test, no orders)</Text>
                ) : lbtUseTestInstrument ? (
                  <Text style={styles.suggestedStrike}>Test instrument (₹138–258, simulated)</Text>
                ) : (
                  <Text style={styles.suggestedStrike}>{lbtAddedInstruments.find((i) => i.key === lbtSelectedInstrument)?.name || lbtSelectedInstrument}</Text>
                )}
                <View style={styles.lotTargetSlRow}>
                  <View style={styles.lotTargetSlCell}>
                    <Text style={styles.label}>Lots (max {LBT_MAX_LOTS})</Text>
                    <TextInput
                      style={styles.input}
                      value={lbtLot}
                      onChangeText={(t) => {
                        const v = t.replace(/[^0-9]/g, '').slice(0, 3);
                        const n = parseInt(v, 10);
                        if (v === '' || isNaN(n)) setLbtLot('0');
                        else setLbtLot(String(Math.min(n, 999)));
                      }}
                      keyboardType="number-pad"
                      placeholder="0"
                      editable={!lbtMinuteRunning && lbtBoughtPrice == null}
                    />
                  </View>
                  <View style={styles.lotTargetSlCell}>
                    <Text style={styles.label}>Target (₹ points above buy)</Text>
                    <TextInput
                      style={styles.input}
                      value={lbtTarget}
                      onChangeText={setLbtTarget}
                      keyboardType="decimal-pad"
                      placeholder="e.g. 20"
                      editable={lbtBoughtPrice == null}
                    />
                  </View>
                  <View style={styles.lotTargetSlCell}>
                    <Text style={styles.label}>Stop loss (₹ points below buy)</Text>
                    <TextInput
                      style={styles.input}
                      value={lbtStopLoss}
                      onChangeText={setLbtStopLoss}
                      keyboardType="decimal-pad"
                      placeholder="e.g. 20"
                      editable={lbtBoughtPrice == null}
                    />
                  </View>
                </View>
                {lbtMinuteRunning && (
                  <View style={{ marginTop: 8 }}>
                    <Text style={styles.suggestedStrikesTitle}>1. Previous minute (set at :59 – Open, High, Low, Close)</Text>
                    <Text style={styles.strikeLtp}>
                      Open: ₹{lbtPrevMinuteOpen != null ? Number(lbtPrevMinuteOpen).toFixed(2) : '–'}   High: ₹{lbtPrevMinuteHigh != null ? Number(lbtPrevMinuteHigh).toFixed(2) : '–'}   Low: ₹{lbtPrevMinuteLow != null ? Number(lbtPrevMinuteLow).toFixed(2) : '–'}   Close: ₹{lbtPrevMinuteClose != null ? Number(lbtPrevMinuteClose).toFixed(2) : '–'}
                    </Text>
                  </View>
                )}
                {lbtMinuteRunning && (
                  <View style={{ marginTop: 6 }}>
                    <Text style={styles.suggestedStrikesTitle}>2. Current minute (from :00 – Open, High, Low, Close)</Text>
                    <Text style={styles.strikeLtp}>Open: ₹{lbtLastOpen != null ? Number(lbtLastOpen).toFixed(2) : '–'}  High: ₹{lbtCurrentMinuteHigh != null ? Number(lbtCurrentMinuteHigh).toFixed(2) : '–'}  Low: ₹{lbtCurrentMinuteLow != null ? Number(lbtCurrentMinuteLow).toFixed(2) : '–'}  Close: ₹{lbtCurrentMinuteClose != null ? Number(lbtCurrentMinuteClose).toFixed(2) : '–'}</Text>
                  </View>
                )}
                {lbtMinuteStatus ? <Text style={[styles.rowSmall, { marginTop: 8 }]}>{lbtMinuteStatus}</Text> : null}
                {lbtBuyTriggeredMsg ? <Text style={[styles.strikeLtp, { color: '#0a0' }]}>{lbtBuyTriggeredMsg}</Text> : null}
                {lbtBoughtPrice != null && (
                  <View style={{ marginTop: 12 }}>
                    <Text style={styles.strikeLtp}>BUY: ₹{Number(lbtBoughtPrice).toFixed(2)}</Text>
                    {lbtBuyTriggerCondition ? (
                      <Text style={[styles.rowSmall, { marginTop: 4, color: '#0a0' }]}>BUY trigger: {lbtBuyTriggerCondition}</Text>
                    ) : null}
                    {lbtSoldPrice != null ? (
                      <View style={{ marginTop: 8, paddingVertical: 10, paddingHorizontal: 12, backgroundColor: '#f5f5f5', borderRadius: 8 }}>
                        <Text style={[styles.rowSmall, { fontWeight: '600', marginBottom: 6 }]}>Trade summary (exited)</Text>
                        {lbtBuyTriggerCondition ? <Text style={[styles.rowSmall, { color: '#0a0', marginBottom: 4 }]}>BUY trigger: {lbtBuyTriggerCondition}</Text> : null}
                        {lbtPrevMinuteOpen != null && lbtPrevMinuteHigh != null && lbtPrevMinuteLow != null && lbtPrevMinuteClose != null && (
                          <Text style={styles.rowSmall}>Prev minute: Open ₹{Number(lbtPrevMinuteOpen).toFixed(2)}  High ₹{Number(lbtPrevMinuteHigh).toFixed(2)}  Low ₹{Number(lbtPrevMinuteLow).toFixed(2)}  Close ₹{Number(lbtPrevMinuteClose).toFixed(2)}</Text>
                        )}
                        <Text style={styles.rowSmall}>BUY: ₹{Number(lbtBoughtPrice).toFixed(2)}  →  SELL: ₹{Number(lbtSoldPrice).toFixed(2)}</Text>
                        {lbtTarget.trim() && <Text style={styles.rowSmall}>Target: ₹{lbtTarget}</Text>}
                        {lbtStopLoss.trim() && <Text style={styles.rowSmall}>SL: ₹{lbtStopLoss}</Text>}
                        <Text style={[styles.strikeLtp, { color: (lbtSoldPrice - lbtBoughtPrice) >= 0 ? '#0a0' : '#c00', marginTop: 4 }]}>
                          P&L: ₹{(lbtSoldPrice - lbtBoughtPrice).toFixed(2)}
                        </Text>
                        <Text style={[styles.rowSmall, { marginTop: 8, color: '#666' }]}>Press Start to run next trade.</Text>
                      </View>
                    ) : (
                      <>
                        {lbtTarget.trim() && <Text style={styles.rowSmall}>Target: ₹{lbtTarget}</Text>}
                        {lbtStopLoss.trim() && <Text style={styles.rowSmall}>SL: ₹{lbtStopLoss}</Text>}
                        {lbtPositionLtp != null && (
                          <>
                            <Text style={styles.strikeLtp}>LTP: ₹{Number(lbtPositionLtp).toFixed(2)} (updating every 1s)</Text>
                            <Text style={[styles.strikeLtp, { color: (lbtPositionLtp - lbtBoughtPrice) >= 0 ? '#0a0' : '#c00' }]}>
                              P&L: ₹{(lbtPositionLtp - lbtBoughtPrice).toFixed(2)}
                            </Text>
                          </>
                        )}
                        <TouchableOpacity style={[styles.sellBtn, { marginTop: 8, alignSelf: 'flex-start' }]} onPress={handleLbtExitPosition}>
                          <Text style={styles.sellBtnText}>Exit position</Text>
                        </TouchableOpacity>
                      </>
                    )}
                  </View>
                )}
                <View style={{ alignItems: 'center', marginTop: 14 }}>
                  <Text style={[styles.cardTitle, { fontSize: 28, fontVariant: ['tabular-nums'] }]}>{lbtClockMMSS || '--:--'}</Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 16, marginTop: 14, flexWrap: 'wrap' }}>
                  {!lbtMinuteRunning ? (
                    <TouchableOpacity
                      style={[styles.buyBtn, { flex: 1 }]}
                      onPress={() => { setLbtMinuteRunning(true); setLbtBuyTriggeredMsg(null); setLbtMinuteStatus(''); setLbtPrevMinuteHigh(null); setLbtPrevMinuteLow(null); setLbtPrevMinuteClose(null); setLbtPrevMinuteOpen(null); setLbtCurrentMinuteHigh(null); setLbtCurrentMinuteLow(null); setLbtCurrentMinuteClose(null); setLbtLastOpen(null); setLbtBoughtPrice(null); setLbtSoldPrice(null); setLbtBuyTriggerCondition(null); lbtBoughtPriceRef.current = null; lbtPrevCloseRef.current = null; lbtLastOpenRef.current = null; lbtPrevMinuteLowRef.current = null; lbtPrevMinuteHighRef.current = null; lbtPrevMinuteOpenRef.current = null; lbtMinuteLowRef.current = null; lbtMinuteHighRef.current = null; lbtMinuteCloseRef.current = null; lbtMinuteFirstBoundaryDoneRef.current = false; }}
                    >
                      <Text style={styles.buyBtnText}>Start</Text>
                    </TouchableOpacity>
                  ) : (
                    <TouchableOpacity
                      style={[styles.sellBtn, { flex: 1 }]}
                      onPress={() => { setLbtMinuteRunning(false); setLbtPhase('idle'); setLbtMinuteStatus(''); setLbtBuyTriggeredMsg(null); }}
                    >
                      <Text style={styles.sellBtnText}>Stop</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            </View>
          )}
        </View>
      )}

      {menu === 'RBT' && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>RBT (Real-time tick)</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, flexWrap: 'wrap', gap: 8 }}>
            <Text style={styles.rowSmall}>Trades: <Text style={{ fontWeight: '600' }}>{rbtTradesCount}</Text>  ·  Total P&L: <Text style={{ fontWeight: '600', color: rbtTotalPnl >= 0 ? '#0a0' : '#c00' }}>₹{Number(rbtTotalPnl).toFixed(2)}</Text></Text>
            <TouchableOpacity onPress={() => { setRbtTradesCount(0); setRbtTotalPnl(0); }} style={{ paddingVertical: 6, paddingHorizontal: 12, backgroundColor: '#f0f0f0', borderRadius: 8 }}>
              <Text style={{ fontSize: 14, color: '#666' }}>Clear stats</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.rowSmall}>Uses a real-time WebSocket connection (wss://ws.kite.trade) to stream live ticks only—no polling. Builds current minute O/H/L/C from each tick. 1) Fetch & Add an instrument. 2) Select it and tap Start.</Text>

          <View style={{ marginTop: 12, marginBottom: 8 }}>
            <Text style={[styles.suggestedStrikesTitle, { marginBottom: 6 }]}>BUY condition (tap to select)</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexDirection: 'row', gap: 8, flexWrap: 'nowrap' }}>
              {LBT_BUY_CONDITIONS.map((c) => (
                <TouchableOpacity
                  key={c.id}
                  accessibilityLabel={`BUY when ${c.label}`}
                  accessibilityRole="button"
                  style={[styles.toggleBtn, rbtBuyConditionType === c.id && styles.toggleBtnActive, { paddingHorizontal: 12, paddingVertical: 10 }, rbtMinuteRunning && { opacity: 0.6 }]}
                  onPress={() => !rbtMinuteRunning && setRbtBuyConditionType(c.id)}
                  disabled={rbtMinuteRunning}
                >
                  <Text style={[styles.toggleBtnText, rbtBuyConditionType === c.id && styles.toggleBtnTextActive]} numberOfLines={1}>{c.short}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>

          <View style={styles.stepperSection}>
            <Text style={styles.stepperSectionTitle}>1. Instrument</Text>
            <View style={styles.addOptionBlock}>
              <Text style={styles.suggestedStrikesTitle}>Fetch & Add option</Text>
              <Text style={styles.rowSmall}>Enter symbol (e.g. NFO:NIFTY24FEB25800CE or BFO:SENSEX26FEB82000PE) and tap Fetch & Add. Instrument token is used for WebSocket subscribe.</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8, marginBottom: 4 }}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  value={rbtAddInput}
                  onChangeText={(t) => { setRbtAddInput(t); setRbtAddError(null); }}
                  placeholder="NFO:NIFTY24FEB25800CE"
                  autoCapitalize="characters"
                  editable={!rbtAddLoading}
                />
                <TouchableOpacity
                  accessibilityLabel="Fetch and add instrument for RBT"
                  accessibilityRole="button"
                  style={[styles.buyBtn, rbtAddLoading && styles.watchBtnDisabled]}
                  onPress={handleRbtAddOption}
                  disabled={rbtAddLoading}
                >
                  {rbtAddLoading ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.buyBtnText}>Fetch & Add</Text>}
                </TouchableOpacity>
              </View>
              {rbtAddError ? <Text style={styles.errorInline}>{rbtAddError}</Text> : null}
              {rbtAddedInstruments.length > 0 && (
                <View style={{ marginTop: 12 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                    <Text style={styles.label}>Added ({rbtAddedInstruments.length}) – tap to select</Text>
                    <TouchableOpacity
                      onPress={async () => {
                        if (rbtMinuteRunning) return;
                        setRbtAddedInstrumentsState([]);
                        await setRbtAddedInstruments([]);
                        setRbtSelectedInstrument(null);
                      }}
                      disabled={rbtMinuteRunning}
                      style={{ paddingHorizontal: 12, paddingVertical: 6 }}
                    >
                      <Text style={{ color: '#c00', fontSize: 14 }}>Clear all</Text>
                    </TouchableOpacity>
                  </View>
                  <ScrollView style={{ maxHeight: 140 }} nestedScrollEnabled>
                    {rbtAddedInstruments.map((i) => (
                      <View key={i.key} style={[styles.addedOptionRow, rbtSelectedInstrument === i.key && styles.instrumentItemActive]}>
                        <TouchableOpacity style={{ flex: 1 }} onPress={() => setRbtSelectedInstrument(i.key)}>
                          <Text style={styles.instrumentKeyText} numberOfLines={1}>{i.name || i.key}</Text>
                          <Text style={styles.rowSmall}>Token: {i.instrument_token}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity onPress={() => handleRbtRemoveInstrument(i.key)} hitSlop={{ top: 16, bottom: 16, left: 16, right: 16 }}>
                          <Text style={{ color: '#c00', fontSize: 14 }}>Remove</Text>
                        </TouchableOpacity>
                      </View>
                    ))}
                  </ScrollView>
                </View>
              )}
            </View>
            <Text style={styles.suggestedStrikesTitle}>Selected</Text>
            <Text style={styles.suggestedStrike}>{rbtSelectedInstrument ? (rbtAddedInstruments.find((i) => i.key === rbtSelectedInstrument)?.name || rbtSelectedInstrument) : '–'}</Text>
            {rbtMinuteRunning && rbtSelectedInstrument ? (
              <Text style={[styles.rowSmall, { marginTop: 4, fontWeight: '600' }]}>Subscribed to: {rbtAddedInstruments.find((i) => i.key === rbtSelectedInstrument)?.name || rbtSelectedInstrument} (token: {rbtAddedInstruments.find((i) => i.key === rbtSelectedInstrument)?.instrument_token ?? '–'})</Text>
            ) : null}

            <View style={styles.lotTargetSlRow}>
              <View style={styles.lotTargetSlCell}>
                <Text style={styles.label}>Lots (max {LBT_MAX_LOTS})</Text>
                <TextInput
                  style={styles.input}
                  value={rbtLot}
                  onChangeText={(t) => setRbtLot(t.replace(/[^0-9]/g, ''))}
                  keyboardType="number-pad"
                  placeholder="1"
                  editable={!rbtMinuteRunning}
                />
              </View>
              <View style={styles.lotTargetSlCell}>
                <Text style={styles.label}>Target (₹ points above buy)</Text>
                <TextInput
                  style={styles.input}
                  value={rbtTarget}
                  onChangeText={setRbtTarget}
                  keyboardType="decimal-pad"
                  placeholder="e.g. 20"
                  editable={!rbtMinuteRunning && rbtBoughtPrice == null}
                />
              </View>
              <View style={styles.lotTargetSlCell}>
                <Text style={styles.label}>Stop loss (₹ points below buy)</Text>
                <TextInput
                  style={styles.input}
                  value={rbtStopLoss}
                  onChangeText={setRbtStopLoss}
                  keyboardType="decimal-pad"
                  placeholder="e.g. 20"
                  editable={!rbtMinuteRunning && rbtBoughtPrice == null}
                />
              </View>
            </View>

            {rbtMinuteRunning && (
              <View style={{ marginTop: 12 }}>
                <Text style={styles.suggestedStrikesTitle}>Previous minute (from ticks)</Text>
                <Text style={styles.strikeLtp}>
                  Open: ₹{rbtPrevMinuteOpen != null ? Number(rbtPrevMinuteOpen).toFixed(2) : '–'}   High: ₹{rbtPrevMinuteHigh != null ? Number(rbtPrevMinuteHigh).toFixed(2) : '–'}   Low: ₹{rbtPrevMinuteLow != null ? Number(rbtPrevMinuteLow).toFixed(2) : '–'}   Close: ₹{rbtPrevMinuteClose != null ? Number(rbtPrevMinuteClose).toFixed(2) : '–'}
                </Text>
              </View>
            )}
            {rbtMinuteRunning && (
              <View style={{ marginTop: 6 }}>
                <Text style={styles.suggestedStrikesTitle}>Current minute (from WebSocket ticks)</Text>
                <Text style={styles.strikeLtp}>
                  Open: ₹{rbtCurrentMinuteOpen != null ? Number(rbtCurrentMinuteOpen).toFixed(2) : '–'}  High: ₹{rbtCurrentMinuteHigh != null ? Number(rbtCurrentMinuteHigh).toFixed(2) : '–'}  Low: ₹{rbtCurrentMinuteLow != null ? Number(rbtCurrentMinuteLow).toFixed(2) : '–'}  Close: ₹{rbtCurrentMinuteClose != null ? Number(rbtCurrentMinuteClose).toFixed(2) : '–'}
                </Text>
              </View>
            )}
            {rbtMinuteRunning && (
              <View style={{ marginTop: 8, paddingVertical: 6, paddingHorizontal: 10, backgroundColor: '#e8f5e9', borderRadius: 6 }}>
                <Text style={[styles.rowSmall, { fontWeight: '600' }]}>Ticks: {rbtTickCount}</Text>
                <Text style={styles.rowSmall}>Last tick: ₹{rbtLastTickPrice != null ? Number(rbtLastTickPrice).toFixed(2) : '–'} at {rbtLastTickAt || '–'}</Text>
              </View>
            )}
            {rbtBuyTriggeredMsg ? <Text style={[styles.rowSmall, { marginTop: 8, color: '#0a0' }]}>{rbtBuyTriggeredMsg}</Text> : null}
            {rbtBoughtPrice != null && (
              <View style={{ marginTop: 10 }}>
                <Text style={styles.rowSmall}>In position @ ₹{Number(rbtBoughtPrice).toFixed(2)}</Text>
                {rbtTarget.trim() ? <Text style={styles.rowSmall}>Target: +₹{rbtTarget}</Text> : null}
                {rbtStopLoss.trim() ? <Text style={styles.rowSmall}>SL: -₹{rbtStopLoss}</Text> : null}
                {rbtLastTickPrice != null && (
                  <>
                    <Text style={styles.strikeLtp}>LTP: ₹{Number(rbtLastTickPrice).toFixed(2)}</Text>
                    <Text style={[styles.strikeLtp, { color: (rbtLastTickPrice - rbtBoughtPrice) >= 0 ? '#0a0' : '#c00' }]}>
                      P&L: ₹{(() => {
                        const parsed = parseInstrumentKey(rbtSelectedInstrument);
                        const sym = (parsed?.tradingsymbol || '').toUpperCase();
                        const lotSize = sym.startsWith('BANKNIFTY') ? (OPTION_LOT_SIZE.BANKNIFTY ?? 15) : sym.startsWith('SENSEX') ? (OPTION_LOT_SIZE.SENSEX ?? 20) : (OPTION_LOT_SIZE.NIFTY ?? 25);
                        const qty = (parseInt(rbtLot, 10) || 1) * lotSize;
                        return ((rbtLastTickPrice - rbtBoughtPrice) * qty).toFixed(2);
                      })()}
                    </Text>
                  </>
                )}
                <TouchableOpacity
                  style={[styles.sellBtn, { marginTop: 8, alignSelf: 'flex-start' }]}
                  onPress={handleRbtExitPosition}
                >
                  <Text style={styles.buyBtnText}>Exit (SELL)</Text>
                </TouchableOpacity>
              </View>
            )}
            {rbtWsError ? <Text style={[styles.errorInline, { marginTop: 8 }]}>{rbtWsError}</Text> : null}
            <View style={{ alignItems: 'center', marginTop: 14 }}>
              <Text style={[styles.cardTitle, { fontSize: 28, fontVariant: ['tabular-nums'] }]}>{rbtClockMMSS || '--:--'}</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 16, marginTop: 14, flexWrap: 'wrap' }}>
              {!rbtMinuteRunning ? (
                <TouchableOpacity
                  style={[styles.buyBtn, { flex: 1 }]}
                  onPress={() => {
                    setRbtMinuteRunning(true);
                    setRbtWsError(null);
                    setRbtBoughtPrice(null);
                    rbtBoughtPriceRef.current = null;
                    rbtTargetSlFiredRef.current = false;
                    setRbtBuyTriggeredMsg('');
                    setRbtPrevMinuteOpen(null); setRbtPrevMinuteHigh(null); setRbtPrevMinuteLow(null); setRbtPrevMinuteClose(null);
                    setRbtCurrentMinuteOpen(null); setRbtCurrentMinuteHigh(null); setRbtCurrentMinuteLow(null); setRbtCurrentMinuteClose(null);
                    setRbtLastTickPrice(null); setRbtLastTickAt(null); setRbtTickCount(0);
                  }}
                  disabled={!rbtSelectedInstrument || !rbtTarget.trim() || !rbtStopLoss.trim()}
                >
                  <Text style={styles.buyBtnText}>Start</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  style={[styles.sellBtn, { flex: 1 }]}
                  onPress={() => {
                    setRbtMinuteRunning(false);
                  }}
                >
                  <Text style={styles.sellBtnText}>Stop</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
      )}


      </ScrollView>

      {showFabStart && (
        <TouchableOpacity
          accessibilityLabel="Start watching"
          accessibilityRole="button"
          style={styles.fab}
          onPress={handleFabStart}
          activeOpacity={0.9}
        >
          <Text style={styles.fabText}>Start</Text>
        </TouchableOpacity>
      )}

      {toastMessage && (
        <View style={styles.toast} pointerEvents="none">
          <Text style={styles.toastText} numberOfLines={2}>{toastMessage}</Text>
        </View>
      )}

      <View style={styles.bottomLogout}>
        <TouchableOpacity
          onPress={handleLogout}
          style={styles.logoutBtn}
          accessibilityLabel="Log out"
          accessibilityRole="button"
          accessibilityHint="Signs out and clears your session"
          activeOpacity={0.7}
        >
          <Text style={styles.logoutBtnText}>Logout</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.bottomTabBar}>
        {BOTTOM_TABS.map((tab) => {
          const isActive = tab.key === activeTab && (tab.menu ? menu === tab.menu : isInSub);
          return (
            <TouchableOpacity
              key={tab.key}
              style={[styles.bottomTabItem, isActive && styles.bottomTabItemActive]}
              onPress={() => handleTabPress(tab)}
              activeOpacity={0.7}
            >
              <Text style={[styles.bottomTabText, isActive && styles.bottomTabTextActive]}>{tab.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

function createStyles(t) {
  return StyleSheet.create({
  container: { flex: 1 },
  stickyHeader: { backgroundColor: t.background, zIndex: 10 },
  scrollView: { flex: 1 },
  content: { padding: 16 },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: { marginTop: 12, fontSize: 16, color: t.textMuted },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 22, fontWeight: '700', color: t.text },
  demoBadge: { backgroundColor: t.borderAlt, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  demoBadgeText: { fontSize: 12, color: t.textMuted, fontWeight: '600' },
  logoutBtn: { padding: 12, minHeight: 44, minWidth: 88, justifyContent: 'center', alignItems: 'center', backgroundColor: t.dangerLight, borderWidth: 1, borderColor: t.danger, borderRadius: 8 },
  logoutBtnText: { color: t.danger, fontSize: 16, fontWeight: '600' },
  bottomLogout: { paddingHorizontal: 16, paddingVertical: 12, paddingBottom: 8, borderTopWidth: 1, borderTopColor: t.border, backgroundColor: t.background, alignItems: 'center' },
  menuRow: { flexDirection: 'row', marginBottom: 16, gap: 4 },
  subTabRow: { flexDirection: 'row', marginBottom: 16, gap: 10 },
  subTabItem: { flex: 1, paddingVertical: 14, paddingHorizontal: 12, minHeight: 48, borderRadius: 8, backgroundColor: t.borderAlt, alignItems: 'center', justifyContent: 'center' },
  subTabItemActive: { backgroundColor: t.primary },
  subTabText: { fontSize: 13, fontWeight: '600', color: t.textLight },
  subTabTextActive: { color: '#fff' },
  bottomTabBar: {
    flexDirection: 'row',
    backgroundColor: t.background,
    borderTopWidth: 1,
    borderTopColor: t.border,
    paddingBottom: 24,
    paddingTop: 8,
    paddingHorizontal: 8,
  },
  bottomTabItem: { flex: 1, paddingVertical: 14, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
  bottomTabItemActive: { backgroundColor: t.primaryLight },
  bottomTabText: { fontSize: 12, fontWeight: '600', color: t.textMuted },
  bottomTabTextActive: { color: t.primary },
  menuItem: { flex: 1, paddingVertical: 14, paddingHorizontal: 10, minHeight: 48, borderRadius: 8, backgroundColor: t.borderAlt, alignItems: 'center', justifyContent: 'center' },
  menuItemActive: { backgroundColor: t.primary },
  menuItemText: { fontSize: 12, fontWeight: '600', color: t.textLight },
  menuItemTextActive: { color: '#fff' },
  card: {
    backgroundColor: t.card,
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: '700',
    marginBottom: 12,
    color: t.text,
  },
  niftyPnlBlock: {
    backgroundColor: t.cardAlt,
    borderWidth: 1,
    borderColor: t.successBorder,
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
  },
  niftyPnlBlockLtp: { fontSize: 18, fontWeight: '700', color: t.text },
  addOptionBlock: {
    backgroundColor: t.backgroundAlt,
    borderWidth: 1,
    borderColor: t.border,
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
  },
  hint: { fontSize: 13, color: t.textMuted, marginBottom: 12, lineHeight: 18 },
  row: { fontSize: 16, color: t.text, marginBottom: 4 },
  rowSmall: { fontSize: 14, color: t.textMuted, marginBottom: 2 },
  marginBlock: { marginBottom: 12 },
  marginLabel: { fontSize: 14, fontWeight: '600', color: t.textLight, marginBottom: 4 },
  marginValue: { fontSize: 16, color: t.text, marginBottom: 2 },
  indexRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, minHeight: 48, borderBottomWidth: 1, borderBottomColor: t.borderAlt, flexWrap: 'nowrap' },
  indexName: { fontSize: 16, color: t.textSecondary, fontWeight: '500', flex: 1, minWidth: 0 },
  indexPrice: { fontSize: 16, color: t.text, fontWeight: '600' },
  optionTable: { marginTop: 4 },
  optionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, minHeight: 48, borderBottomWidth: 1, borderBottomColor: t.borderAlt, flexWrap: 'nowrap' },
  optionSymbol: { fontSize: 13, color: t.textSecondary, flex: 1, minWidth: 0, marginRight: 8 },
  optionPrice: { fontSize: 14, color: t.text, fontWeight: '500', minWidth: 0 },
  realLoginBanner: {
    backgroundColor: t.success,
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  realLoginBannerTitle: { fontSize: 17, fontWeight: '600', color: '#fff', marginBottom: 4 },
  realLoginBannerSub: { fontSize: 14, color: 'rgba(255,255,255,0.9)' },
  voiceCard: {
    backgroundColor: t.primary,
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  autoTradeCard: {
    backgroundColor: t.success,
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  autoTradeSection: { marginBottom: 16 },
  autoTradeSectionTitle: { fontSize: 15, fontWeight: '600', color: t.textSecondary, marginBottom: 12 },
  autoTradeOptionCard: {
    backgroundColor: t.card,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: t.border,
  },
  autoTradeOptionTitle: { fontSize: 16, fontWeight: '600', color: t.text, marginBottom: 6 },
  autoTradeOptionDesc: { fontSize: 14, color: t.textLight, lineHeight: 20, marginBottom: 10 },
  autoTradeOptionLink: { fontSize: 14, fontWeight: '600', color: t.primary },
  voiceCardTitle: { fontSize: 18, fontWeight: '600', color: '#fff', marginBottom: 4 },
  voiceCardSub: { fontSize: 14, color: 'rgba(255,255,255,0.9)' },
  suggestionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  suggestionBias: { fontSize: 16, fontWeight: '700', color: t.textMuted },
  suggestionBiasBullish: { color: t.success },
  suggestionBiasBearish: { color: t.danger },
  suggestionPct: { fontSize: 15, fontWeight: '600' },
  suggestionPctUp: { color: t.success },
  suggestionPctDown: { color: t.danger },
  suggestionMessage: { fontSize: 14, color: t.textLight, lineHeight: 20 },
  suggestedStrikesBlock: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: t.borderAlt },
  suggestedStrikesTitle: { fontSize: 13, fontWeight: '600', color: t.textLight, marginBottom: 6 },
  suggestedStrike: { fontSize: 14, color: t.primary, marginBottom: 2 },
  strikeLtp: { fontSize: 17, fontWeight: '700', color: t.text, marginTop: 2 },
  newsItem: { paddingVertical: 16, paddingHorizontal: 0, minHeight: 56, borderBottomWidth: 1, borderBottomColor: t.borderAlt },
  newsTitle: { fontSize: 15, fontWeight: '600', color: t.text, marginBottom: 4 },
  newsMeta: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 2 },
  newsSource: { fontSize: 12, color: t.primary, fontWeight: '500' },
  newsDate: { fontSize: 12, color: t.textMuted },
  newsDesc: { fontSize: 13, color: t.textLight, lineHeight: 18 },
  priceDetailsBlock: { marginTop: 8, marginBottom: 4 },
  ohlcRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', marginTop: 4, gap: 12 },
  ohlcLabel: { fontSize: 12, fontWeight: '600', color: t.textMuted, width: 14 },
  ohlcValue: { fontSize: 13, color: t.textSecondary },
  sellBtn: { backgroundColor: t.danger, paddingHorizontal: 20, paddingVertical: 12, minHeight: 44, borderRadius: 8, justifyContent: 'center', alignItems: 'center' },
  sellBtnText: { fontSize: 15, fontWeight: '600', color: '#fff' },
  lotTargetSlRow: { flexDirection: 'row', gap: 12, marginTop: 10 },
  lotTargetSlCell: { flex: 1, minWidth: 0 },
  suggestedTradesHeader: { marginBottom: 8 },
  clearAllBtn: { alignSelf: 'flex-start', paddingVertical: 12, paddingHorizontal: 16, minHeight: 44, backgroundColor: '#f0f0f0', borderRadius: 8, marginTop: 8 },
  clearAllBtnText: { fontSize: 14, fontWeight: '600', color: '#c00' },
  suggestedTradeItem: { marginTop: 16, paddingTop: 16, borderTopWidth: 1, borderTopColor: '#eee' },
  suggestedTradeItemHeader: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 4 },
  suggestedTradeTime: { fontSize: 13, color: '#666', fontWeight: '500' },
  indexTag: { fontSize: 12, color: '#387ED1', fontWeight: '600' },
  typeRow: { flexDirection: 'row', gap: 16, marginBottom: 12 },
  typeBtn: { paddingHorizontal: 20, paddingVertical: 12, minHeight: 44, borderRadius: 8, backgroundColor: '#f0f0f0', justifyContent: 'center', alignItems: 'center' },
  typeBtnActive: { backgroundColor: '#387ED1' },
  typeBtnText: { fontSize: 15, fontWeight: '600', color: '#333' },
  typeBtnTextActive: { color: '#fff' },
  voiceToggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, minHeight: 52, borderBottomWidth: 1, borderBottomColor: '#f0f0f0' },
  voiceCommandMessage: { marginTop: 8, fontSize: 13, color: '#666' },
  voiceCommandMessageSuccess: { color: '#2e7d32', fontWeight: '500' },
  voiceCommandMicActive: { color: '#387ED1', fontWeight: '600' },
  toggleBtn: { paddingVertical: 12, paddingHorizontal: 20, minHeight: 44, borderRadius: 8, backgroundColor: '#f0f0f0', justifyContent: 'center', alignItems: 'center' },
  toggleBtnActive: { backgroundColor: '#387ED1' },
  toggleBtnText: { fontSize: 14, fontWeight: '600', color: '#666' },
  phaseBadgeWatching: { paddingVertical: 12, paddingHorizontal: 20, minHeight: 44, borderRadius: 8, backgroundColor: '#fff3e0', justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: '#ffb74d' },
  phaseBadgeEntered: { paddingVertical: 12, paddingHorizontal: 20, minHeight: 44, borderRadius: 8, backgroundColor: '#e8f5e9', justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: '#0d8050' },
  phaseBadgeExited: { paddingVertical: 12, paddingHorizontal: 20, minHeight: 44, borderRadius: 8, backgroundColor: '#f5f5f5', justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: '#9e9e9e' },
  phaseBadgeTextWatching: { fontSize: 14, fontWeight: '700', color: '#e65100' },
  phaseBadgeTextEntered: { fontSize: 14, fontWeight: '700', color: '#0a6b3a' },
  phaseBadgeTextExited: { fontSize: 14, fontWeight: '700', color: '#616161' },
  toggleBtnTextActive: { color: '#fff' },
  singleStrikeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8, flexWrap: 'wrap', gap: 8 },
  buyBtn: { backgroundColor: '#0d8050', paddingHorizontal: 20, paddingVertical: 12, minHeight: 44, borderRadius: 8, justifyContent: 'center', alignItems: 'center' },
  buyBtnText: { fontSize: 14, fontWeight: '600', color: '#fff' },
  autosuggestBlock: { marginBottom: 12 },
  suggestionsTitle: { fontSize: 13, fontWeight: '600', color: '#555', marginBottom: 6 },
  instrumentList: { maxHeight: 220, marginBottom: 8 },
  instrumentItem: { paddingVertical: 14, paddingHorizontal: 14, minHeight: 52, borderBottomWidth: 1, borderBottomColor: '#f0f0f0' },
  instrumentItemActive: { backgroundColor: '#e8f0fe' },
  addedOptionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12, minHeight: 52, minWidth: 0 },
  instrumentName: { fontSize: 15, fontWeight: '600', color: '#333' },
  instrumentKeyText: { fontSize: 12, color: '#666', marginTop: 2 },
  selectedInstrumentBlock: { marginTop: 16, paddingTop: 16, borderTopWidth: 1, borderTopColor: '#eee' },
  pnlValue: { fontWeight: '600' },
  pnlTotal: { fontSize: 18, fontWeight: '800', marginTop: 6 },
  homePnlCompact: {
    backgroundColor: '#f8f9fa',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e8e8e8',
  },
  homePnlLabel: { fontSize: 12, fontWeight: '600', color: '#666', marginBottom: 4 },
  homePnlTotal: { fontSize: 24, fontWeight: '800' },
  homePnlSub: { fontSize: 12, color: '#888', marginTop: 4 },
  lastUpdatedText: { fontSize: 11, color: t.textMuted, marginTop: 6, marginBottom: 4 },
  quickActionsRow: { flexDirection: 'row', gap: 16, marginBottom: 16 },
  quickActionBtn: { flex: 1, paddingVertical: 14, paddingHorizontal: 16, minHeight: 48, backgroundColor: '#e8f0fe', borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  quickActionBtnStop: { flex: 1, paddingVertical: 14, paddingHorizontal: 16, minHeight: 48, backgroundColor: '#fce8e6', borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  quickActionText: { fontSize: 14, fontWeight: '600', color: '#387ED1' },
  quickActionTextStop: { fontSize: 14, fontWeight: '600', color: '#c5221f' },
  indicesStrip: { marginBottom: 16 },
  indicesStripContent: { flexDirection: 'row', paddingRight: 16, gap: 10 },
  indexChip: {
    paddingVertical: 14,
    paddingHorizontal: 18,
    minHeight: 56,
    backgroundColor: '#fff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    minWidth: 110,
  },
  indexChipLabel: { fontSize: 11, color: '#666', marginBottom: 2 },
  indexChipPrice: { fontSize: 16, fontWeight: '700', color: '#111' },
  seeAllBtn: { paddingVertical: 14, minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  seeAllBtnText: { fontSize: 14, fontWeight: '600', color: '#387ED1' },
  stepperRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  stepperItem: { alignItems: 'center', minWidth: 72, paddingVertical: 4 },
  stepperNumCircle: { width: 26, height: 26, borderRadius: 13, backgroundColor: '#e0e0e0', justifyContent: 'center', alignItems: 'center', marginBottom: 4 },
  stepperNumDone: { backgroundColor: '#0d8050' },
  stepperNumActive: { backgroundColor: '#387ED1' },
  stepperNumText: { fontSize: 12, fontWeight: '700', color: '#fff' },
  stepperNumTextInactive: { color: '#666' },
  stepperLabel: { fontSize: 11, color: '#666', fontWeight: '500' },
  stepperConnector: { flex: 1, height: 2, backgroundColor: '#e0e0e0', marginHorizontal: 4 },
  stepperConnectorDone: { backgroundColor: '#0d8050' },
  stepperSection: { marginTop: 16 },
  stepperSectionTitle: { fontSize: 14, fontWeight: '600', color: '#333', marginBottom: 8 },
  conditionsBlock: { marginTop: 12 },
  conditionsRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  stepperSectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, paddingVertical: 8, minHeight: 44 },
  stepperChevron: { fontSize: 12, color: '#666' },
  pnlListenBtn: { paddingVertical: 6, paddingHorizontal: 12, backgroundColor: '#e8f0fe', borderRadius: 8 },
  pnlListenBtnText: { fontSize: 14, fontWeight: '600', color: '#387ED1' },
  pnlPositive: { color: '#0a6b3a', fontWeight: '700' },
  pnlNegative: { color: '#b71c1c', fontWeight: '700' },
  positionHeader: { flexDirection: 'row', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#e0e0e0', marginBottom: 8, flexWrap: 'nowrap' },
  positionHeaderSymbol: { flex: 1.4, minWidth: 0, fontSize: 12, fontWeight: '600', color: '#555' },
  positionHeaderQty: { width: 40, minWidth: 36, fontSize: 12, fontWeight: '600', color: '#555' },
  positionHeaderPrice: { flex: 1, minWidth: 0, fontSize: 12, fontWeight: '600', color: '#555' },
  positionHeaderPnl: { width: 80, minWidth: 60, fontSize: 12, fontWeight: '600', color: '#555', textAlign: 'right' },
  positionRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, minHeight: 52, borderBottomWidth: 1, borderBottomColor: '#f0f0f0', flexWrap: 'nowrap' },
  positionSymbol: { flex: 1.4, minWidth: 0, fontSize: 13, color: '#333' },
  positionQty: { width: 40, minWidth: 36, fontSize: 13, color: '#333' },
  positionPrice: { flex: 1, minWidth: 0, fontSize: 12, color: '#666' },
  positionPnl: { width: 80, minWidth: 60, fontSize: 15, fontWeight: '700', textAlign: 'right' },
  label: { fontSize: 14, fontWeight: '500', color: '#555', marginBottom: 6 },
  input: { borderWidth: 1, borderColor: '#ddd', borderRadius: 8, padding: 14, minHeight: 48, minWidth: 0, fontSize: 16, marginBottom: 12 },
  demoNote: { fontSize: 12, color: '#c00', marginBottom: 8, fontStyle: 'italic' },
  errorInline: { fontSize: 13, color: '#b71c1c', marginTop: 6, marginBottom: 4, fontWeight: '500' },
  toast: {
    position: 'absolute',
    bottom: 90,
    left: 16,
    right: 16,
    backgroundColor: 'rgba(0,0,0,0.85)',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignSelf: 'center',
  },
  toastText: { fontSize: 14, color: '#fff', textAlign: 'center' },
  skeleton: { backgroundColor: '#e8e8e8', borderRadius: 6 },
  skeletonBar: { height: 14, backgroundColor: '#e8e8e8', borderRadius: 4, marginBottom: 6 },
  skeletonRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#f0f0f0', gap: 8 },
  exitAllPnl: { fontSize: 18, fontWeight: '700', marginBottom: 8 },
  watchBtn: { backgroundColor: '#387ED1', borderRadius: 12, padding: 16, minHeight: 52, alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  watchBtnActive: { backgroundColor: '#c00' },
  watchBtnDisabled: { opacity: 0.5 },
  watchBtnText: { fontSize: 16, fontWeight: '600', color: '#fff' },
  watchBtnTextActive: { color: '#fff' },
  loader: { marginTop: 8 },
  fab: {
    position: 'absolute',
    bottom: 95,
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#0d8050',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
  fabText: { fontSize: 16, fontWeight: '700', color: '#fff' },
  themeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 12 },
  themeOption: {
    width: '48%',
    minWidth: 140,
    padding: 12,
    borderRadius: 12,
    backgroundColor: t.borderAlt,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  themeOptionActive: { borderColor: t.primary, backgroundColor: t.primaryLight },
  themeSwatches: { flexDirection: 'row', gap: 6, marginBottom: 8 },
  themeSwatch: { width: 24, height: 24, borderRadius: 6 },
  themeOptionLabel: { fontSize: 14, fontWeight: '600', color: t.text },
  themeOptionLabelActive: { color: t.primary },
});
}
