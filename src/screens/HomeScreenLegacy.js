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
  Linking,
  useWindowDimensions,
  PanResponder,
} from 'react-native';
import { kiteGet, getQuoteLtp, getQuoteOhlc, getGiftNiftySuggestion, getNifty50ClosureSuggestion, getSensexClosureSuggestion, getSuggestedNiftyStrikes, getSuggestedSingleStrike, getIndexDisplayName, getOptionExchange, buildOptionSymbol, getOptionInstrumentKey, formatOptionDisplayLabel, parseInstrumentKey, getSearchableInstrumentsFromOhlcCache, getOhlcInstrumentKeys, OPTION_LOT_SIZE, INDEX_KEYS, getIndexOptionInstrumentKeys, getNiftyObtOptionKeys, placeOrder, isNseMarketOpen, getInstrumentToken, createKiteTicker, getKiteApiKey } from '../kite';
import { getSession, clearSession, getSuggestedTrades, saveSuggestedTrades, clearSuggestedTrades, getCachedOhlc, setCachedOhlc, getAddedInstruments, setAddedInstruments, getIbtAddedInstruments, setIbtAddedInstruments, getIbtTestAddedInstruments, setIbtTestAddedInstruments, getGbtAddedInstruments, setGbtAddedInstruments, getObtAddedInstruments, setObtAddedInstruments, getLbtAddedInstruments, setLbtAddedInstruments, getRbtAddedInstruments, setRbtAddedInstruments, getNiftyWatchedPositions, setNiftyWatchedPositions, getPnlListenEnabled, setPnlListenEnabled as savePnlListenEnabled, getVoiceCommandEnabled, setVoiceCommandEnabled as saveVoiceCommandEnabled, getTheme, setTheme as saveTheme } from '../storage';
import { THEMES } from '../themes';
import { fetchMarketNews } from '../news';
import * as Speech from 'expo-speech';
import { EventEmitter } from 'expo-modules-core';
import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';
import { AutoTradeContent } from './AutoTradeScreen';

export default function HomeScreen({ session: initialSession, onLogout, navigation }) {
  const [session, setSession] = useState(initialSession);
  const [profile, setProfile] = useState(null);
  const [margins, setMargins] = useState(null);
  const [indicesLtp, setIndicesLtp] = useState(null);
  const [indexOptionsLtp, setIndexOptionsLtp] = useState(null);
  const [giftNiftySuggestion, setGiftNiftySuggestion] = useState(null);
  const [nifty50ClosureSuggestion, setNifty50ClosureSuggestion] = useState(null);
  const [sensexClosureSuggestion, setSensexClosureSuggestion] = useState(null);
  const [suggestedTrades, setSuggestedTrades] = useState([]);
  const [suggestedTradeIndex, setSuggestedTradeIndex] = useState('NIFTY');
  const [targetPointsToCapture, setTargetPointsToCapture] = useState('10');
  const [lotToTrade, setLotToTrade] = useState('25');
  const [suggestedStrikeLtps, setSuggestedStrikeLtps] = useState({});
  const [positions, setPositions] = useState(null);
  // Nifty Indicies: instrument search, LTP, buy, lot, targets
  const [selectedInstrumentKey, setSelectedInstrumentKey] = useState(null);
  const [niftyIndiciesLtp, setNiftyIndiciesLtp] = useState(null);
  const [niftyIndiciesLot, setNiftyIndiciesLot] = useState('1');
  const [niftyIndiciesProfitTarget, setNiftyIndiciesProfitTarget] = useState('');
  const [niftyIndiciesLossTarget, setNiftyIndiciesLossTarget] = useState('');
  const [niftyIndiciesBuying, setNiftyIndiciesBuying] = useState(false);
  const [niftyIndiciesSelling, setNiftyIndiciesSelling] = useState(false);
  const [niftyIndiciesOhlc, setNiftyIndiciesOhlc] = useState(null);
  const [addedInstruments, setAddedInstrumentsState] = useState([]);
  const [addOptionInput, setAddOptionInput] = useState('');
  const [addOptionLoading, setAddOptionLoading] = useState(false);
  const [addOptionError, setAddOptionError] = useState(null);
  const [niftyIndiciesWatchedPositions, setNiftyIndiciesWatchedPositions] = useState({});
  const niftyIndiciesWatchedPositionsRef = useRef({});
  const [ohlcCache, setOhlcCache] = useState(null);
  const [ohlcCacheLoading, setOhlcCacheLoading] = useState(false);
  const [marketNews, setMarketNews] = useState([]);
  const [marketNewsLoading, setMarketNewsLoading] = useState(false);
  const [marketNewsError, setMarketNewsError] = useState(null);
  const [pnlListenEnabled, setPnlListenEnabled] = useState(false);
  const [pnlSpeaking, setPnlSpeaking] = useState(false);
  const [positionsExpanded, setPositionsExpanded] = useState(false);
  const [holdingsExpanded, setHoldingsExpanded] = useState(false);
  const [ibtConditionsCollapsed, setIbtConditionsCollapsed] = useState(false);
  const [ibtTestConditionsCollapsed, setIbtTestConditionsCollapsed] = useState(false);
  const [gbtConditionsCollapsed, setGbtConditionsCollapsed] = useState(false);
  const [obtConditionsCollapsed, setObtConditionsCollapsed] = useState(false);
  const [exitAllCollapsed, setExitAllCollapsed] = useState(true);
  const [voiceCommandEnabled, setVoiceCommandEnabled] = useState(true);
  const [voiceCommandMessage, setVoiceCommandMessage] = useState(null);
  const voiceCommandMessageTimeoutRef = useRef(null);
  const pnlListenIntervalRef = useRef(null);
  const voiceSubscriptionsRef = useRef([]);
  const voiceEmitterRef = useRef(null);
  const voiceRetryTimeoutRef = useRef(null);
  const positionsRef = useRef(null);
  const holdingsRef = useRef(null);
  const [holdings, setHoldings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastDataUpdatedAt, setLastDataUpdatedAt] = useState(null);
  const [toastMessage, setToastMessage] = useState(null);
  const toastTimeoutRef = useRef(null);
  const [menu, setMenu] = useState('PNL');
  const [activeTab, setActiveTab] = useState('Home'); // 'Home' | 'Trade' | 'Markets' | 'More'
  const [themeKey, setThemeKey] = useState('default');
  const indicesIntervalRef = useRef(null);
  const portfolioIntervalRef = useRef(null);
  const demoIndicesRef = useRef({ nifty: 24520.5, sensex: 72150.2, giftNifty: 24680.0 });
  const nifty50ClosureRef = useRef(null);
  const sensexClosureRef = useRef(null);
  const indicesLtpRef = useRef(null);
  const suggestedTradeIndexRef = useRef('NIFTY');
  const SUGGESTED_TRADES_INTERVAL_MS = 5 * 60 * 1000;
  const niftyIndiciesLotRef = useRef(null);
  const niftyIndiciesTargetRef = useRef(null);
  const niftyIndiciesStopLossRef = useRef(null);

  // Exit all when criteria met (on PNL page)
  const [exitAllProfitTarget, setExitAllProfitTarget] = useState('');
  const [exitAllLossTarget, setExitAllLossTarget] = useState('');
  const [watchingExitAll, setWatchingExitAll] = useState(false);
  const [exitAllStatus, setExitAllStatus] = useState('Idle');
  const [exitAllTotalPnl, setExitAllTotalPnl] = useState(null);
  const [exitingAll, setExitingAll] = useState(false);
  const exitAllPollRef = useRef(null);
  const EXIT_ALL_POLL_MS = 8000;

  // IBT
  const [ibtAddedInstruments, setIbtAddedInstrumentsState] = useState([]);
  const [ibtAddInput, setIbtAddInput] = useState('');
  const [ibtAddLoading, setIbtAddLoading] = useState(false);
  const [ibtAddError, setIbtAddError] = useState(null);
  const [ibtSelectedInstrument, setIbtSelectedInstrument] = useState(null);
  const [ibtLot, setIbtLot] = useState('0');
  const [ibtTarget, setIbtTarget] = useState('');
  const [ibtStopLoss, setIbtStopLoss] = useState('');
  const [ibtBuyOperator, setIbtBuyOperator] = useState('<=');
  const [ibtBuyValue, setIbtBuyValue] = useState('');
  const [ibtSellOperator, setIbtSellOperator] = useState('>=');
  const [ibtSellValue, setIbtSellValue] = useState('');
  const [ibtSellOperator2, setIbtSellOperator2] = useState('<=');
  const [ibtSellValue2, setIbtSellValue2] = useState('');
  const [ibtLtp, setIbtLtp] = useState(null);
  const [ibtOhlc, setIbtOhlc] = useState(null);
  const [ibtPhase, setIbtPhase] = useState('idle'); // 'idle'|'watching'|'eandw'|'exited'
  const [ibtBoughtPrice, setIbtBoughtPrice] = useState(null);
  const [ibtSoldPrice, setIbtSoldPrice] = useState(null);
  const [ibtPointsCaptured, setIbtPointsCaptured] = useState(null);
  const [ibtBuyTriggerReason, setIbtBuyTriggerReason] = useState(null);
  const [ibtSellTriggerReason, setIbtSellTriggerReason] = useState(null);
  const [ibtNiftyAtBuy, setIbtNiftyAtBuy] = useState(null);
  const [ibtStatus, setIbtStatus] = useState('');
  const ibtLtpRef = useRef(null);
  const ibtPollRef = useRef(null);
  const IBT_POLL_MS = 3000;
  const IBT_MAX_LOTS = 27;

  // IBT-test (separate from IBT, simulated)
  const [ibtTestAddedInstruments, setIbtTestAddedInstrumentsState] = useState([]);
  const [ibtTestAddInput, setIbtTestAddInput] = useState('');
  const [ibtTestAddLoading, setIbtTestAddLoading] = useState(false);
  const [ibtTestAddError, setIbtTestAddError] = useState(null);
  const [ibtTestSelectedInstrument, setIbtTestSelectedInstrument] = useState(null);
  const [ibtTestLot, setIbtTestLot] = useState('0');
  const [ibtTestTarget, setIbtTestTarget] = useState('');
  const [ibtTestStopLoss, setIbtTestStopLoss] = useState('');
  const [ibtTestBuyOperator, setIbtTestBuyOperator] = useState('<=');
  const [ibtTestBuyValue, setIbtTestBuyValue] = useState('');
  const [ibtTestSellOperator, setIbtTestSellOperator] = useState('>=');
  const [ibtTestSellValue, setIbtTestSellValue] = useState('');
  const [ibtTestSellOperator2, setIbtTestSellOperator2] = useState('<=');
  const [ibtTestSellValue2, setIbtTestSellValue2] = useState('');
  const [, setIbtTestSellNiftyDelta] = useState(''); // kept for backwards compat (no UI)
  const [ibtTestLtp, setIbtTestLtp] = useState(null);
  const [ibtTestOhlc, setIbtTestOhlc] = useState(null);
  const [ibtTestPhase, setIbtTestPhase] = useState('idle');
  const [ibtTestBoughtPrice, setIbtTestBoughtPrice] = useState(null);
  const [ibtTestSoldPrice, setIbtTestSoldPrice] = useState(null);
  const [ibtTestPointsCaptured, setIbtTestPointsCaptured] = useState(null);
  const [ibtTestBuyTriggerReason, setIbtTestBuyTriggerReason] = useState(null);
  const [ibtTestSellTriggerReason, setIbtTestSellTriggerReason] = useState(null);
  const [ibtTestNiftyAtBuy, setIbtTestNiftyAtBuy] = useState(null);
  const [ibtTestStatus, setIbtTestStatus] = useState('');
  const [ibtTestNifty, setIbtTestNifty] = useState(25600);
  const ibtTestNiftyRef = useRef(25600);
  const ibtTestBaseLtpRef = useRef(null);
  const ibtTestBaseNiftyRef = useRef(null);
  const ibtTestLtpRef = useRef(null);
  const ibtTestPollRef = useRef(null);
  const IBT_TEST_NIFTY_MIN = 25400;
  const IBT_TEST_NIFTY_MAX = 25800;

  // GBT (clone of IBT)
  const [gbtAddedInstruments, setGbtAddedInstrumentsState] = useState([]);
  const [gbtAddInput, setGbtAddInput] = useState('');
  const [gbtAddLoading, setGbtAddLoading] = useState(false);
  const [gbtAddError, setGbtAddError] = useState(null);
  const [gbtSelectedInstrument, setGbtSelectedInstrument] = useState(null);
  const [gbtLot, setGbtLot] = useState('0');
  const [gbtTarget, setGbtTarget] = useState('');
  const [gbtStopLoss, setGbtStopLoss] = useState('');
  const [gbtBuyOperator, setGbtBuyOperator] = useState('<=');
  const [gbtBuyValue, setGbtBuyValue] = useState('');
  const [gbtSellOperator, setGbtSellOperator] = useState('>=');
  const [gbtSellValue, setGbtSellValue] = useState('');
  const [gbtLtp, setGbtLtp] = useState(null);
  const [gbtOhlc, setGbtOhlc] = useState(null);
  const [gbtPhase, setGbtPhase] = useState('idle');
  const [gbtBoughtPrice, setGbtBoughtPrice] = useState(null);
  const [gbtSoldPrice, setGbtSoldPrice] = useState(null);
  const [gbtPointsCaptured, setGbtPointsCaptured] = useState(null);
  const [gbtBuyTriggerReason, setGbtBuyTriggerReason] = useState(null);
  const [gbtSellTriggerReason, setGbtSellTriggerReason] = useState(null);
  const [gbtNiftyAtBuy, setGbtNiftyAtBuy] = useState(null);
  const [gbtStatus, setGbtStatus] = useState('');
  const gbtPollRef = useRef(null);
  const gbtLtpRef = useRef(null);
  const OBT_POLL_MS = 3000;
  const OBT_MAX_LOTS = 27;

  // OBT (option-based: conditions on option LTP)
  const [obtAddedInstruments, setObtAddedInstrumentsState] = useState([]);
  const [obtAddInput, setObtAddInput] = useState('');
  const [obtAddLoading, setObtAddLoading] = useState(false);
  const [obtAddError, setObtAddError] = useState(null);
  const [obtSelectedInstrument, setObtSelectedInstrument] = useState(null);
  const [obtLot, setObtLot] = useState('0');
  const [obtTarget, setObtTarget] = useState('');
  const [obtStopLoss, setObtStopLoss] = useState('');
  const [obtBuyOperator, setObtBuyOperator] = useState('<=');
  const [obtBuyValue, setObtBuyValue] = useState('');
  const [obtSellOperator, setObtSellOperator] = useState('>=');
  const [obtSellValue, setObtSellValue] = useState('');
  const [obtSellOperator2, setObtSellOperator2] = useState('<=');
  const [obtSellValue2, setObtSellValue2] = useState('');
  const [obtLtp, setObtLtp] = useState(null);
  const [obtOhlc, setObtOhlc] = useState(null);
  const [obtPhase, setObtPhase] = useState('idle');
  const [obtBoughtPrice, setObtBoughtPrice] = useState(null);
  const [obtSoldPrice, setObtSoldPrice] = useState(null);
  const [obtPointsCaptured, setObtPointsCaptured] = useState(null);
  const [obtBuyTriggerReason, setObtBuyTriggerReason] = useState(null);
  const [obtSellTriggerReason, setObtSellTriggerReason] = useState(null);
  const [obtStatus, setObtStatus] = useState('');
  const [obtIndexUnderlying, setObtIndexUnderlying] = useState('NIFTY'); // 'NIFTY' | 'SENSEX'
  const [obtCePeFilter, setObtCePeFilter] = useState('all'); // 'all' | 'CE' | 'PE'
  const [obtInstrumentsLtp, setObtInstrumentsLtp] = useState({}); // { [instrumentKey]: { last_price } }
  const obtLtpRef = useRef(null);
  const obtPollRef = useRef(null);

  // LBT (same as OBT)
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
  const LBT_TEST_INSTRUMENT_MIN = 150;
  const LBT_TEST_INSTRUMENT_MAX = 800;
  const [lbtUseTestInstrument, setLbtUseTestInstrument] = useState(false);
  const [lbtUseGiftNiftyForTest, setLbtUseGiftNiftyForTest] = useState(false);
  const [lbtTestInstrumentPrice, setLbtTestInstrumentPrice] = useState(400);
  const lbtTestPriceRef = useRef(400);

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

  const tradeSwipeRef = useRef(null);
  const swipeMenuIdxRef = useRef(0);
  const swipeMenusRef = useRef([]);
  const GBT_POLL_MS = 3000;
  const GBT_MAX_LOTS = 27;

  const BOTTOM_TABS = [
    { key: 'Home', label: 'Home', menu: 'PNL' },
    { key: 'Trade', label: 'Trade', subMenus: [{ key: 'IBT', label: 'IBT' }, { key: 'IBTTest', label: 'IBT-test' }, { key: 'GBT', label: 'GBT' }, { key: 'OBT', label: 'OBT' }, { key: 'LBT', label: 'LBT' }, { key: 'RBT', label: 'RBT' }] },
    { key: 'Markets', label: 'Markets', subMenus: [{ key: 'Indicies', label: 'Indicies' }, { key: 'NiftyIndicies', label: 'Nifty' }, { key: 'MarketNews', label: 'News' }] },
    { key: 'More', label: 'More', subMenus: [{ key: 'Profile', label: 'Profile' }, { key: 'VoiceTrade', label: 'Voice' }, { key: 'AutoTrade', label: 'Auto' }, { key: 'Theme', label: 'Theme' }, { key: 'ClearData', label: 'Clear data' }] },
  ];

  /** Real-time: refresh only indices (and index options) LTP. Runs on an interval when session is real. */
  const refreshIndicesLtp = async () => {
    const s = session || (await getSession());
    if (!s?.access_token || s.demo) return;
    try {
      const [indicesRes, optionsRes] = await Promise.all([
        getQuoteLtp(s.access_token, [INDEX_KEYS.NIFTY, INDEX_KEYS.SENSEX, INDEX_KEYS.GIFT_NIFTY]),
        getQuoteLtp(s.access_token, getIndexOptionInstrumentKeys()),
      ]);
      if (indicesRes) {
        const merged = { ...(indicesLtpRef.current || {}), ...indicesRes };
        if (!merged[INDEX_KEYS.SENSEX]) {
          try {
            const sensexRes = await getQuoteLtp(s.access_token, [INDEX_KEYS.SENSEX]);
            if (sensexRes?.[INDEX_KEYS.SENSEX]) Object.assign(merged, sensexRes);
          } catch (_) {}
        }
        setIndicesLtp(merged);
      }
      if (optionsRes) setIndexOptionsLtp(optionsRes);
    } catch (_) {}
  };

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
        setProfile({
          user_name: s.user_name || 'Demo User',
          email: s.email || 'demo@example.com',
          user_id: s.user_id || 'DEMO0000',
          broker: 'ZERODHA',
          exchanges: ['NSE', 'BSE', 'NFO', 'MCX', 'CDS', 'MF'],
          products: ['CNC', 'NRML', 'MIS'],
          order_types: ['MARKET', 'LIMIT', 'SL', 'SL-M'],
        });
        setMargins({
          equity: {
            enabled: true,
            net: 100000,
            available: { live_balance: 98500, cash: 100000, opening_balance: 100000 },
            utilised: { debits: 1500, span: 0, exposure: 0 },
          },
          commodity: {
            enabled: true,
            net: 50000,
            available: { live_balance: 50000 },
            utilised: { debits: 0 },
          },
        });
        setIndicesLtp({
          [INDEX_KEYS.NIFTY]: { last_price: 24520.5 },
          [INDEX_KEYS.SENSEX]: { last_price: 72150.2 },
          [INDEX_KEYS.GIFT_NIFTY]: { last_price: 24680.0 },
        });
        setGiftNiftySuggestion({
          bias: 'Bullish',
          message: "GIFT NIFTY above day's open (demo). Nifty 50 may open with positive bias.",
          pctChange: 0.32,
        });
        setNifty50ClosureSuggestion({
          bias: 'Bullish',
          message: "Nifty 50 is above today's open (demo). Consider bullish (CE) strategies.",
          pctChange: 0.25,
          open: 24480,
          last: 24520.5,
        });
        setSensexClosureSuggestion({
          bias: 'Bullish',
          message: "SENSEX is above today's open (demo). Consider bullish (CE) strategies.",
          pctChange: 0.22,
          open: 72000,
          last: 72150.2,
        });
        const optKeys = getIndexOptionInstrumentKeys();
        const mockOpt = {};
        optKeys.forEach((k) => { mockOpt[k] = { last_price: Math.round(80 + Math.random() * 200) }; });
        setIndexOptionsLtp(mockOpt);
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
        const [profileRes, marginsRes, indicesRes, optionsRes, giftOhlcRes, niftyOhlcRes, sensexOhlcRes, positionsRes, holdingsRes] = await Promise.all([
          kiteGet('/user/profile', s.access_token),
          kiteGet('/user/margins', s.access_token).catch(() => null),
          getQuoteLtp(s.access_token, [INDEX_KEYS.NIFTY, INDEX_KEYS.SENSEX, INDEX_KEYS.GIFT_NIFTY]).catch(() => null),
          getQuoteLtp(s.access_token, getIndexOptionInstrumentKeys()).catch(() => null),
          getQuoteOhlc(s.access_token, [INDEX_KEYS.GIFT_NIFTY]).catch(() => null),
          getQuoteOhlc(s.access_token, [INDEX_KEYS.NIFTY]).catch(() => null),
          getQuoteOhlc(s.access_token, [INDEX_KEYS.SENSEX]).catch(() => null),
          kiteGet('/portfolio/positions', s.access_token).catch(() => null),
          kiteGet('/portfolio/holdings', s.access_token).catch(() => null),
        ]);
        setProfile(profileRes);
        setMargins(marginsRes);
        setIndicesLtp(indicesRes || null);
        setIndexOptionsLtp(optionsRes || null);
        setGiftNiftySuggestion(giftOhlcRes ? getGiftNiftySuggestion(giftOhlcRes) : null);
        setNifty50ClosureSuggestion(niftyOhlcRes ? getNifty50ClosureSuggestion(niftyOhlcRes) : null);
        setSensexClosureSuggestion(sensexOhlcRes ? getSensexClosureSuggestion(sensexOhlcRes) : null);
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

  /** Load suggested trades from cache on mount. */
  useEffect(() => {
    getSuggestedTrades().then(setSuggestedTrades);
  }, []);

  nifty50ClosureRef.current = nifty50ClosureSuggestion;
  sensexClosureRef.current = sensexClosureSuggestion;
  indicesLtpRef.current = indicesLtp;
  suggestedTradeIndexRef.current = suggestedTradeIndex;

  /** Add one suggested trade (Nifty 50 or SENSEX closure). Single strike only. Called on interval and once after delay. */
  const addSuggestedTrade = useCallback(async () => {
    const s = session || (await getSession());
    if (!s?.access_token) return;
    const indexKey = suggestedTradeIndexRef.current;
    const indexOhlcKey = indexKey === 'SENSEX' ? INDEX_KEYS.SENSEX : INDEX_KEYS.NIFTY;
    const indexLtpKey = indexOhlcKey;
    let suggestion;
    let indexLtp;
    if (s.demo) {
      suggestion = indexKey === 'SENSEX' ? sensexClosureRef.current : nifty50ClosureRef.current;
      indexLtp = indicesLtpRef.current?.[indexLtpKey]?.last_price ?? suggestion?.last;
    } else {
      try {
        const ohlcRes = await getQuoteOhlc(s.access_token, [indexOhlcKey]);
        suggestion = indexKey === 'SENSEX' ? getSensexClosureSuggestion(ohlcRes) : getNifty50ClosureSuggestion(ohlcRes);
        const data = ohlcRes?.[indexOhlcKey];
        indexLtp = suggestion?.last ?? data?.last_price;
      } catch {
        return;
      }
    }
    if (!suggestion || indexLtp == null) return;
    const singleStrike = getSuggestedSingleStrike(indexKey, suggestion.bias, indexLtp);
    if (!singleStrike) return;
    const entry = {
      id: Date.now(),
      createdAt: new Date().toISOString(),
      indexKey,
      bias: suggestion.bias,
      message: suggestion.message,
      pctChange: suggestion.pctChange,
      open: suggestion.open,
      last: suggestion.last ?? indexLtp,
      suggestedStrikes: [singleStrike],
    };
    setSuggestedTrades((prev) => {
      const next = [entry, ...prev];
      saveSuggestedTrades(next);
      return next;
    });
  }, [session]);

  /** Place buy order for a suggested trade (single strike). Uses lotToTrade for quantity. */
  const handleBuySuggestedTrade = useCallback(async (t) => {
    const s = session || (await getSession());
    if (!s?.access_token || s.demo) {
      Alert.alert('Demo mode', 'Orders are not placed in demo mode.');
      return;
    }
    const strikeInfo = t.suggestedStrikes?.[0];
    if (!strikeInfo) return;
    const indexKey = t.indexKey || 'NIFTY';
    const tradingsymbol = buildOptionSymbol(indexKey, strikeInfo.strike, strikeInfo.type);
    const exchange = getOptionExchange(indexKey);
    const defaultQty = OPTION_LOT_SIZE[indexKey] ?? 25;
    const quantity = Math.max(1, parseInt(lotToTrade, 10) || defaultQty);
    try {
      await placeOrder(s.access_token, {
        tradingsymbol,
        exchange,
        transaction_type: 'BUY',
        order_type: 'MARKET',
        quantity,
        product: 'MIS',
        validity: 'DAY',
      });
      Alert.alert('Order placed', `${strikeInfo.label} – Buy ${quantity} qty (MARKET).`);
    } catch (e) {
      Alert.alert('Order failed', e.message || 'Could not place order');
    }
  }, [session, lotToTrade]);

  /** Suggest trades at 5-minute interval; first suggestion shortly after session is ready. */
  useEffect(() => {
    if (!session?.access_token) return;
    const firstRun = setTimeout(addSuggestedTrade, 2000);
    const interval = setInterval(addSuggestedTrade, SUGGESTED_TRADES_INTERVAL_MS);
    return () => {
      clearTimeout(firstRun);
      clearInterval(interval);
    };
  }, [session?.access_token, session?.demo, addSuggestedTrade]);

  /** Fetch current market price (LTP) for suggested strikes when on Indicies. Refreshes every 10s. */
  useEffect(() => {
    if (menu !== 'Indicies' || !session?.access_token) {
      if (menu !== 'Indicies') setSuggestedStrikeLtps({});
      return;
    }
    const fetchLtps = () => {
      const keys = new Set();
      const indexLtpKey = suggestedTradeIndex === 'SENSEX' ? INDEX_KEYS.SENSEX : INDEX_KEYS.NIFTY;
      const currentSuggestion = suggestedTradeIndex === 'SENSEX' ? sensexClosureSuggestion : nifty50ClosureSuggestion;
      const indexLtp = indicesLtp?.[indexLtpKey]?.last_price ?? currentSuggestion?.last;
      const bias = currentSuggestion?.bias ?? 'Neutral';
      const currentStrike = indexLtp != null ? getSuggestedSingleStrike(suggestedTradeIndex, bias, indexLtp) : null;
      if (currentStrike) keys.add(getOptionInstrumentKey(suggestedTradeIndex, currentStrike.strike, currentStrike.type));
      const filtered = suggestedTrades.filter((t) => (t.indexKey || 'NIFTY') === suggestedTradeIndex);
      filtered.forEach((t) => {
        const s = t.suggestedStrikes?.[0];
        if (s) keys.add(getOptionInstrumentKey(t.indexKey || 'NIFTY', s.strike, s.type));
      });
      return Array.from(keys);
    };
    const keyList = fetchLtps();
    if (keyList.length === 0) {
      setSuggestedStrikeLtps({});
      return;
    }
    let cancelled = false;
    const apply = (res) => {
      if (!cancelled && res) setSuggestedStrikeLtps(res);
    };
    if (session.demo) {
      const mock = {};
      keyList.forEach((k) => { mock[k] = { last_price: Math.round(80 + Math.random() * 120) }; });
      apply(mock);
      const id = setInterval(() => {
        if (cancelled) return;
        const list = fetchLtps();
        if (list.length === 0) return;
        const m = {};
        list.forEach((k) => { m[k] = { last_price: Math.round(80 + Math.random() * 120) }; });
        apply(m);
      }, 10000);
      return () => { cancelled = true; clearInterval(id); };
    }
    getQuoteLtp(session.access_token, keyList).then(apply).catch(() => {});
    const id = setInterval(() => {
      if (cancelled) return;
      const list = fetchLtps();
      if (list.length === 0) return;
      getQuoteLtp(session.access_token, list).then(apply).catch(() => {});
    }, 10000);
    return () => { cancelled = true; clearInterval(id); };
  }, [menu, session?.access_token, session?.demo, suggestedTradeIndex, suggestedTrades, indicesLtp, nifty50ClosureSuggestion, sensexClosureSuggestion]);

  /** Real-time indices: poll every 5s when we have a real session. */
  useEffect(() => {
    if (!session?.access_token || session?.demo) return;
    refreshIndicesLtp();
    indicesIntervalRef.current = setInterval(refreshIndicesLtp, 5000);
    return () => {
      if (indicesIntervalRef.current) clearInterval(indicesIntervalRef.current);
      indicesIntervalRef.current = null;
    };
  }, [session?.access_token, session?.demo]);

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

  /** Demo: simulate real-time index movement every 3s. */
  useEffect(() => {
    if (!session?.demo) return;
    const tick = () => {
      const r = () => (Math.random() - 0.5) * 20;
      demoIndicesRef.current = {
        nifty: Math.max(24000, demoIndicesRef.current.nifty + r()),
        sensex: Math.max(70000, demoIndicesRef.current.sensex + r() * 3),
        giftNifty: Math.max(24100, demoIndicesRef.current.giftNifty + r()),
      };
      setIndicesLtp({
        [INDEX_KEYS.NIFTY]: { last_price: demoIndicesRef.current.nifty },
        [INDEX_KEYS.SENSEX]: { last_price: demoIndicesRef.current.sensex },
        [INDEX_KEYS.GIFT_NIFTY]: { last_price: demoIndicesRef.current.giftNifty },
      });
    };
    const id = setInterval(tick, 3000);
    return () => clearInterval(id);
  }, [session?.demo]);

  /** Load OHLC cache from storage on mount (for Nifty Indicies search list). */
  useEffect(() => {
    getCachedOhlc().then((c) => c && setOhlcCache(c));
  }, []);

  /** Nifty Indicies: fetch quote/ohlc API and cache for search list. Uses NSE:INFY, BSE:SENSEX, NSE:NIFTY 50, etc. */
  useEffect(() => {
    if (menu !== 'NiftyIndicies' || !session?.access_token) return;
    if (session.demo) {
      const keys = getOhlcInstrumentKeys();
      const mock = {};
      keys.forEach((k) => { mock[k] = { last_price: Math.round(100 + Math.random() * 5000), ohlc: { open: 100, high: 200, low: 90, close: 150 } }; });
      setOhlcCache({ timestamp: Date.now(), data: mock });
      return;
    }
    let cancelled = false;
    setOhlcCacheLoading(true);
    getQuoteOhlc(session.access_token, getOhlcInstrumentKeys())
      .then((data) => {
        if (!cancelled && data) {
          setCachedOhlc(data);
          setOhlcCache({ timestamp: Date.now(), data });
        }
      })
      .catch(() => { if (!cancelled) setOhlcCacheLoading(false); })
      .finally(() => { if (!cancelled) setOhlcCacheLoading(false); });
    return () => { cancelled = true; };
  }, [menu, session?.access_token, session?.demo]);

  /** Nifty Indicies: load user-added instruments and watched positions from storage. */
  useEffect(() => {
    if (menu !== 'NiftyIndicies') return;
    getAddedInstruments().then((list) => setAddedInstrumentsState(Array.isArray(list) ? list : []));
    getNiftyWatchedPositions().then((obj) => {
      setNiftyIndiciesWatchedPositions(typeof obj === 'object' && obj ? obj : {});
    });
  }, [menu]);

  /** Market news: fetch when menu is Market news. */
  useEffect(() => {
    if (menu !== 'MarketNews') return;
    let cancelled = false;
    setMarketNewsError(null);
    setMarketNewsLoading(true);
    fetchMarketNews()
      .then((list) => { if (!cancelled) setMarketNews(Array.isArray(list) ? list : []); })
      .catch((e) => { if (!cancelled) setMarketNewsError(e.message || 'Failed to load news'); setMarketNews([]); })
      .finally(() => { if (!cancelled) setMarketNewsLoading(false); });
    return () => { cancelled = true; };
  }, [menu]);

  /** Nifty Indicies: fetch LTP for selected instrument (quote/ltp API). */
  useEffect(() => {
    if (menu !== 'NiftyIndicies' || !selectedInstrumentKey || !session?.access_token) {
      if (menu !== 'NiftyIndicies' || !selectedInstrumentKey) setNiftyIndiciesLtp(null);
      return;
    }
    let cancelled = false;
    if (session.demo) {
      const mock = Math.round(100 + Math.random() * 5000);
      if (!cancelled) setNiftyIndiciesLtp({ [selectedInstrumentKey]: { last_price: mock } });
      const id = setInterval(() => {
        if (cancelled) return;
        setNiftyIndiciesLtp({ [selectedInstrumentKey]: { last_price: Math.round(100 + Math.random() * 5000) } });
      }, 5000);
      return () => { cancelled = true; clearInterval(id); };
    }
    const fetchLtp = () => {
      getQuoteLtp(session.access_token, [selectedInstrumentKey])
        .then((res) => { if (!cancelled && res) setNiftyIndiciesLtp(res); })
        .catch(() => { if (!cancelled) setNiftyIndiciesLtp(null); });
    };
    fetchLtp();
    const id = setInterval(fetchLtp, 5000);
    return () => { cancelled = true; clearInterval(id); };
  }, [menu, session?.access_token, session?.demo, selectedInstrumentKey]);

  /** Nifty Indicies: fetch OHLC for selected instrument (for price details). */
  useEffect(() => {
    if (menu !== 'NiftyIndicies' || !selectedInstrumentKey || !session?.access_token || session.demo) {
      if (menu !== 'NiftyIndicies' || !selectedInstrumentKey) setNiftyIndiciesOhlc(null);
      return;
    }
    let cancelled = false;
    getQuoteOhlc(session.access_token, [selectedInstrumentKey])
      .then((data) => {
        if (!cancelled && data?.[selectedInstrumentKey]) setNiftyIndiciesOhlc({ [selectedInstrumentKey]: data[selectedInstrumentKey] });
      })
      .catch(() => { if (!cancelled) setNiftyIndiciesOhlc(null); });
    return () => { cancelled = true; };
  }, [menu, session?.access_token, session?.demo, selectedInstrumentKey]);

  niftyIndiciesWatchedPositionsRef.current = niftyIndiciesWatchedPositions;

  /** Nifty Indicies: poll LTP for watched positions and auto-sell when target or stop-loss hit. */
  useEffect(() => {
    const watched = niftyIndiciesWatchedPositionsRef.current;
    const keys = Object.keys(watched);
    if (keys.length === 0 || !session?.access_token || session.demo) return;
    let cancelled = false;
    const check = async () => {
      if (cancelled) return;
      const current = niftyIndiciesWatchedPositionsRef.current;
      const toCheck = Object.keys(current);
      if (toCheck.length === 0) return;
      try {
        const ltpRes = await getQuoteLtp(session.access_token, toCheck);
        if (!ltpRes || cancelled) return;
        for (const key of toCheck) {
          const entry = current[key];
          if (!entry) continue;
          const { boughtPrice, target, stopLoss, quantity } = entry;
          const ltp = Number(ltpRes[key]?.last_price);
          if (ltp != null && !isNaN(ltp)) {
            const hitTarget = target > 0 && ltp >= boughtPrice + target;
            const hitStopLoss = stopLoss > 0 && ltp < boughtPrice - stopLoss;
            if (hitTarget || hitStopLoss) {
              const parsed = parseInstrumentKey(key);
              if (!parsed) continue;
              const next = { ...current };
              delete next[key];
              niftyIndiciesWatchedPositionsRef.current = next;
              setNiftyIndiciesWatchedPositions(next);
              await setNiftyWatchedPositions(next);
              try {
                await placeOrder(session.access_token, {
                  tradingsymbol: parsed.tradingsymbol,
                  exchange: parsed.exchange,
                  transaction_type: 'SELL',
                  order_type: 'MARKET',
                  quantity,
                  product: 'MIS',
                  validity: 'DAY',
                });
                Alert.alert('Auto-sell', `${parsed.tradingsymbol} – Sold ${quantity} qty. ${hitTarget ? 'Target reached.' : 'Stop loss triggered.'}`);
              } catch (e) {
                Alert.alert('Auto-sell failed', e.message || 'Could not place sell order');
              }
              return;
            }
          }
        }
      } catch (_) {}
    };
    check();
    const id = setInterval(check, 6000);
    return () => { cancelled = true; clearInterval(id); };
  }, [menu, session?.access_token, session?.demo, niftyIndiciesWatchedPositions]);

  const handleNiftyIndiciesBuy = useCallback(async () => {
    const s = session || (await getSession());
    if (!s?.access_token || s.demo) {
      Alert.alert('Demo mode', 'Orders are not placed in demo mode.');
      return;
    }
    const parsed = parseInstrumentKey(selectedInstrumentKey);
    if (!parsed) {
      Alert.alert('Error', 'Invalid instrument.');
      return;
    }
    const qty = Math.max(1, parseInt(niftyIndiciesLot, 10) || 1);
    const target = Number(niftyIndiciesProfitTarget) || 0;
    const stopLoss = Number(niftyIndiciesLossTarget) || 0;
    const boughtPrice = niftyIndiciesLtp?.[selectedInstrumentKey]?.last_price != null
      ? Number(niftyIndiciesLtp[selectedInstrumentKey].last_price)
      : null;
    setNiftyIndiciesBuying(true);
    try {
      await placeOrder(s.access_token, {
        tradingsymbol: parsed.tradingsymbol,
        exchange: parsed.exchange,
        transaction_type: 'BUY',
        order_type: 'MARKET',
        quantity: qty,
        product: 'MIS',
        validity: 'DAY',
      });
      if ((target > 0 || stopLoss > 0) && boughtPrice != null) {
        const next = { ...niftyIndiciesWatchedPositions, [selectedInstrumentKey]: { boughtPrice, target, stopLoss, quantity: qty } };
        setNiftyIndiciesWatchedPositions(next);
        await setNiftyWatchedPositions(next);
      }
      load(true);
      Alert.alert('Order placed', `${parsed.tradingsymbol} – Buy ${qty} qty (MARKET).${(target > 0 || stopLoss > 0) ? ' Watching target/stop-loss.' : ''}`);
    } catch (e) {
      Alert.alert('Order failed', e.message || 'Could not place order');
    } finally {
      setNiftyIndiciesBuying(false);
    }
  }, [session, selectedInstrumentKey, niftyIndiciesLot, niftyIndiciesProfitTarget, niftyIndiciesLossTarget, niftyIndiciesLtp, niftyIndiciesWatchedPositions]);

  const handleNiftyIndiciesSell = useCallback(async () => {
    const s = session || (await getSession());
    if (!s?.access_token || s.demo) {
      Alert.alert('Demo mode', 'Orders are not placed in demo mode.');
      return;
    }
    const parsed = parseInstrumentKey(selectedInstrumentKey);
    if (!parsed) {
      Alert.alert('Error', 'Invalid instrument.');
      return;
    }
    const qty = Math.max(1, parseInt(niftyIndiciesLot, 10) || 1);
    setNiftyIndiciesSelling(true);
    try {
      await placeOrder(s.access_token, {
        tradingsymbol: parsed.tradingsymbol,
        exchange: parsed.exchange,
        transaction_type: 'SELL',
        order_type: 'MARKET',
        quantity: qty,
        product: 'MIS',
        validity: 'DAY',
      });
      Alert.alert('Order placed', `${parsed.tradingsymbol} – Sell ${qty} qty (MARKET).`);
    } catch (e) {
      Alert.alert('Order failed', e.message || 'Could not place order');
    } finally {
      setNiftyIndiciesSelling(false);
    }
  }, [session, selectedInstrumentKey, niftyIndiciesLot]);

  const handleAddOption = useCallback(async () => {
    const raw = addOptionInput.trim();
    if (!raw) {
      setAddOptionError('Enter a symbol (e.g. NFO:NIFTY24FEB25800CE or NIFTY24FEB25800CE)');
      return;
    }
    const key = raw.includes(':') ? raw : `NFO:${raw}`;
    if (addedInstruments.some((i) => i.key === key)) {
      setAddOptionError('Already added');
      return;
    }
    const s = session || (await getSession());
    if (!s?.access_token || s.demo) {
      setAddOptionError('Login required to fetch instrument');
      return;
    }
    setAddOptionError(null);
    setAddOptionLoading(true);
    try {
      const [ltpRes, ohlcRes] = await Promise.all([
        getQuoteLtp(s.access_token, [key]),
        getQuoteOhlc(s.access_token, [key]),
      ]);
      if (!ltpRes?.[key]) throw new Error('Instrument not found');
      const name = key.split(':')[1] || key;
      const next = [...addedInstruments, { key, name }];
      setAddedInstrumentsState(next);
      await setAddedInstruments(next);
      setAddOptionInput('');
      if (ohlcRes?.[key]) setNiftyIndiciesOhlc({ [key]: ohlcRes[key] });
      setSelectedInstrumentKey(key);
      if (ltpRes?.[key]) setNiftyIndiciesLtp(ltpRes);
    } catch (e) {
      setAddOptionError(e.message || 'Fetch failed – check symbol (e.g. NFO:NIFTY24FEB25800CE)');
    } finally {
      setAddOptionLoading(false);
    }
  }, [addOptionInput, addedInstruments, session]);

  const handleRemoveAddedInstrument = useCallback(async (instrumentKey) => {
    const next = addedInstruments.filter((i) => i.key !== instrumentKey);
    setAddedInstrumentsState(next);
    await setAddedInstruments(next);
    if (selectedInstrumentKey === instrumentKey) {
      setSelectedInstrumentKey(null);
    }
  }, [addedInstruments, selectedInstrumentKey]);

  const getOptionSensitivity = useCallback((tradingsymbol) => {
    if (!tradingsymbol) return 0.4;
    return (tradingsymbol.endsWith('CE') ? 0.4 : -0.4);
  }, []);

  const handleIbtTestAddTestInstrument = useCallback(async () => {
    const key = 'NFO:NIFTY24FEB25800CE';
    if (ibtTestAddedInstruments.some((i) => i.key === key)) {
      setIbtTestAddError('Test instrument already added');
      return;
    }
    const name = key.split(':')[1] || key;
    const next = [...ibtTestAddedInstruments, { key, name }];
    setIbtTestAddedInstrumentsState(next);
    await setIbtTestAddedInstruments(next);
    setIbtTestAddError(null);
    setIbtTestSelectedInstrument(key);
    const niftyLtp = ibtTestNiftyRef.current ?? 25600;
    const baseLtp = niftyLtp + 80;
    ibtTestBaseLtpRef.current = baseLtp;
    ibtTestBaseNiftyRef.current = niftyLtp;
    setIbtTestLtp(baseLtp);
    setIbtTestOhlc({ last_price: baseLtp, ohlc: { open: 70, high: 95, low: 65, close: 85 } });
  }, [ibtTestAddedInstruments]);

  const handleIbtTestAddOption = useCallback(async () => {
    const raw = ibtTestAddInput.trim();
    if (!raw) {
      setIbtTestAddError('Enter a symbol (e.g. NFO:NIFTY24FEB25800CE or NIFTY24FEB25800CE)');
      return;
    }
    const key = raw.includes(':') ? raw : `NFO:${raw}`;
    if (ibtTestAddedInstruments.some((i) => i.key === key)) {
      setIbtTestAddError('Already added');
      return;
    }
    const s = session || (await getSession());
    if (!s?.access_token || s.demo) {
      setIbtTestAddError('Login required. Use "Add test instrument" for simulated testing.');
      return;
    }
    setIbtTestAddError(null);
    setIbtTestAddLoading(true);
    try {
      const [ltpRes, ohlcRes] = await Promise.all([
        getQuoteLtp(s.access_token, [key]),
        getQuoteOhlc(s.access_token, [key]),
      ]);
      if (!ltpRes?.[key]) throw new Error('Instrument not found');
      const name = key.split(':')[1] || key;
      const next = [...ibtTestAddedInstruments, { key, name }];
      setIbtTestAddedInstrumentsState(next);
      await setIbtTestAddedInstruments(next);
      setIbtTestAddInput('');
      if (ohlcRes?.[key]) setIbtTestOhlc(ohlcRes[key]);
      setIbtTestSelectedInstrument(key);
      const ltp = ltpRes?.[key]?.last_price ?? ohlcRes?.[key]?.last_price;
      if (ltp != null) setIbtTestLtp(ltp);
      ibtTestBaseLtpRef.current = ltp;
      ibtTestBaseNiftyRef.current = ibtTestNiftyRef.current;
    } catch (e) {
      setIbtTestAddError(e.message || 'Fetch failed – check symbol');
    } finally {
      setIbtTestAddLoading(false);
    }
  }, [ibtTestAddInput, ibtTestAddedInstruments, session]);

  const handleIbtTestRemoveInstrument = useCallback(async (instrumentKey) => {
    const next = ibtTestAddedInstruments.filter((i) => i.key !== instrumentKey);
    setIbtTestAddedInstrumentsState(next);
    await setIbtTestAddedInstruments(next);
    if (ibtTestSelectedInstrument === instrumentKey) {
      setIbtTestSelectedInstrument(null);
      setIbtTestLtp(null);
      setIbtTestOhlc(null);
      ibtTestBaseLtpRef.current = null;
      ibtTestBaseNiftyRef.current = null;
    }
  }, [ibtTestAddedInstruments, ibtTestSelectedInstrument]);

  const handleIbtAddOption = useCallback(async () => {
    const raw = ibtAddInput.trim();
    if (!raw) {
      setIbtAddError('Enter a symbol (e.g. NFO:NIFTY24FEB25800CE or NIFTY24FEB25800CE)');
      return;
    }
    const key = raw.includes(':') ? raw : `NFO:${raw}`;
    if (ibtAddedInstruments.some((i) => i.key === key)) {
      setIbtAddError('Already added');
      return;
    }
    const s = session || (await getSession());
    if (!s?.access_token || s.demo) {
      setIbtAddError('Login required. Use "Add test instrument" in demo.');
      return;
    }
    setIbtAddError(null);
    setIbtAddLoading(true);
    try {
      const [ltpRes, ohlcRes] = await Promise.all([
        getQuoteLtp(s.access_token, [key]),
        getQuoteOhlc(s.access_token, [key]),
      ]);
      if (!ltpRes?.[key]) throw new Error('Instrument not found');
      const name = key.split(':')[1] || key;
      const next = [...ibtAddedInstruments, { key, name }];
      setIbtAddedInstrumentsState(next);
      await setIbtAddedInstruments(next);
      setIbtAddInput('');
      if (ohlcRes?.[key]) setIbtOhlc(ohlcRes[key]);
      setIbtSelectedInstrument(key);
      const ltp = ltpRes?.[key]?.last_price ?? ohlcRes?.[key]?.last_price;
      if (ltp != null) setIbtLtp(ltp);
    } catch (e) {
      setIbtAddError(e.message || 'Fetch failed – check symbol (e.g. NFO:NIFTY24FEB25800CE)');
    } finally {
      setIbtAddLoading(false);
    }
  }, [ibtAddInput, ibtAddedInstruments, session]);

  const handleIbtRemoveInstrument = useCallback(async (instrumentKey) => {
    const next = ibtAddedInstruments.filter((i) => i.key !== instrumentKey);
    setIbtAddedInstrumentsState(next);
    await setIbtAddedInstruments(next);
    if (ibtSelectedInstrument === instrumentKey) {
      setIbtSelectedInstrument(null);
      setIbtLtp(null);
      setIbtOhlc(null);
    }
  }, [ibtAddedInstruments, ibtSelectedInstrument]);

  const ibtConditionPoll = useCallback(async () => {
    if (menu !== 'IBT') return;
    const s = session || (await getSession());
    if (!s?.access_token || s?.demo || !ibtSelectedInstrument) return;
    if (ibtPhase !== 'watching' && ibtPhase !== 'eandw') return;
    const niftyLtp = indicesLtpRef.current?.[INDEX_KEYS.NIFTY]?.last_price ?? null;
    if (niftyLtp == null) return;
    const instrumentLtp = ibtLtpRef.current;
    if (instrumentLtp == null) return;
    const buyVal = ibtBuyValue.trim() ? Number(ibtBuyValue) : null;
    const sellVal = ibtSellValue.trim() ? Number(ibtSellValue) : null;
    const parsed = parseInstrumentKey(ibtSelectedInstrument);
    if (!parsed) return;
    const lot = parseInt(ibtLot, 10) || 0;
    if (lot < 1) return;
    const targetVal = ibtTarget.trim() ? Number(ibtTarget) : null;
    const slVal = ibtStopLoss.trim() ? Number(ibtStopLoss) : null;
    const sym = parsed.tradingsymbol || '';
    const lotSize = sym.startsWith('BANKNIFTY') ? (OPTION_LOT_SIZE.BANKNIFTY ?? 15) : sym.startsWith('SENSEX') ? (OPTION_LOT_SIZE.SENSEX ?? 10) : (OPTION_LOT_SIZE.NIFTY ?? 25);
    const totalQty = lot * lotSize;

    const placeSplitOrders = async (txType) => {
      let remaining = lot;
      while (remaining > 0) {
        const chunk = Math.min(remaining, IBT_MAX_LOTS);
        const qty = chunk * lotSize;
        await placeOrder(s.access_token, { tradingsymbol: parsed.tradingsymbol, exchange: parsed.exchange || 'NFO', transaction_type: txType, order_type: 'MARKET', quantity: qty, product: 'MIS', validity: 'DAY' });
        remaining -= chunk;
      }
    };

    if (ibtPhase === 'watching') {
      const buyMet = buyVal != null && (ibtBuyOperator === '<=' ? niftyLtp <= buyVal : niftyLtp >= buyVal);
      if (buyMet) {
        if (!isNseMarketOpen()) {
          setIbtStatus('Market is closed. Trading hours: 9:15–15:30 IST (Mon–Fri).');
          return;
        }
        const buyReason = `Nifty 50 ${ibtBuyOperator} ${buyVal}`;
        setIbtBuyTriggerReason(buyReason);
        setIbtSellTriggerReason(null);
        setIbtNiftyAtBuy(niftyLtp);
        setIbtPhase('eandw');
        setIbtBoughtPrice(instrumentLtp);
        setIbtStatus(`Nifty ${niftyLtp.toFixed(2)} ${ibtBuyOperator} ${buyVal}. Placing BUY…`);
        try {
          await placeSplitOrders('BUY');
          setIbtStatus(`BUY placed at ₹${instrumentLtp.toFixed(2)}. Entered.`);
        } catch (e) {
          setIbtPhase('watching');
          setIbtBoughtPrice(null);
          setIbtStatus(`Failed: ${e.message}`);
        }
        return;
      }
      setIbtStatus(`Watching. Nifty: ${niftyLtp.toFixed(2)}`);
      return;
    }

    if (ibtPhase === 'eandw') {
      const boughtPrice = ibtBoughtPrice;
      if (boughtPrice == null) return;
      const sellVal2 = ibtSellValue2.trim() ? Number(ibtSellValue2) : null;
      const sellCondMet = sellVal != null && (ibtSellOperator === '<=' ? niftyLtp <= sellVal : niftyLtp >= sellVal);
      const sellCondMet2 = sellVal2 != null && (ibtSellOperator2 === '<=' ? niftyLtp <= sellVal2 : niftyLtp >= sellVal2);
      const targetHit = targetVal != null && instrumentLtp >= boughtPrice + targetVal;
      const slHit = slVal != null && instrumentLtp <= boughtPrice - slVal;
      const shouldSell = sellCondMet || sellCondMet2 || targetHit || slHit;
      if (shouldSell) {
        if (!isNseMarketOpen()) {
          setIbtStatus('Market is closed. Trading hours: 9:15–15:30 IST (Mon–Fri).');
          return;
        }
        const sellReason = sellCondMet ? `Nifty 50 ${ibtSellOperator} ${sellVal}` : sellCondMet2 ? `Nifty 50 ${ibtSellOperator2} ${sellVal2}` : targetHit ? `Target ₹${targetVal} hit` : `SL ₹${slVal} hit`;
        const soldPrice = instrumentLtp;
        setIbtSellTriggerReason(sellReason);
        setIbtPhase('exited');
        setIbtSoldPrice(soldPrice);
        setIbtPointsCaptured(soldPrice - boughtPrice);
        setIbtStatus(`${sellReason}. Placing SELL…`);
        try {
          await placeSplitOrders('SELL');
          setIbtStatus(`SELL placed. Exited. P&L: ₹${((instrumentLtp - boughtPrice) * totalQty).toFixed(2)}`);
        } catch (e) {
          setIbtPhase('eandw');
          setIbtSoldPrice(null);
          setIbtPointsCaptured(null);
          setIbtStatus(`Failed: ${e.message}`);
        }
        return;
      }
      setIbtStatus(`Entered. Nifty 50 at BUY: ${(ibtNiftyAtBuy ?? niftyLtp).toFixed(2)} | LTP: ₹${instrumentLtp.toFixed(2)}`);
    }
  }, [session, ibtSelectedInstrument, ibtLot, ibtTarget, ibtStopLoss, ibtBuyOperator, ibtBuyValue, ibtSellOperator, ibtSellValue, ibtSellOperator2, ibtSellValue2, ibtPhase, ibtBoughtPrice, ibtNiftyAtBuy]);

  const handleIbtExitAll = useCallback(async () => {
    if (ibtPhase !== 'eandw' || !ibtSelectedInstrument || ibtBoughtPrice == null) return;
    if (!isNseMarketOpen()) {
      setIbtStatus('Market is closed. Trading hours: 9:15–15:30 IST (Mon–Fri).');
      return;
    }
    const parsed = parseInstrumentKey(ibtSelectedInstrument);
    if (!parsed) return;
    const lot = parseInt(ibtLot, 10) || 0;
    if (lot < 1) return;
    const sym = parsed.tradingsymbol || '';
    const lotSize = sym.startsWith('BANKNIFTY') ? (OPTION_LOT_SIZE.BANKNIFTY ?? 15) : sym.startsWith('SENSEX') ? (OPTION_LOT_SIZE.SENSEX ?? 10) : (OPTION_LOT_SIZE.NIFTY ?? 25);
    const totalQty = lot * lotSize;
    const soldPrice = ibtLtpRef.current ?? ibtBoughtPrice;
    const s = session || (await getSession());
    setIbtSellTriggerReason('Manual exit all');
    setIbtPhase('exited');
    setIbtSoldPrice(soldPrice);
    setIbtPointsCaptured(soldPrice - ibtBoughtPrice);
    setIbtStatus('Exit all – placing SELL…');
    try {
      if (s?.access_token && !s?.demo) {
        let remaining = lot;
        while (remaining > 0) {
          const chunk = Math.min(remaining, IBT_MAX_LOTS);
          const qty = chunk * lotSize;
          await placeOrder(s.access_token, { tradingsymbol: parsed.tradingsymbol, exchange: parsed.exchange || 'NFO', transaction_type: 'SELL', order_type: 'MARKET', quantity: qty, product: 'MIS', validity: 'DAY' });
          remaining -= chunk;
        }
        setIbtStatus(`SELL placed (exit all). P&L: ₹${((soldPrice - ibtBoughtPrice) * totalQty).toFixed(2)}`);
      } else {
        setIbtStatus('Login required for real-time IBT.');
      }
    } catch (e) {
      setIbtPhase('eandw');
      setIbtSoldPrice(null);
      setIbtPointsCaptured(null);
      setIbtSellTriggerReason(null);
      setIbtStatus(`Failed: ${e.message}`);
    }
  }, [session, ibtSelectedInstrument, ibtLot, ibtPhase, ibtBoughtPrice]);

  const ibtTestConditionPoll = useCallback(async () => {
    if (menu !== 'IBTTest') return;
    if (!ibtTestSelectedInstrument || (ibtTestPhase !== 'watching' && ibtTestPhase !== 'eandw')) return;
    const niftyLtp = ibtTestNiftyRef.current;
    if (niftyLtp == null) return;
    const instrumentLtp = ibtTestLtpRef.current;
    if (instrumentLtp == null) return;
    const buyVal = ibtTestBuyValue.trim() ? Number(ibtTestBuyValue) : null;
    const sellVal = ibtTestSellValue.trim() ? Number(ibtTestSellValue) : null;
    const parsed = parseInstrumentKey(ibtTestSelectedInstrument);
    if (!parsed) return;
    const lot = parseInt(ibtTestLot, 10) || 0;
    if (lot < 1) return;
    const targetVal = ibtTestTarget.trim() ? Number(ibtTestTarget) : null;
    const slVal = ibtTestStopLoss.trim() ? Number(ibtTestStopLoss) : null;
    const sym = parsed.tradingsymbol || '';
    const lotSize = sym.startsWith('BANKNIFTY') ? (OPTION_LOT_SIZE.BANKNIFTY ?? 15) : sym.startsWith('SENSEX') ? (OPTION_LOT_SIZE.SENSEX ?? 10) : (OPTION_LOT_SIZE.NIFTY ?? 25);
    const totalQty = lot * lotSize;

    if (ibtTestPhase === 'watching') {
      const buyMet = buyVal != null && (ibtTestBuyOperator === '<=' ? niftyLtp <= buyVal : niftyLtp >= buyVal);
      if (buyMet) {
        const buyReason = `Nifty 50 ${ibtTestBuyOperator} ${buyVal}`;
        setIbtTestBuyTriggerReason(buyReason);
        setIbtTestSellTriggerReason(null);
        setIbtTestNiftyAtBuy(niftyLtp);
        setIbtTestPhase('eandw');
        setIbtTestBoughtPrice(instrumentLtp);
        setIbtTestStatus(`Test – BUY simulated at ₹${instrumentLtp.toFixed(2)}. Entered.`);
        return;
      }
      setIbtTestStatus(`Watching. Nifty: ${niftyLtp.toFixed(2)}`);
      return;
    }

    if (ibtTestPhase === 'eandw') {
      const boughtPrice = ibtTestBoughtPrice;
      if (boughtPrice == null) return;
      const sellVal2 = ibtTestSellValue2.trim() ? Number(ibtTestSellValue2) : null;
      const sellCondMet = sellVal != null && (ibtTestSellOperator === '<=' ? niftyLtp <= sellVal : niftyLtp >= sellVal);
      const sellCondMet2 = sellVal2 != null && (ibtTestSellOperator2 === '<=' ? niftyLtp <= sellVal2 : niftyLtp >= sellVal2);
      const targetHit = targetVal != null && instrumentLtp >= boughtPrice + targetVal;
      const slHit = slVal != null && instrumentLtp <= boughtPrice - slVal;
      const shouldSell = sellCondMet || sellCondMet2 || targetHit || slHit;
      if (shouldSell) {
        const sellReason = sellCondMet ? `Nifty 50 ${ibtTestSellOperator} ${sellVal}` : sellCondMet2 ? `Nifty 50 ${ibtTestSellOperator2} ${sellVal2}` : targetHit ? `Target ₹${targetVal} hit` : `SL ₹${slVal} hit`;
        const soldPrice = instrumentLtp;
        setIbtTestSellTriggerReason(sellReason);
        setIbtTestPhase('exited');
        setIbtTestSoldPrice(soldPrice);
        setIbtTestPointsCaptured(soldPrice - boughtPrice);
        setIbtTestStatus(`Test – SELL simulated. Exited. Points: ${(soldPrice - boughtPrice).toFixed(2)}`);
        return;
      }
      setIbtTestStatus(`Entered. Nifty 50 at BUY: ${(ibtTestNiftyAtBuy ?? niftyLtp).toFixed(2)} | LTP: ₹${instrumentLtp.toFixed(2)}`);
    }
  }, [menu, ibtTestSelectedInstrument, ibtTestLot, ibtTestTarget, ibtTestStopLoss, ibtTestBuyOperator, ibtTestBuyValue, ibtTestSellOperator, ibtTestSellValue, ibtTestSellOperator2, ibtTestSellValue2, ibtTestPhase, ibtTestBoughtPrice, ibtTestNiftyAtBuy]);

  const handleIbtTestExitAll = useCallback(async () => {
    if (ibtTestPhase !== 'eandw' || !ibtTestSelectedInstrument || ibtTestBoughtPrice == null) return;
    const soldPrice = ibtTestLtpRef.current ?? ibtTestBoughtPrice;
    setIbtTestSellTriggerReason('Manual exit all');
    setIbtTestPhase('exited');
    setIbtTestSoldPrice(soldPrice);
    setIbtTestPointsCaptured(soldPrice - ibtTestBoughtPrice);
    setIbtTestStatus(`Test – SELL simulated (exit all). Points: ${(soldPrice - ibtTestBoughtPrice).toFixed(2)}`);
  }, [ibtTestPhase, ibtTestSelectedInstrument, ibtTestBoughtPrice]);

  const handleGbtAddOption = useCallback(async () => {
    const raw = gbtAddInput.trim();
    if (!raw) { setGbtAddError('Enter a symbol (e.g. NFO:NIFTY24FEB25800CE or NIFTY24FEB25800CE)'); return; }
    const key = raw.includes(':') ? raw : `NFO:${raw}`;
    if (gbtAddedInstruments.some((i) => i.key === key)) { setGbtAddError('Already added'); return; }
    const s = session || (await getSession());
    if (!s?.access_token || s.demo) { setGbtAddError('Login required to fetch instrument'); return; }
    setGbtAddError(null);
    setGbtAddLoading(true);
    try {
      const [ltpRes, ohlcRes] = await Promise.all([getQuoteLtp(s.access_token, [key]), getQuoteOhlc(s.access_token, [key])]);
      if (!ltpRes?.[key]) throw new Error('Instrument not found');
      const name = key.split(':')[1] || key;
      const next = [...gbtAddedInstruments, { key, name }];
      setGbtAddedInstrumentsState(next);
      await setGbtAddedInstruments(next);
      setGbtAddInput('');
      if (ohlcRes?.[key]) setGbtOhlc(ohlcRes[key]);
      setGbtSelectedInstrument(key);
      const ltp = ltpRes?.[key]?.last_price ?? ohlcRes?.[key]?.last_price;
      if (ltp != null) setGbtLtp(ltp);
    } catch (e) {
      setGbtAddError(e.message || 'Fetch failed – check symbol (e.g. NFO:NIFTY24FEB25800CE)');
    } finally { setGbtAddLoading(false); }
  }, [gbtAddInput, gbtAddedInstruments, session]);

  const handleGbtRemoveInstrument = useCallback(async (instrumentKey) => {
    const next = gbtAddedInstruments.filter((i) => i.key !== instrumentKey);
    setGbtAddedInstrumentsState(next);
    await setGbtAddedInstruments(next);
    if (gbtSelectedInstrument === instrumentKey) {
      setGbtSelectedInstrument(null);
      setGbtLtp(null);
      setGbtOhlc(null);
    }
  }, [gbtAddedInstruments, gbtSelectedInstrument]);

  const gbtConditionPoll = useCallback(async () => {
    const s = session || (await getSession());
    if (!s?.access_token || s.demo || !gbtSelectedInstrument) return;
    if (gbtPhase !== 'watching' && gbtPhase !== 'eandw') return;
    const giftNiftyLtp = indicesLtpRef.current?.[INDEX_KEYS.GIFT_NIFTY]?.last_price;
    if (giftNiftyLtp == null) return;
    const instrumentLtp = gbtLtpRef.current;
    if (instrumentLtp == null) return;
    const buyVal = gbtBuyValue.trim() ? Number(gbtBuyValue) : null;
    const sellVal = gbtSellValue.trim() ? Number(gbtSellValue) : null;
    const parsed = parseInstrumentKey(gbtSelectedInstrument);
    if (!parsed) return;
    const lot = parseInt(gbtLot, 10) || 0;
    if (lot < 1) return;
    const targetVal = gbtTarget.trim() ? Number(gbtTarget) : null;
    const slVal = gbtStopLoss.trim() ? Number(gbtStopLoss) : null;
    const sym = parsed.tradingsymbol || '';
    const lotSize = sym.startsWith('BANKNIFTY') ? (OPTION_LOT_SIZE.BANKNIFTY ?? 15) : sym.startsWith('SENSEX') ? (OPTION_LOT_SIZE.SENSEX ?? 10) : (OPTION_LOT_SIZE.NIFTY ?? 25);
    const totalQty = lot * lotSize;

    const placeSplitOrders = async (txType) => {
      let remaining = lot;
      while (remaining > 0) {
        const chunk = Math.min(remaining, GBT_MAX_LOTS);
        const qty = chunk * lotSize;
        await placeOrder(s.access_token, { tradingsymbol: parsed.tradingsymbol, exchange: parsed.exchange || 'NFO', transaction_type: txType, order_type: 'MARKET', quantity: qty, product: 'MIS', validity: 'DAY' });
        remaining -= chunk;
      }
    };

    if (gbtPhase === 'watching') {
      const buyMet = buyVal != null && (gbtBuyOperator === '<=' ? giftNiftyLtp <= buyVal : giftNiftyLtp >= buyVal);
      if (buyMet) {
        const buyReason = `GIFT NIFTY ${gbtBuyOperator} ${buyVal}`;
        setGbtBuyTriggerReason(buyReason);
        setGbtSellTriggerReason(null);
        setGbtNiftyAtBuy(giftNiftyLtp);
        setGbtPhase('eandw');
        setGbtBoughtPrice(instrumentLtp);
        setGbtStatus(`GIFT NIFTY ${giftNiftyLtp.toFixed(2)} ${gbtBuyOperator} ${buyVal}. Placing BUY…`);
        try {
          await placeSplitOrders('BUY');
          setGbtStatus(`BUY placed at ₹${instrumentLtp.toFixed(2)}. Entered.`);
        } catch (e) {
          setGbtPhase('watching');
          setGbtBoughtPrice(null);
          setGbtStatus(`Failed: ${e.message}`);
        }
        return;
      }
      setGbtStatus(`Watching. GIFT NIFTY: ${giftNiftyLtp.toFixed(2)}`);
      return;
    }

    if (gbtPhase === 'eandw') {
      const boughtPrice = gbtBoughtPrice;
      if (boughtPrice == null) return;
      const sellCondMet = sellVal != null && (gbtSellOperator === '<=' ? giftNiftyLtp <= sellVal : giftNiftyLtp >= sellVal);
      const targetHit = targetVal != null && instrumentLtp >= boughtPrice + targetVal;
      const slHit = slVal != null && instrumentLtp <= boughtPrice - slVal;
      const shouldSell = sellCondMet || targetHit || slHit;
      if (shouldSell) {
        const sellReason = sellCondMet ? `GIFT NIFTY ${gbtSellOperator} ${sellVal}` : targetHit ? `Target ₹${targetVal} hit` : `SL ₹${slVal} hit`;
        const soldPrice = instrumentLtp;
        setGbtSellTriggerReason(sellReason);
        setGbtPhase('exited');
        setGbtSoldPrice(soldPrice);
        setGbtPointsCaptured(soldPrice - boughtPrice);
        setGbtStatus(`${sellReason}. Placing SELL…`);
        try {
          await placeSplitOrders('SELL');
          setGbtStatus(`SELL placed. Exited. Points: ${(instrumentLtp - boughtPrice).toFixed(2)}, P&L: ₹${((instrumentLtp - boughtPrice) * totalQty).toFixed(2)}`);
        } catch (e) {
          setGbtPhase('eandw');
          setGbtSoldPrice(null);
          setGbtPointsCaptured(null);
          setGbtStatus(`Failed: ${e.message}`);
        }
        return;
      }
      setGbtStatus(`Entered. GIFT NIFTY at BUY: ${(gbtNiftyAtBuy ?? giftNiftyLtp).toFixed(2)} | LTP: ₹${instrumentLtp.toFixed(2)}`);
    }
  }, [session, gbtSelectedInstrument, gbtLot, gbtTarget, gbtStopLoss, gbtBuyOperator, gbtBuyValue, gbtSellOperator, gbtSellValue, gbtPhase, gbtBoughtPrice, gbtNiftyAtBuy]);

  const handleGbtExitAll = useCallback(async () => {
    if (gbtPhase !== 'eandw' || !gbtSelectedInstrument || gbtBoughtPrice == null) return;
    const parsed = parseInstrumentKey(gbtSelectedInstrument);
    if (!parsed) return;
    const lot = parseInt(gbtLot, 10) || 0;
    if (lot < 1) return;
    const sym = parsed.tradingsymbol || '';
    const lotSize = sym.startsWith('BANKNIFTY') ? (OPTION_LOT_SIZE.BANKNIFTY ?? 15) : sym.startsWith('SENSEX') ? (OPTION_LOT_SIZE.SENSEX ?? 10) : (OPTION_LOT_SIZE.NIFTY ?? 25);
    const totalQty = lot * lotSize;
    const soldPrice = gbtLtpRef.current ?? gbtBoughtPrice;
    const s = session || (await getSession());
    if (!s?.access_token || s.demo) { setGbtStatus('Login required'); return; }
    setGbtSellTriggerReason('Manual exit all');
    setGbtPhase('exited');
    setGbtSoldPrice(soldPrice);
    setGbtPointsCaptured(soldPrice - gbtBoughtPrice);
    setGbtStatus('Exit all – placing SELL…');
    try {
      let remaining = lot;
      while (remaining > 0) {
        const chunk = Math.min(remaining, GBT_MAX_LOTS);
        const qty = chunk * lotSize;
        await placeOrder(s.access_token, { tradingsymbol: parsed.tradingsymbol, exchange: parsed.exchange || 'NFO', transaction_type: 'SELL', order_type: 'MARKET', quantity: qty, product: 'MIS', validity: 'DAY' });
        remaining -= chunk;
      }
      setGbtStatus(`SELL placed (exit all). P&L: ₹${((soldPrice - gbtBoughtPrice) * totalQty).toFixed(2)}`);
    } catch (e) {
      setGbtPhase('eandw');
      setGbtSoldPrice(null);
      setGbtPointsCaptured(null);
      setGbtSellTriggerReason(null);
      setGbtStatus(`Failed: ${e.message}`);
    }
  }, [session, gbtSelectedInstrument, gbtLot, gbtPhase, gbtBoughtPrice]);

  const handleObtAddOption = useCallback(async () => {
    const raw = obtAddInput.trim();
    if (!raw) return;
    const key = raw.includes(':')
      ? raw
      : `${getOptionExchange(raw.toUpperCase().startsWith('SENSEX') ? 'SENSEX' : 'NIFTY')}:${raw}`;
    if (obtAddedInstruments.some((i) => i.key === key)) {
      setObtAddError('Already added');
      return;
    }
    const s = session || (await getSession());
    if (!s?.access_token || s?.demo) {
      setObtAddError('Login required');
      return;
    }
    setObtAddError(null);
    setObtAddLoading(true);
    try {
      const [ltpRes, ohlcRes] = await Promise.all([
        getQuoteLtp(s.access_token, [key]),
        getQuoteOhlc(s.access_token, [key]),
      ]);
      if (!ltpRes?.[key]) throw new Error('Instrument not found');
      const name = key.split(':')[1] || key;
      const next = [...obtAddedInstruments, { key, name }];
      setObtAddedInstrumentsState(next);
      await setObtAddedInstruments(next);
      setObtAddInput('');
      if (ohlcRes?.[key]) setObtOhlc(ohlcRes[key]);
      setObtSelectedInstrument(key);
      const ltp = ltpRes?.[key]?.last_price ?? ohlcRes?.[key]?.last_price;
      if (ltp != null) setObtLtp(ltp);
    } catch (e) {
      setObtAddError(e?.message || 'Fetch failed – check symbol');
    } finally {
      setObtAddLoading(false);
    }
  }, [obtAddInput, obtAddedInstruments, session]);

  const handleObtRemoveInstrument = useCallback(async (instrumentKey) => {
    const next = obtAddedInstruments.filter((i) => i.key !== instrumentKey);
    setObtAddedInstrumentsState(next);
    await setObtAddedInstruments(next);
    if (obtSelectedInstrument === instrumentKey) setObtSelectedInstrument(null);
  }, [obtAddedInstruments, obtSelectedInstrument]);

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

  const handleLbtExitPosition = useCallback(async () => {
    if (!lbtSelectedInstrument || lbtBoughtPrice == null) return;
    const sellPrice = lbtPositionLtp ?? lbtBoughtPrice;
    if (lbtTestMode) {
      lbtSoldRef.current = true;
      setLbtSoldPrice(sellPrice);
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
    const lotSize = sym.startsWith('BANKNIFTY') ? (OPTION_LOT_SIZE.BANKNIFTY ?? 15) : sym.startsWith('SENSEX') ? (OPTION_LOT_SIZE.SENSEX ?? 20) : (OPTION_LOT_SIZE.NIFTY ?? 25);
    const lot = parseInt(lbtLot, 10) || 1;
    const qty = Math.min(lot * lotSize, LBT_MAX_LOTS * lotSize);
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
      lbtSoldRef.current = true;
      setLbtSoldPrice(sellPrice);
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
    let niftyLtp = indicesLtp?.[INDEX_KEYS.NIFTY]?.last_price;
    if (niftyLtp == null) {
      try {
        const res = await getQuoteLtp(s.access_token, [INDEX_KEYS.NIFTY]);
        niftyLtp = res?.[INDEX_KEYS.NIFTY]?.last_price;
      } catch (_) {}
    }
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
  }, [session, indicesLtp, lbtAddedInstruments]);

  /** Fetch closest 5 CE + 5 PE for NIFTY (weekly/monthly expiry per NSE rules). */
  const handleObtFetchNifty5Ce5Pe = useCallback(async () => {
    const s = session || (await getSession());
    if (!s?.access_token || s?.demo) {
      setObtAddError('Login required');
      return;
    }
    let niftyLtp = indicesLtp?.[INDEX_KEYS.NIFTY]?.last_price;
    if (niftyLtp == null) {
      try {
        const res = await getQuoteLtp(s.access_token, [INDEX_KEYS.NIFTY]);
        niftyLtp = res?.[INDEX_KEYS.NIFTY]?.last_price;
      } catch (_) {}
    }
    if (niftyLtp == null) {
      setObtAddError('Nifty LTP not available');
      return;
    }
    setObtAddError(null);
    setObtAddLoading(true);
    try {
      const { keys, expiryLabel } = getNiftyObtOptionKeys(niftyLtp, 5);
      const ltpRes = await getQuoteLtp(s.access_token, keys);
      const existingKeys = new Set(obtAddedInstruments.map((i) => i.key));
      const toAdd = [];
      for (const key of keys) {
        if (existingKeys.has(key)) continue;
        const name = key.replace(/^NFO:/, '');
        toAdd.push({ key, name });
      }
      if (toAdd.length === 0) {
        setObtAddError('All 5 CE + 5 PE already added');
        return;
      }
      const next = [...obtAddedInstruments];
      for (const { key, name } of toAdd) next.push({ key, name });
      setObtAddedInstrumentsState(next);
      await setObtAddedInstruments(next);
      setObtAddInput('');
      setObtAddError(null);
      if (toAdd.length < keys.length) setObtAddError(`Added ${toAdd.length} (${keys.length - toAdd.length} already present). Expiry: ${expiryLabel}`);
    } catch (e) {
      setObtAddError(e?.message || 'Fetch failed');
    } finally {
      setObtAddLoading(false);
    }
  }, [session, indicesLtp, obtAddedInstruments]);

  const obtConditionPoll = useCallback(async () => {
    if (menu !== 'OBT') return;
    const s = session || (await getSession());
    if (!s?.access_token || s?.demo || !obtSelectedInstrument) return;
    if (obtPhase !== 'watching' && obtPhase !== 'eandw') return;
    const instrumentLtp = obtLtpRef.current;
    if (instrumentLtp == null) return;
    const buyVal = obtBuyValue.trim() ? Number(obtBuyValue) : null;
    const sellVal = obtSellValue.trim() ? Number(obtSellValue) : null;
    const parsed = parseInstrumentKey(obtSelectedInstrument);
    if (!parsed) return;
    const lot = parseInt(obtLot, 10) || 0;
    if (lot < 1) return;
    const targetVal = obtTarget.trim() ? Number(obtTarget) : null;
    const slVal = obtStopLoss.trim() ? Number(obtStopLoss) : null;
    const sym = parsed.tradingsymbol || '';
    const lotSize = sym.startsWith('BANKNIFTY') ? (OPTION_LOT_SIZE.BANKNIFTY ?? 15) : sym.startsWith('SENSEX') ? (OPTION_LOT_SIZE.SENSEX ?? 10) : (OPTION_LOT_SIZE.NIFTY ?? 25);
    const totalQty = lot * lotSize;

    const placeSplitOrders = async (txType) => {
      let remaining = lot;
      while (remaining > 0) {
        const chunk = Math.min(remaining, OBT_MAX_LOTS);
        const qty = chunk * lotSize;
        await placeOrder(s.access_token, { tradingsymbol: parsed.tradingsymbol, exchange: parsed.exchange || 'NFO', transaction_type: txType, order_type: 'MARKET', quantity: qty, product: 'MIS', validity: 'DAY' });
        remaining -= chunk;
      }
    };

    if (obtPhase === 'watching') {
      const buyMet = buyVal != null && (obtBuyOperator === '<=' ? instrumentLtp <= buyVal : instrumentLtp >= buyVal);
      if (buyMet) {
        if (!isNseMarketOpen()) {
          setObtStatus('Market is closed. Trading hours: 9:15–15:30 IST (Mon–Fri).');
          return;
        }
        const buyReason = `Option LTP ${obtBuyOperator} ${buyVal}`;
        setObtBuyTriggerReason(buyReason);
        setObtSellTriggerReason(null);
        setObtPhase('eandw');
        setObtBoughtPrice(instrumentLtp);
        setObtStatus(`Option LTP ₹${instrumentLtp.toFixed(2)} ${obtBuyOperator} ${buyVal}. Placing BUY…`);
        try {
          await placeSplitOrders('BUY');
          setObtStatus(`BUY placed at ₹${instrumentLtp.toFixed(2)}. Entered.`);
        } catch (e) {
          setObtPhase('watching');
          setObtBoughtPrice(null);
          setObtStatus(`Failed: ${e.message}`);
        }
        return;
      }
      setObtStatus(`Watching. Option LTP: ₹${instrumentLtp.toFixed(2)}`);
      return;
    }

    if (obtPhase === 'eandw') {
      const boughtPrice = obtBoughtPrice;
      if (boughtPrice == null) return;
      const sellVal2 = obtSellValue2.trim() ? Number(obtSellValue2) : null;
      const sellCondMet = sellVal != null && (obtSellOperator === '<=' ? instrumentLtp <= sellVal : instrumentLtp >= sellVal);
      const sellCondMet2 = sellVal2 != null && (obtSellOperator2 === '<=' ? instrumentLtp <= sellVal2 : instrumentLtp >= sellVal2);
      const targetHit = targetVal != null && instrumentLtp >= boughtPrice + targetVal;
      const slHit = slVal != null && instrumentLtp <= boughtPrice - slVal;
      const shouldSell = sellCondMet || sellCondMet2 || targetHit || slHit;
      if (shouldSell) {
        if (!isNseMarketOpen()) {
          setObtStatus('Market is closed. Trading hours: 9:15–15:30 IST (Mon–Fri).');
          return;
        }
        const sellReason = sellCondMet ? `Option LTP ${obtSellOperator} ${sellVal}` : sellCondMet2 ? `Option LTP ${obtSellOperator2} ${sellVal2}` : targetHit ? `Target ₹${targetVal} hit` : `SL ₹${slVal} hit`;
        const soldPrice = instrumentLtp;
        setObtSellTriggerReason(sellReason);
        setObtPhase('exited');
        setObtSoldPrice(soldPrice);
        setObtPointsCaptured(soldPrice - boughtPrice);
        setObtStatus(`${sellReason}. Placing SELL…`);
        try {
          await placeSplitOrders('SELL');
          setObtStatus(`SELL placed. Exited. P&L: ₹${((instrumentLtp - boughtPrice) * totalQty).toFixed(2)}`);
        } catch (e) {
          setObtPhase('eandw');
          setObtSoldPrice(null);
          setObtPointsCaptured(null);
          setObtStatus(`Failed: ${e.message}`);
        }
        return;
      }
      setObtStatus(`Entered. Option LTP: ₹${instrumentLtp.toFixed(2)}`);
    }
  }, [session, menu, obtSelectedInstrument, obtLot, obtTarget, obtStopLoss, obtBuyOperator, obtBuyValue, obtSellOperator, obtSellValue, obtSellOperator2, obtSellValue2, obtPhase, obtBoughtPrice]);

  const handleObtExitAll = useCallback(async () => {
    if (obtPhase !== 'eandw' || !obtSelectedInstrument || obtBoughtPrice == null) return;
    if (!isNseMarketOpen()) {
      setObtStatus('Market is closed. Trading hours: 9:15–15:30 IST (Mon–Fri).');
      return;
    }
    const parsed = parseInstrumentKey(obtSelectedInstrument);
    if (!parsed) return;
    const lot = parseInt(obtLot, 10) || 0;
    if (lot < 1) return;
    const sym = parsed.tradingsymbol || '';
    const lotSize = sym.startsWith('BANKNIFTY') ? (OPTION_LOT_SIZE.BANKNIFTY ?? 15) : sym.startsWith('SENSEX') ? (OPTION_LOT_SIZE.SENSEX ?? 10) : (OPTION_LOT_SIZE.NIFTY ?? 25);
    const totalQty = lot * lotSize;
    const soldPrice = obtLtpRef.current ?? obtBoughtPrice;
    const s = session || (await getSession());
    setObtSellTriggerReason('Manual exit all');
    setObtPhase('exited');
    setObtSoldPrice(soldPrice);
    setObtPointsCaptured(soldPrice - obtBoughtPrice);
    setObtStatus('Exit all – placing SELL…');
    try {
      if (s?.access_token && !s?.demo) {
        let remaining = lot;
        while (remaining > 0) {
          const chunk = Math.min(remaining, OBT_MAX_LOTS);
          const qty = chunk * lotSize;
          await placeOrder(s.access_token, { tradingsymbol: parsed.tradingsymbol, exchange: parsed.exchange || 'NFO', transaction_type: 'SELL', order_type: 'MARKET', quantity: qty, product: 'MIS', validity: 'DAY' });
          remaining -= chunk;
        }
        setObtStatus(`SELL placed (exit all). P&L: ₹${((soldPrice - obtBoughtPrice) * totalQty).toFixed(2)}`);
      } else {
        setObtStatus('Login required for real-time OBT.');
      }
    } catch (e) {
      setObtPhase('eandw');
      setObtSoldPrice(null);
      setObtPointsCaptured(null);
      setObtSellTriggerReason(null);
      setObtStatus(`Failed: ${e.message}`);
    }
  }, [session, obtSelectedInstrument, obtLot, obtPhase, obtBoughtPrice]);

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

  const exitAllPoll = useCallback(async () => {
    const s = session || (await getSession());
    if (!s?.access_token || s?.demo || exitingAll) return;

    const profitTarget = exitAllProfitTarget.trim() ? Number(exitAllProfitTarget) : null;
    const lossTarget = exitAllLossTarget.trim() ? Number(exitAllLossTarget) : null;
    if (profitTarget == null && lossTarget == null) return;

    try {
      const positionsRes = await kiteGet('/portfolio/positions', s.access_token);
      const net = positionsRes?.net || [];
      const withQty = net.filter((p) => Number(p.quantity) !== 0);
      const totalPnl = withQty.reduce((sum, p) => sum + (Number(p.pnl) || 0), 0);
      setExitAllTotalPnl(totalPnl);

      const profitMet = profitTarget != null && totalPnl >= profitTarget;
      const lossMet = lossTarget != null && totalPnl <= -lossTarget;
      if (!profitMet && !lossMet) {
        setExitAllStatus(`Watching. Total P&L: ₹${totalPnl.toFixed(0)}`);
        return;
      }

      setExitingAll(true);
      setExitAllStatus('Criteria met. Exiting all positions…');
      let done = 0;
      for (const p of withQty) {
        const qty = Number(p.quantity);
        try {
          await placeOrder(s.access_token, {
            tradingsymbol: p.tradingsymbol,
            exchange: p.exchange || 'NFO',
            transaction_type: qty > 0 ? 'SELL' : 'BUY',
            order_type: 'MARKET',
            quantity: Math.abs(qty),
            product: p.product || 'NRML',
            validity: 'DAY',
          });
          done++;
        } catch (e) {
          setExitAllStatus(`Exit failed: ${p.tradingsymbol} - ${e.message || 'Error'}`);
          Alert.alert('Exit failed', `${p.tradingsymbol}: ${e.message || 'Could not place order'}`);
          break;
        }
      }
      if (done === withQty.length) setExitAllStatus('All positions exited.');
      setExitingAll(false);
    } catch (e) {
      setExitAllStatus(`Error: ${e.message || 'Fetch failed'}`);
    }
  }, [session, exitAllProfitTarget, exitAllLossTarget, exitingAll]);

  useEffect(() => {
    if (!watchingExitAll || session?.demo) {
      if (exitAllPollRef.current) clearInterval(exitAllPollRef.current);
      exitAllPollRef.current = null;
      if (exitAllStatus.startsWith('Watching')) setExitAllStatus('Idle');
      return;
    }
    exitAllPoll();
    exitAllPollRef.current = setInterval(exitAllPoll, EXIT_ALL_POLL_MS);
    return () => {
      if (exitAllPollRef.current) clearInterval(exitAllPollRef.current);
      exitAllPollRef.current = null;
    };
  }, [watchingExitAll, session?.demo, session?.access_token, exitAllProfitTarget, exitAllLossTarget, exitAllPoll]);

  const handleExitAllImmediate = useCallback(async () => {
    const s = session || (await getSession());
    if (!s?.access_token || s.demo || exitingAll) return;
    try {
      setExitingAll(true);
      const positionsRes = await kiteGet('/portfolio/positions', s.access_token);
      const net = positionsRes?.net || [];
      const withQty = net.filter((p) => Number(p.quantity) !== 0);
      if (withQty.length === 0) {
        Alert.alert('Exit all', 'No open positions.');
        setExitingAll(false);
        return;
      }
      setExitAllStatus('Exiting all positions…');
      let done = 0;
      for (const p of withQty) {
        const qty = Number(p.quantity);
        try {
          await placeOrder(s.access_token, {
            tradingsymbol: p.tradingsymbol,
            exchange: p.exchange || 'NFO',
            transaction_type: qty > 0 ? 'SELL' : 'BUY',
            order_type: 'MARKET',
            quantity: Math.abs(qty),
            product: p.product || 'NRML',
            validity: 'DAY',
          });
          done++;
        } catch (e) {
          setExitAllStatus(`Exit failed: ${p.tradingsymbol}`);
          Alert.alert('Exit failed', `${p.tradingsymbol}: ${e.message || 'Could not place order'}`);
          break;
        }
      }
      if (done === withQty.length) {
        setExitAllStatus('All positions exited.');
        load(true);
      }
      setExitingAll(false);
    } catch (e) {
      setExitAllStatus(`Error: ${e.message || 'Fetch failed'}`);
      setExitingAll(false);
    }
  }, [session, exitingAll]);

  // Voice command: say "exit" to exit all positions. Uses EventEmitter to avoid addListener signature issues.
  useEffect(() => {
    if (!voiceCommandEnabled) {
      setVoiceCommandMessage(null);
      if (voiceCommandMessageTimeoutRef.current) clearTimeout(voiceCommandMessageTimeoutRef.current);
      voiceCommandMessageTimeoutRef.current = null;
      if (voiceRetryTimeoutRef.current) clearTimeout(voiceRetryTimeoutRef.current);
      voiceRetryTimeoutRef.current = null;
      voiceSubscriptionsRef.current.forEach((sub) => { if (sub?.remove) sub.remove(); });
      voiceSubscriptionsRef.current = [];
      try {
        ExpoSpeechRecognitionModule.abort();
      } catch (_) {}
      return;
    }
    let mounted = true;
    const showVoiceMessage = (msg) => {
      if (voiceCommandMessageTimeoutRef.current) clearTimeout(voiceCommandMessageTimeoutRef.current);
      setVoiceCommandMessage(msg);
      voiceCommandMessageTimeoutRef.current = setTimeout(() => {
        setVoiceCommandMessage(null);
        voiceCommandMessageTimeoutRef.current = null;
      }, 5000);
    };
    const startListening = () => {
      try {
        ExpoSpeechRecognitionModule.start({
          lang: 'en-US',
          continuous: true,
          interimResults: true,
        });
      } catch (_) {}
    };
    const scheduleRetry = () => {
      if (!mounted || !voiceCommandEnabled) return;
      if (voiceRetryTimeoutRef.current) clearTimeout(voiceRetryTimeoutRef.current);
      voiceRetryTimeoutRef.current = setTimeout(() => {
        voiceRetryTimeoutRef.current = null;
        if (mounted && voiceCommandEnabled) startListening();
      }, 2500);
    };
    const run = async () => {
      try {
        if (typeof ExpoSpeechRecognitionModule.isRecognitionAvailable !== 'function' || !ExpoSpeechRecognitionModule.isRecognitionAvailable()) {
          showVoiceMessage('Speech recognition not available. Run: npx expo run:android');
          return;
        }
        const perm = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
        if (!mounted) return;
        if (!perm?.granted) {
          showVoiceMessage('Microphone permission denied. Enable in Settings.');
          return;
        }
        if (!voiceEmitterRef.current) {
          voiceEmitterRef.current = new EventEmitter(ExpoSpeechRecognitionModule);
        }
        const emitter = voiceEmitterRef.current;
        const subs = [];
        subs.push(emitter.addListener('result', (event) => {
          const results = event?.results || [];
          let foundExit = false;
          let hasTranscript = false;
          for (const r of results) {
            const t = (r.transcript || '').trim().toLowerCase();
            if (t) hasTranscript = true;
            if (t.includes('exit')) {
              foundExit = true;
              showVoiceMessage('Command recognised: Exiting all positions.');
              handleExitAllImmediate();
              break;
            }
          }
          if (!foundExit && hasTranscript && event?.isFinal) {
            showVoiceMessage('Could not understand. Say "exit" to exit all positions.');
          }
        }));
        subs.push(emitter.addListener('error', () => {
          showVoiceMessage('Could not hear. Say "exit" to exit all positions.');
          scheduleRetry();
        }));
        voiceSubscriptionsRef.current = subs;
        startListening();
      } catch (e) {
        if (mounted) {
          const errMsg = e?.message || String(e) || 'Unknown error';
          showVoiceMessage(`Speech recognition failed: ${errMsg}. Try: npx expo run:android`);
          scheduleRetry();
        }
      }
    };
    run();
    return () => {
      mounted = false;
      if (voiceCommandMessageTimeoutRef.current) clearTimeout(voiceCommandMessageTimeoutRef.current);
      voiceCommandMessageTimeoutRef.current = null;
      if (voiceRetryTimeoutRef.current) clearTimeout(voiceRetryTimeoutRef.current);
      voiceRetryTimeoutRef.current = null;
      voiceSubscriptionsRef.current.forEach((sub) => { if (sub?.remove) sub.remove(); });
      voiceSubscriptionsRef.current = [];
      try {
        ExpoSpeechRecognitionModule.abort();
      } catch (_) {}
    };
  }, [voiceCommandEnabled, handleExitAllImmediate]);

  useEffect(() => {
    getPnlListenEnabled().then(setPnlListenEnabled);
    getVoiceCommandEnabled().then(setVoiceCommandEnabled);
  }, []);

  useEffect(() => {
    getIbtAddedInstruments().then(setIbtAddedInstrumentsState);
  }, []);

  useEffect(() => {
    getIbtTestAddedInstruments().then(setIbtTestAddedInstrumentsState);
  }, []);

  useEffect(() => {
    if (menu === 'IBT' && ibtPhase !== 'eandw') {
      setIbtLot('30');
      setIbtTarget('20');
      setIbtStopLoss('20');
    }
  }, [menu, ibtPhase]);

  useEffect(() => {
    if (menu === 'IBTTest' && ibtTestPhase !== 'eandw') {
      setIbtTestLot('30');
      setIbtTestTarget('20');
      setIbtTestStopLoss('20');
    }
  }, [menu, ibtTestPhase]);

  useEffect(() => {
    if (menu === 'GBT' && gbtPhase !== 'eandw') {
      setGbtLot('30');
      setGbtTarget('20');
      setGbtStopLoss('20');
    }
  }, [menu, gbtPhase]);

  useEffect(() => {
    if (menu === 'OBT' && obtPhase !== 'eandw') {
      setObtLot('30');
      setObtTarget('20');
      setObtStopLoss('20');
    }
  }, [menu, obtPhase]);

  useEffect(() => {
    if (menu === 'LBT' && lbtPhase !== 'eandw') {
      setLbtLot('30');
      setLbtTarget('20');
      setLbtStopLoss('20');
    }
  }, [menu, lbtPhase]);

  useEffect(() => {
    ibtTestNiftyRef.current = ibtTestNifty;
    const tick = () => {
      const delta = (Math.random() - 0.5) * 20;
      setIbtTestNifty((prev) => {
        const next = Math.round(prev + delta);
        const clamped = Math.max(IBT_TEST_NIFTY_MIN, Math.min(IBT_TEST_NIFTY_MAX, next));
        ibtTestNiftyRef.current = clamped;
        return clamped;
      });
    };
    const id = setInterval(tick, 2000);
    return () => clearInterval(id);
  }, [menu]);

  useEffect(() => {
    if (menu !== 'IBTTest' || !ibtTestSelectedInstrument) return;
    let baseLtp = ibtTestBaseLtpRef.current;
    let baseNifty = ibtTestBaseNiftyRef.current;
    const ltpFromOhlc = ibtTestOhlc?.last_price ?? ibtTestOhlc?.ohlc?.close;
    const effectiveLtp = ibtTestLtp ?? (ltpFromOhlc != null ? Number(ltpFromOhlc) : null);
    if (baseLtp == null || baseNifty == null) {
      if (effectiveLtp != null) {
        ibtTestBaseLtpRef.current = effectiveLtp;
        ibtTestBaseNiftyRef.current = ibtTestNifty;
        baseLtp = effectiveLtp;
        baseNifty = ibtTestNifty;
        if (ibtTestLtp == null) setIbtTestLtp(effectiveLtp);
      } else {
        baseNifty = ibtTestNifty;
        baseLtp = ibtTestNifty + 80;
        ibtTestBaseLtpRef.current = baseLtp;
        ibtTestBaseNiftyRef.current = baseNifty;
        setIbtTestLtp(baseLtp);
        return;
      }
    }
    const parsed = parseInstrumentKey(ibtTestSelectedInstrument);
    const sym = parsed?.tradingsymbol || '';
    const sens = sym.endsWith('CE') ? 0.4 : -0.4;
    const newLtp = baseLtp + sens * (ibtTestNifty - baseNifty);
    setIbtTestLtp(Math.max(1, newLtp));
  }, [menu, ibtTestSelectedInstrument, ibtTestNifty, ibtTestLtp, ibtTestOhlc]);

  useEffect(() => {
    getGbtAddedInstruments().then(setGbtAddedInstrumentsState);
  }, []);

  useEffect(() => {
    getObtAddedInstruments().then(setObtAddedInstrumentsState);
    getLbtAddedInstruments().then(setLbtAddedInstrumentsState);
    getRbtAddedInstruments().then(setRbtAddedInstrumentsState);
  }, []);

  /** RBT: WebSocket tick stream – build current minute O/H/L/C from ticks; at minute change copy current → previous */
  useEffect(() => {
    if (menu !== 'RBT' || !rbtMinuteRunning || !rbtSelectedInstrument || !session?.access_token || session?.demo) {
      if (rbtTickerRef.current) {
        rbtTickerRef.current.close();
        rbtTickerRef.current = null;
      }
      rbtLastMinuteRef.current = -1;
      return;
    }
    const entry = rbtAddedInstruments.find((i) => i.key === rbtSelectedInstrument);
    const token = entry?.instrument_token;
    if (token == null) return;
    const apiKey = getKiteApiKey();
    const ticker = createKiteTicker(apiKey, session.access_token, {
      onTick(instrumentToken, lastPrice) {
        if (instrumentToken !== token) return;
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
        const nowDate = new Date();
        const currentMin = nowDate.getMinutes();
        if (rbtLastMinuteRef.current !== currentMin) {
          if (rbtLastMinuteRef.current >= 0) {
            setRbtPrevMinuteOpen(rbtMinuteOpenRef.current);
            setRbtPrevMinuteHigh(rbtMinuteHighRef.current);
            setRbtPrevMinuteLow(rbtMinuteLowRef.current);
            setRbtPrevMinuteClose(rbtMinuteCloseRef.current);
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
        console.warn('[RBT WebSocket]', e?.message || e);
      },
    });
    rbtTickerRef.current = ticker;
    ticker.subscribe([token]);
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
    if (menu !== 'IBT' || !ibtSelectedInstrument || !session?.access_token || session?.demo) return;
    const key = ibtSelectedInstrument;
    const fetchIbt = () => {
      Promise.all([
        getQuoteLtp(session.access_token, [key]),
        getQuoteOhlc(session.access_token, [key]),
      ]).then(([ltpRes, ohlcRes]) => {
        if (ohlcRes?.[key]) setIbtOhlc(ohlcRes[key]);
        const ltp = ltpRes?.[key]?.last_price ?? ohlcRes?.[key]?.last_price;
        if (ltp != null) setIbtLtp(ltp);
      }).catch(() => {});
    };
    fetchIbt();
    const id = setInterval(fetchIbt, 5000);
    return () => clearInterval(id);
  }, [menu, ibtSelectedInstrument, session?.access_token, session?.demo]);

  useEffect(() => {
    if (menu !== 'GBT' || !gbtSelectedInstrument || !session?.access_token || session?.demo) return;
    const key = gbtSelectedInstrument;
    const fetchGbt = () => {
      Promise.all([
        getQuoteLtp(session.access_token, [key]),
        getQuoteOhlc(session.access_token, [key]),
      ]).then(([ltpRes, ohlcRes]) => {
        if (ohlcRes?.[key]) setGbtOhlc(ohlcRes[key]);
        const ltp = ltpRes?.[key]?.last_price ?? ohlcRes?.[key]?.last_price;
        if (ltp != null) setGbtLtp(ltp);
      }).catch(() => {});
    };
    fetchGbt();
    const id = setInterval(fetchGbt, 5000);
    return () => clearInterval(id);
  }, [menu, gbtSelectedInstrument, session?.access_token, session?.demo]);

  useEffect(() => {
    if (menu !== 'OBT' || !obtSelectedInstrument || !session?.access_token || session?.demo) return;
    const key = obtSelectedInstrument;
    const fetchObt = () => {
      Promise.all([
        getQuoteLtp(session.access_token, [key]),
        getQuoteOhlc(session.access_token, [key]),
      ]).then(([ltpRes, ohlcRes]) => {
        if (ohlcRes?.[key]) setObtOhlc(ohlcRes[key]);
        const ltp = ltpRes?.[key]?.last_price ?? ohlcRes?.[key]?.last_price;
        if (ltp != null) setObtLtp(ltp);
      }).catch(() => {});
    };
    fetchObt();
    const id = setInterval(fetchObt, 5000);
    return () => clearInterval(id);
  }, [menu, obtSelectedInstrument, session?.access_token, session?.demo]);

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
    if (menu !== 'IBT' || (ibtPhase !== 'watching' && ibtPhase !== 'eandw')) {
      if (ibtPollRef.current) clearInterval(ibtPollRef.current);
      ibtPollRef.current = null;
      return;
    }
    ibtConditionPoll();
    ibtPollRef.current = setInterval(ibtConditionPoll, IBT_POLL_MS);
    return () => {
      if (ibtPollRef.current) clearInterval(ibtPollRef.current);
      ibtPollRef.current = null;
    };
  }, [menu, ibtPhase, ibtConditionPoll]);

  useEffect(() => {
    if (menu !== 'IBTTest' || (ibtTestPhase !== 'watching' && ibtTestPhase !== 'eandw')) {
      if (ibtTestPollRef.current) clearInterval(ibtTestPollRef.current);
      ibtTestPollRef.current = null;
      return;
    }
    ibtTestConditionPoll();
    ibtTestPollRef.current = setInterval(ibtTestConditionPoll, IBT_POLL_MS);
    return () => {
      if (ibtTestPollRef.current) clearInterval(ibtTestPollRef.current);
      ibtTestPollRef.current = null;
    };
  }, [menu, ibtTestPhase, ibtTestConditionPoll]);

  useEffect(() => {
    if (gbtPhase !== 'watching' && gbtPhase !== 'eandw') {
      if (gbtPollRef.current) clearInterval(gbtPollRef.current);
      gbtPollRef.current = null;
      return;
    }
    if (session?.demo || !session?.access_token) return;
    gbtConditionPoll();
    gbtPollRef.current = setInterval(gbtConditionPoll, GBT_POLL_MS);
    return () => {
      if (gbtPollRef.current) clearInterval(gbtPollRef.current);
      gbtPollRef.current = null;
    };
  }, [gbtPhase, session?.demo, session?.access_token, gbtConditionPoll]);

  useEffect(() => {
    if (menu !== 'OBT' || (obtPhase !== 'watching' && obtPhase !== 'eandw')) {
      if (obtPollRef.current) clearInterval(obtPollRef.current);
      obtPollRef.current = null;
      return;
    }
    if (session?.demo || !session?.access_token) return;
    obtConditionPoll();
    obtPollRef.current = setInterval(obtConditionPoll, OBT_POLL_MS);
    return () => {
      if (obtPollRef.current) clearInterval(obtPollRef.current);
      obtPollRef.current = null;
    };
  }, [menu, obtPhase, session?.demo, session?.access_token, obtConditionPoll]);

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

  ibtLtpRef.current = ibtLtp;
  ibtTestLtpRef.current = ibtTestLtp;
  gbtLtpRef.current = gbtLtp;
  obtLtpRef.current = obtLtp;
  lbtLtpRef.current = lbtLtp;

  /** Fetch LTP for all OBT added instruments (for list display). */
  useEffect(() => {
    if (menu !== 'OBT' || obtAddedInstruments.length === 0) {
      if (menu !== 'OBT') setObtInstrumentsLtp({});
      return;
    }
    let cancelled = false;
    const keys = obtAddedInstruments.map((i) => i.key);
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
          setObtInstrumentsLtp(normalized);
        }
      } catch (e) {
        console.warn('[OBT LTP] Error:', e?.message || e);
      }
    };
    fetchAll();
    const id = setInterval(fetchAll, 5000);
    return () => { cancelled = true; clearInterval(id); };
  }, [menu, session?.access_token, session?.demo, obtAddedInstruments]);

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

  /** LBT test instrument: simulate price 150–800, update every 1s when enabled */
  useEffect(() => {
    if (menu !== 'LBT' || !lbtUseTestInstrument) return;
    const id = setInterval(() => {
      const delta = (Math.random() - 0.5) * 18;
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
            setLbtSoldPrice(ltp);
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
            setLbtSoldPrice(ltp);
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

  positionsRef.current = positions;
  holdingsRef.current = holdings;

  useEffect(() => {
    if (!pnlListenEnabled) {
      if (pnlListenIntervalRef.current) clearInterval(pnlListenIntervalRef.current);
      pnlListenIntervalRef.current = null;
      return;
    }
    const speakPnlText = () => {
      const pos = positionsRef.current;
      const hol = holdingsRef.current;
      if (!pos?.net?.length && !hol?.length) {
        setPnlSpeaking(true);
        Speech.speak('No positions or holdings.', { language: 'en-IN', rate: 0.9, onDone: () => setPnlSpeaking(false), onStopped: () => setPnlSpeaking(false) });
        return;
      }
      const positionsPnl = (pos?.net || []).reduce((sum, p) => sum + (Number(p.pnl) || 0), 0);
      const holdingsPnl = (hol || []).reduce((sum, h) => sum + (Number(h.pnl) || 0), 0);
      const totalPnl = positionsPnl + holdingsPnl;
      const parts = [];
      if (pos?.net?.length > 0) {
        const pStr = positionsPnl.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
        parts.push(`Positions P and L: ₹${pStr}. ${positionsPnl >= 0 ? 'Profit' : 'Loss'}.`);
      }
      if (hol?.length > 0) {
        const hStr = holdingsPnl.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
        parts.push(`Holdings P and L: ₹${hStr}. ${holdingsPnl >= 0 ? 'Profit' : 'Loss'}.`);
      }
      const tStr = totalPnl.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
      parts.push(`Total: ₹${tStr}. ${totalPnl >= 0 ? 'Profit' : 'Loss'}.`);
      setPnlSpeaking(true);
      Speech.speak(parts.join(' '), { language: 'en-IN', rate: 0.9, onDone: () => setPnlSpeaking(false), onStopped: () => setPnlSpeaking(false) });
    };
    speakPnlText();
    pnlListenIntervalRef.current = setInterval(speakPnlText, 20000);
    return () => {
      if (pnlListenIntervalRef.current) clearInterval(pnlListenIntervalRef.current);
      pnlListenIntervalRef.current = null;
    };
  }, [pnlListenEnabled]);

  const canExitAll = (exitAllProfitTarget.trim() ? Number(exitAllProfitTarget) > 0 : false) || (exitAllLossTarget.trim() ? Number(exitAllLossTarget) > 0 : false);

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

  if (loading && !profile) {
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

  const canIbtStart = menu === 'IBT' && ibtPhase === 'idle' && ibtSelectedInstrument && parseInt(ibtLot, 10) >= 1 && ibtTarget.trim() && ibtStopLoss.trim() && ibtBuyValue.trim() && ibtSellValue.trim();
  const canIbtTestStart = menu === 'IBTTest' && ibtTestPhase === 'idle' && ibtTestSelectedInstrument && parseInt(ibtTestLot, 10) >= 1 && ibtTestTarget.trim() && ibtTestStopLoss.trim() && ibtTestBuyValue.trim() && ibtTestSellValue.trim();
  const canGbtStart = menu === 'GBT' && gbtPhase === 'idle' && gbtSelectedInstrument && parseInt(gbtLot, 10) >= 1 && gbtTarget.trim() && gbtStopLoss.trim() && gbtBuyValue.trim() && gbtSellValue.trim();
  const canObtStart = menu === 'OBT' && obtPhase === 'idle' && obtSelectedInstrument && parseInt(obtLot, 10) >= 1 && obtTarget.trim() && obtStopLoss.trim() && obtBuyValue.trim() && obtSellValue.trim();
  const canLbtStart = menu === 'LBT' && lbtPhase === 'idle' && (lbtSelectedInstrument || lbtUseTestInstrument || lbtUseGiftNiftyForTest) && parseInt(lbtLot, 10) >= 1 && lbtTarget.trim() && lbtStopLoss.trim() && (lbtUseGiftNiftyForTest || lbtUseTestInstrument ? true : (lbtBuyValue.trim() && lbtSellValue.trim()));
  const showFabStart = canIbtStart || canIbtTestStart || canGbtStart || canObtStart || canLbtStart;

  const tradeSubMenus = subMenus?.filter((s) => ['IBT', 'IBTTest', 'GBT', 'OBT', 'LBT', 'RBT'].includes(s.key)) ?? [];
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
  const tradeSwipeHandlers = (tradeSubMenus.length >= 2 && (menu === 'IBT' || menu === 'IBTTest' || menu === 'GBT' || menu === 'OBT' || menu === 'LBT' || menu === 'RBT')) ? (tradeSwipeRef.current?.panHandlers ?? {}) : {};

  const handleFabStart = () => {
    if (canIbtStart) setIbtPhase('watching');
    else if (canIbtTestStart) setIbtTestPhase('watching');
    else if (canGbtStart) setGbtPhase('watching');
    else if (canObtStart) setObtPhase('watching');
    else if (canLbtStart) setLbtPhase('watching');
  };

  return (
    <View style={styles.container}>
      {/* Sticky header and sub-tabs */}
      <View style={styles.stickyHeader}>
        <View style={styles.header}>
          <View style={styles.titleRow}>
            <Text style={styles.title}>Tenaxa</Text>
            {session?.demo && (
              <View style={styles.demoBadge}><Text style={styles.demoBadgeText}>Demo</Text></View>
            )}
          </View>
          <TouchableOpacity onPress={handleLogout} style={styles.logoutBtn}>
            <Text style={styles.logoutBtnText}>Logout</Text>
          </TouchableOpacity>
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
      {/* Home: P&L compact + Quick Actions + Indices + Positions + Holdings + Suggestions */}
      {(menu === 'PNL') && (() => {
        const positionsPnl = (positions?.net || []).reduce((sum, p) => sum + (Number(p.pnl) || 0), 0);
        const holdingsPnl = (holdings || []).reduce((sum, h) => sum + (Number(h.pnl) || 0), 0);
        const totalPnl = positionsPnl + holdingsPnl;
        const speakPnl = () => {
          const parts = [];
          if (positions?.net?.length > 0) {
            const pStr = positionsPnl.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
            parts.push(`Positions P and L: ₹${pStr}. ${positionsPnl >= 0 ? 'Profit' : 'Loss'}.`);
          }
          if (holdings?.length > 0) {
            const hStr = holdingsPnl.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
            parts.push(`Holdings P and L: ₹${hStr}. ${holdingsPnl >= 0 ? 'Profit' : 'Loss'}.`);
          }
          const tStr = totalPnl.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
          parts.push(`Total: ₹${tStr}. ${totalPnl >= 0 ? 'Profit' : 'Loss'}.`);
          setPnlSpeaking(true);
          Speech.speak(parts.join(' '), { language: 'en-IN', rate: 0.9, onDone: () => setPnlSpeaking(false), onStopped: () => setPnlSpeaking(false) });
        };
        const speakEmpty = () => {
          setPnlSpeaking(true);
          Speech.speak('No positions or holdings. P and L will appear when you have positions.', { language: 'en-IN', rate: 0.9, onDone: () => setPnlSpeaking(false), onStopped: () => setPnlSpeaking(false) });
        };
        const filteredPositions = (positions?.net || []).filter((p) => Number(p.quantity) !== 0);
        const filteredHoldings = holdings || [];
        const POSITIONS_PREVIEW = 5;
        const HOLDINGS_PREVIEW = 5;
        const positionsToShow = positionsExpanded ? filteredPositions : filteredPositions.slice(0, POSITIONS_PREVIEW);
        const holdingsToShow = holdingsExpanded ? filteredHoldings : filteredHoldings.slice(0, HOLDINGS_PREVIEW);
        const hasMorePositions = filteredPositions.length > POSITIONS_PREVIEW;
        const hasMoreHoldings = filteredHoldings.length > HOLDINGS_PREVIEW;
        const suggestion = nifty50ClosureSuggestion || giftNiftySuggestion;

        return (
          <>
            {/* 1. Compact P&L Summary */}
            <View style={styles.homePnlCompact}>
              <Text style={styles.homePnlLabel}>P&L</Text>
              <Text style={[styles.homePnlTotal, totalPnl >= 0 ? styles.pnlPositive : styles.pnlNegative]}>
                ₹{totalPnl.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
              </Text>
              {positions?.net?.length > 0 && (
                <Text style={styles.homePnlSub}>Pos ₹{positionsPnl.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</Text>
              )}
              {holdings?.length > 0 && (
                <Text style={styles.homePnlSub}>Hold ₹{holdingsPnl.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</Text>
              )}
              {!positions?.net?.length && !holdings?.length && (
                <Text style={styles.homePnlSub}>No positions</Text>
              )}
            </View>

            {/* 2. Quick Actions */}
            <View style={styles.quickActionsRow}>
              {pnlSpeaking ? (
                <TouchableOpacity accessibilityLabel="Stop PNL audio" accessibilityRole="button" onPress={() => { Speech.stop(); setPnlSpeaking(false); }} style={styles.quickActionBtnStop}>
                  <Text style={styles.quickActionTextStop}>Stop</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity accessibilityLabel="Listen to PNL summary" accessibilityRole="button" onPress={positions?.net?.length > 0 || holdings?.length > 0 ? speakPnl : speakEmpty} style={styles.quickActionBtn}>
                  <Text style={styles.quickActionText}>🎤 Listen</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity accessibilityLabel="Refresh data" accessibilityRole="button" onPress={() => load(true)} style={styles.quickActionBtn} disabled={refreshing}>
                {refreshing ? <ActivityIndicator size="small" color="#387ED1" /> : <Text style={styles.quickActionText}>↻ Refresh</Text>}
              </TouchableOpacity>
            </View>
            {lastUpdatedTimeStr != null && (
              <Text style={styles.lastUpdatedText}>Updated {lastUpdatedTimeStr}</Text>
            )}

            {/* 3. Indices Strip (horizontal) */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.indicesStrip} contentContainerStyle={styles.indicesStripContent}>
              {indicesLtp ? (
                <>
                  <View style={styles.indexChip}>
                    <Text style={styles.indexChipLabel}>Nifty 50</Text>
                    <Text style={styles.indexChipPrice}>₹{(indicesLtp[INDEX_KEYS.NIFTY]?.last_price ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</Text>
                  </View>
                  <View style={styles.indexChip}>
                    <Text style={styles.indexChipLabel}>Sensex</Text>
                    <Text style={styles.indexChipPrice}>₹{(indicesLtp[INDEX_KEYS.SENSEX]?.last_price ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</Text>
                  </View>
                  <View style={styles.indexChip}>
                    <Text style={styles.indexChipLabel}>GIFT NIFTY</Text>
                    <Text style={styles.indexChipPrice}>₹{(indicesLtp[INDEX_KEYS.GIFT_NIFTY]?.last_price ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</Text>
                  </View>
                </>
              ) : (
                <>
                  <View style={[styles.indexChip, styles.skeleton]}>
                    <View style={[styles.skeletonBar, { width: 50, marginBottom: 4 }]} />
                    <View style={[styles.skeletonBar, { width: 70 }]} />
                  </View>
                  <View style={[styles.indexChip, styles.skeleton]}>
                    <View style={[styles.skeletonBar, { width: 50, marginBottom: 4 }]} />
                    <View style={[styles.skeletonBar, { width: 70 }]} />
                  </View>
                  <View style={[styles.indexChip, styles.skeleton]}>
                    <View style={[styles.skeletonBar, { width: 70, marginBottom: 4 }]} />
                    <View style={[styles.skeletonBar, { width: 70 }]} />
                  </View>
                </>
              )}
            </ScrollView>

            {/* 4. Positions (5 max, See all) */}
            {filteredPositions.length > 0 && (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Positions ({filteredPositions.length}) · <Text style={[positionsPnl >= 0 ? styles.pnlPositive : styles.pnlNegative, { fontWeight: '600' }]}>₹{positionsPnl.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</Text></Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={isNarrow} contentContainerStyle={isNarrow ? { minWidth: 320 } : undefined}>
                <View style={{ minWidth: isNarrow ? 320 : undefined }}>
                <View style={styles.positionHeader}>
                  <Text style={styles.positionHeaderSymbol}>Symbol</Text>
                  <Text style={styles.positionHeaderQty}>Qty</Text>
                  <Text style={styles.positionHeaderPrice}>Avg / LTP</Text>
                  <Text style={styles.positionHeaderPnl}>P&L</Text>
                </View>
                {positionsToShow.map((p) => {
                  const pnl = Number(p.pnl) || 0;
                  return (
                    <View key={`${p.tradingsymbol}-${p.exchange}`} style={styles.positionRow}>
                      <Text style={styles.positionSymbol} numberOfLines={1}>{p.tradingsymbol}</Text>
                      <Text style={styles.positionQty}>{p.quantity}</Text>
                      <Text style={styles.positionPrice}>
                        {Number(p.average_price || 0).toFixed(1)} / {Number(p.last_price || 0).toFixed(1)}
                      </Text>
                      <Text style={[styles.positionPnl, pnl >= 0 ? styles.pnlPositive : styles.pnlNegative]}>
                        ₹{(pnl).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                      </Text>
                    </View>
                  );
                })}
                </View>
                </ScrollView>
                {hasMorePositions && (
                  <TouchableOpacity onPress={() => setPositionsExpanded(!positionsExpanded)} style={styles.seeAllBtn}>
                    <Text style={styles.seeAllBtnText}>{positionsExpanded ? 'Show less' : `See all (${filteredPositions.length})`}</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}

            {/* 5. Holdings (5 max, See all) */}
            {filteredHoldings.length > 0 && (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Holdings ({filteredHoldings.length})</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={isNarrow} contentContainerStyle={isNarrow ? { minWidth: 320 } : undefined}>
                <View style={{ minWidth: isNarrow ? 320 : undefined }}>
                <View style={styles.positionHeader}>
                  <Text style={styles.positionHeaderSymbol}>Symbol</Text>
                  <Text style={styles.positionHeaderQty}>Qty</Text>
                  <Text style={styles.positionHeaderPrice}>Avg / LTP</Text>
                  <Text style={styles.positionHeaderPnl}>P&L</Text>
                </View>
                {holdingsToShow.map((h) => {
                  const pnl = Number(h.pnl) || 0;
                  return (
                    <View key={`${h.tradingsymbol}-${h.exchange}`} style={styles.positionRow}>
                      <Text style={styles.positionSymbol} numberOfLines={1}>{h.tradingsymbol}</Text>
                      <Text style={styles.positionQty}>{h.quantity}</Text>
                      <Text style={styles.positionPrice}>
                        {Number(h.average_price || 0).toFixed(1)} / {Number(h.last_price || 0).toFixed(1)}
                      </Text>
                      <Text style={[styles.positionPnl, pnl >= 0 ? styles.pnlPositive : styles.pnlNegative]}>
                        ₹{(pnl).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                      </Text>
                    </View>
                  );
                })}
                </View>
                </ScrollView>
                {hasMoreHoldings && (
                  <TouchableOpacity onPress={() => setHoldingsExpanded(!holdingsExpanded)} style={styles.seeAllBtn}>
                    <Text style={styles.seeAllBtnText}>{holdingsExpanded ? 'Show less' : `See all (${filteredHoldings.length})`}</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}

            {/* 6. Suggestions / Market bias */}
            {suggestion && (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>{nifty50ClosureSuggestion ? 'Nifty 50' : 'GIFT NIFTY'} – bias</Text>
                <View style={styles.suggestionRow}>
                  <Text style={[
                    styles.suggestionBias,
                    suggestion.bias === 'Bullish' && styles.suggestionBiasBullish,
                    suggestion.bias === 'Bearish' && styles.suggestionBiasBearish,
                  ]}>
                    {suggestion.bias}
                  </Text>
                  {typeof suggestion.pctChange === 'number' && (
                    <Text style={[styles.suggestionPct, (suggestion.pctChange ?? 0) >= 0 ? styles.suggestionPctUp : styles.suggestionPctDown]}>
                      {(suggestion.pctChange >= 0 ? '+' : '') + suggestion.pctChange.toFixed(2)}%
                    </Text>
                  )}
                </View>
                <Text style={styles.suggestionMessage}>{suggestion.message}</Text>
              </View>
            )}
          </>
        );
      })()}

      {menu === 'PNL' && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Voice & Listen</Text>
          <Text style={styles.rowSmall}>Enable options to hear PNL and use voice commands.</Text>
          <View style={styles.voiceToggleRow}>
            <Text style={styles.label}>Auto PNL (every 20 sec)</Text>
            <TouchableOpacity
              style={[styles.toggleBtn, pnlListenEnabled && styles.toggleBtnActive]}
              onPress={async () => {
                const next = !pnlListenEnabled;
                setPnlListenEnabled(next);
                await savePnlListenEnabled(next);
              }}
            >
              <Text style={[styles.toggleBtnText, pnlListenEnabled && styles.toggleBtnTextActive]}>{pnlListenEnabled ? 'ON' : 'OFF'}</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.voiceToggleRow}>
            <Text style={styles.label}>Voice: say "exit" to exit all</Text>
            <TouchableOpacity
              style={[styles.toggleBtn, voiceCommandEnabled && styles.toggleBtnActive]}
              onPress={async () => {
                const next = !voiceCommandEnabled;
                setVoiceCommandEnabled(next);
                await saveVoiceCommandEnabled(next);
              }}
            >
              <Text style={[styles.toggleBtnText, voiceCommandEnabled && styles.toggleBtnTextActive]}>{voiceCommandEnabled ? 'ON' : 'OFF'}</Text>
            </TouchableOpacity>
          </View>
          {voiceCommandEnabled && (
            <Text style={[styles.voiceCommandMessage, styles.voiceCommandMicActive]}>Mic active – listening for "exit"</Text>
          )}
          {voiceCommandMessage != null && (
            <Text style={[styles.voiceCommandMessage, voiceCommandMessage.startsWith('Command recognised') && styles.voiceCommandMessageSuccess]}>
              {voiceCommandMessage}
            </Text>
          )}
        </View>
      )}

      {menu === 'PNL' && (
        <View style={styles.card}>
          <TouchableOpacity style={styles.stepperSectionHeader} onPress={() => setExitAllCollapsed(!exitAllCollapsed)}>
            <Text style={styles.cardTitle}>Exit all positions when criteria met</Text>
            <Text style={styles.stepperChevron}>{exitAllCollapsed ? '▶' : '▼'}</Text>
          </TouchableOpacity>
          {!exitAllCollapsed && (
          <>
          <Text style={styles.rowSmall}>Set a profit or loss target (₹). When total positions P&L meets the criteria, all open positions are closed with market orders.</Text>
          {session?.demo && <Text style={styles.demoNote}>Exit-all runs only with a live Zerodha session.</Text>}
          <Text style={styles.label}>Exit when profit ≥ (₹)</Text>
          <TextInput
            accessibilityLabel="Exit when profit greater than or equal to amount in rupees"
            style={styles.input}
            value={exitAllProfitTarget}
            onChangeText={setExitAllProfitTarget}
            keyboardType="number-pad"
            placeholder="e.g. 500"
          />
          <Text style={styles.label}>Exit when loss ≥ (₹)</Text>
          <TextInput
            accessibilityLabel="Exit when loss greater than or equal to amount in rupees"
            style={styles.input}
            value={exitAllLossTarget}
            onChangeText={setExitAllLossTarget}
            keyboardType="number-pad"
            placeholder="e.g. 300"
          />
          {exitAllTotalPnl != null && (
            <Text style={[styles.exitAllPnl, exitAllTotalPnl >= 0 ? styles.pnlPositive : styles.pnlNegative]}>
              Total P&L: ₹{exitAllTotalPnl.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
            </Text>
          )}
          <Text style={styles.rowSmall}>{exitAllStatus}</Text>
          {exitingAll && <ActivityIndicator size="small" color="#387ED1" style={styles.loader} />}
          <TouchableOpacity
            accessibilityLabel={watchingExitAll ? 'Stop watching exit all' : 'Start watching exit all when criteria met'}
            accessibilityRole="button"
            style={[styles.watchBtn, watchingExitAll && styles.watchBtnActive, (!canExitAll || session?.demo) && styles.watchBtnDisabled]}
            onPress={() => setWatchingExitAll(!watchingExitAll)}
            disabled={!canExitAll || exitingAll || session?.demo}
          >
            <Text style={[styles.watchBtnText, watchingExitAll && styles.watchBtnTextActive]}>
              {watchingExitAll ? 'Stop watching' : 'Start watching (exit all)'}
            </Text>
          </TouchableOpacity>
          </>
          )}
        </View>
      )}

      {menu === 'Profile' && profile && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Profile</Text>
          <Text style={styles.row}>{profile.user_name}</Text>
          <Text style={styles.rowSmall}>{profile.email}</Text>
          <Text style={styles.rowSmall}>User ID: {profile.user_id}</Text>
          <Text style={styles.rowSmall}>Broker: {profile.broker}</Text>
        </View>
      )}

      {menu === 'Profile' && indicesLtp && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Indices</Text>
          <View style={styles.indexRow}>
            <Text style={styles.indexName}>Nifty 50</Text>
            <Text style={styles.indexPrice}>
              ₹{(indicesLtp[INDEX_KEYS.NIFTY]?.last_price ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </Text>
          </View>
          <View style={styles.indexRow}>
            <Text style={styles.indexName}>GIFT NIFTY (Futures)</Text>
            <Text style={styles.indexPrice}>
              ₹{(indicesLtp[INDEX_KEYS.GIFT_NIFTY]?.last_price ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </Text>
          </View>
          <View style={styles.indexRow}>
            <Text style={styles.indexName}>Sensex</Text>
            <Text style={styles.indexPrice}>
              ₹{(indicesLtp[INDEX_KEYS.SENSEX]?.last_price ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </Text>
          </View>
        </View>
      )}

      {menu === 'Profile' && giftNiftySuggestion && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>GIFT NIFTY – Next move</Text>
          <View style={styles.suggestionRow}>
            <Text style={[
              styles.suggestionBias,
              giftNiftySuggestion.bias === 'Bullish' && styles.suggestionBiasBullish,
              giftNiftySuggestion.bias === 'Bearish' && styles.suggestionBiasBearish,
            ]}>
              {giftNiftySuggestion.bias}
            </Text>
            {typeof giftNiftySuggestion.pctChange === 'number' && (
              <Text style={[
                styles.suggestionPct,
                (giftNiftySuggestion.pctChange ?? 0) >= 0 ? styles.suggestionPctUp : styles.suggestionPctDown,
              ]}>
                {(giftNiftySuggestion.pctChange >= 0 ? '+' : '') + giftNiftySuggestion.pctChange.toFixed(2)}%
              </Text>
            )}
          </View>
          <Text style={styles.suggestionMessage}>{giftNiftySuggestion.message}</Text>
          {indicesLtp?.[INDEX_KEYS.NIFTY]?.last_price != null && (() => {
            const suggested = getSuggestedNiftyStrikes(giftNiftySuggestion.bias, indicesLtp[INDEX_KEYS.NIFTY].last_price);
            if (suggested.length === 0) return null;
            return (
              <View style={styles.suggestedStrikesBlock}>
                <Text style={styles.suggestedStrikesTitle}>Suggested strikes (this week)</Text>
                {suggested.map((s) => (
                  <Text key={`${s.strike}-${s.type}`} style={styles.suggestedStrike}>
                    • {s.label}
                  </Text>
                ))}
              </View>
            );
          })()}
        </View>
      )}

      {menu === 'Profile' && indexOptionsLtp && Object.keys(indexOptionsLtp).length > 0 && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Index options (this week)</Text>
          <View style={styles.optionTable}>
            {Object.entries(indexOptionsLtp).map(([key, data]) => {
              const symbol = key.replace(/^NFO:/, '');
              return (
                <View key={key} style={styles.optionRow}>
                  <Text style={styles.optionSymbol} numberOfLines={1}>{symbol}</Text>
                  <Text style={styles.optionPrice}>
                    ₹{Number(data?.last_price ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>
      )}

      {menu === 'Indicies' && (
        <View style={styles.card}>
          <View style={styles.suggestedTradesHeader}>
            <Text style={styles.cardTitle}>Suggested trades (cached)</Text>
            <Text style={styles.hint}>Choose index. New suggestion every 5 min. Latest on top. One strike per suggestion. Strike LTP shown.</Text>
            <Text style={styles.label}>Index</Text>
            <View style={styles.typeRow}>
              <TouchableOpacity
                style={[styles.typeBtn, suggestedTradeIndex === 'NIFTY' && styles.typeBtnActive]}
                onPress={() => {
                  setSuggestedTradeIndex('NIFTY');
                  setLotToTrade(String(OPTION_LOT_SIZE.NIFTY ?? 25));
                }}
              >
                <Text style={[styles.typeBtnText, suggestedTradeIndex === 'NIFTY' && styles.typeBtnTextActive]}>Nifty 50</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.typeBtn, suggestedTradeIndex === 'SENSEX' && styles.typeBtnActive]}
                onPress={() => {
                  setSuggestedTradeIndex('SENSEX');
                  setLotToTrade(String(OPTION_LOT_SIZE.SENSEX ?? 10));
                }}
              >
                <Text style={[styles.typeBtnText, suggestedTradeIndex === 'SENSEX' && styles.typeBtnTextActive]}>SENSEX</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.label}>Target points to capture</Text>
            <TextInput
              style={styles.input}
              value={targetPointsToCapture}
              onChangeText={setTargetPointsToCapture}
              keyboardType="number-pad"
              placeholder="e.g. 10"
            />
            <Text style={styles.label}>Lot to trade</Text>
            <TextInput
              style={styles.input}
              value={lotToTrade}
              onChangeText={setLotToTrade}
              keyboardType="number-pad"
              placeholder={suggestedTradeIndex === 'SENSEX' ? 'e.g. 20' : 'e.g. 25'}
            />
            {suggestedTrades.filter((t) => (t.indexKey || 'NIFTY') === suggestedTradeIndex).length > 0 && (
              <TouchableOpacity
                style={styles.clearAllBtn}
                onPress={async () => {
                  await clearSuggestedTrades();
                  setSuggestedTrades([]);
                }}
              >
                <Text style={styles.clearAllBtnText}>Clear all</Text>
              </TouchableOpacity>
            )}
          </View>
          {(() => {
            const filtered = suggestedTrades.filter((t) => (t.indexKey || 'NIFTY') === suggestedTradeIndex);
            if (filtered.length === 0) {
              return (
                <Text style={styles.rowSmall}>
                  {suggestedTrades.length === 0
                    ? 'No suggested trades yet. First suggestion in ~2s, then every 5 min.'
                    : `No ${getIndexDisplayName(suggestedTradeIndex)} suggestions yet. Switch index or wait for next 5-min update.`}
                </Text>
              );
            }
            return filtered.map((t) => {
              const singleStrike = t.suggestedStrikes?.[0];
              return (
                <View key={t.id} style={styles.suggestedTradeItem}>
                  <View style={styles.suggestedTradeItemHeader}>
                    <Text style={styles.suggestedTradeTime}>
                      {t.createdAt ? new Date(t.createdAt).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' }) : '—'}
                    </Text>
                    <Text style={styles.indexTag}>{getIndexDisplayName(t.indexKey || 'NIFTY')}</Text>
                    <Text style={[
                      styles.suggestionBias,
                      t.bias === 'Bullish' && styles.suggestionBiasBullish,
                      t.bias === 'Bearish' && styles.suggestionBiasBearish,
                    ]}>
                      {t.bias}
                    </Text>
                    {typeof t.pctChange === 'number' && (
                      <Text style={[styles.suggestionPct, (t.pctChange ?? 0) >= 0 ? styles.suggestionPctUp : styles.suggestionPctDown]}>
                        {(t.pctChange >= 0 ? '+' : '') + t.pctChange.toFixed(2)}%
                      </Text>
                    )}
                  </View>
                  <Text style={styles.suggestionMessage}>{t.message}</Text>
                  {t.open != null && t.last != null && (
                    <Text style={styles.rowSmall}>
                      Open: ₹{Number(t.open).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      {' · '}
                      Last: ₹{Number(t.last).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </Text>
                  )}
                  {singleStrike && (() => {
                    const instKey = getOptionInstrumentKey(t.indexKey || 'NIFTY', singleStrike.strike, singleStrike.type);
                    const ltp = suggestedStrikeLtps[instKey]?.last_price;
                    const instrumentLabel = formatOptionDisplayLabel(t.indexKey || 'NIFTY', singleStrike.strike, singleStrike.type);
                    return (
                      <View style={styles.singleStrikeRow}>
                        <View>
                          <Text style={styles.suggestedStrike}>
                            {instrumentLabel}
                            {ltp != null && ` · LTP ₹${Number(ltp).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                          </Text>
                        </View>
                        <TouchableOpacity
                          style={styles.buyBtn}
                          onPress={() => handleBuySuggestedTrade(t)}
                          disabled={session?.demo}
                        >
                          <Text style={styles.buyBtnText}>Buy</Text>
                        </TouchableOpacity>
                      </View>
                    );
                  })()}
                </View>
              );
            });
          })()}
        </View>
      )}

      {menu === 'Indicies' && (() => {
        const indexLtpKey = suggestedTradeIndex === 'SENSEX' ? INDEX_KEYS.SENSEX : INDEX_KEYS.NIFTY;
        const currentSuggestion = suggestedTradeIndex === 'SENSEX' ? sensexClosureSuggestion : nifty50ClosureSuggestion;
        const indexLtp = indicesLtp?.[indexLtpKey]?.last_price ?? currentSuggestion?.last;
        const bias = currentSuggestion?.bias ?? 'Neutral';
        const singleStrike = indexLtp != null ? getSuggestedSingleStrike(suggestedTradeIndex, bias, indexLtp) : null;
        const indexName = getIndexDisplayName(suggestedTradeIndex);
        return (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{indexName} – Current (today&apos;s closure)</Text>
            <Text style={styles.hint}>Live bias. One strike. Strike LTP shown. Cached suggestions above update every 5 min.</Text>
            {!currentSuggestion ? (
              <Text style={styles.rowSmall}>{indexName} data not loaded. Pull to refresh.</Text>
            ) : (
              <>
                {(currentSuggestion.open != null || currentSuggestion.last != null) && (
                  <View style={styles.indexRow}>
                    <Text style={styles.rowSmall}>
                      Day&apos;s open: ₹{Number(currentSuggestion.open ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      {' · '}
                      Current: ₹{Number(currentSuggestion.last ?? indexLtp ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </Text>
                  </View>
                )}
                <View style={styles.suggestionRow}>
                  <Text style={[
                    styles.suggestionBias,
                    currentSuggestion.bias === 'Bullish' && styles.suggestionBiasBullish,
                    currentSuggestion.bias === 'Bearish' && styles.suggestionBiasBearish,
                  ]}>
                    {currentSuggestion.bias}
                  </Text>
                  {typeof currentSuggestion.pctChange === 'number' && (
                    <Text style={[
                      styles.suggestionPct,
                      (currentSuggestion.pctChange ?? 0) >= 0 ? styles.suggestionPctUp : styles.suggestionPctDown,
                    ]}>
                      {(currentSuggestion.pctChange >= 0 ? '+' : '') + currentSuggestion.pctChange.toFixed(2)}%
                    </Text>
                  )}
                </View>
                <Text style={styles.suggestionMessage}>{currentSuggestion.message}</Text>
              </>
            )}
            {singleStrike && (() => {
              const instKey = getOptionInstrumentKey(suggestedTradeIndex, singleStrike.strike, singleStrike.type);
              const ltp = suggestedStrikeLtps[instKey]?.last_price;
              const instrumentLabel = formatOptionDisplayLabel(suggestedTradeIndex, singleStrike.strike, singleStrike.type);
              return (
                <View style={styles.suggestedStrikesBlock}>
                  <Text style={styles.suggestedStrikesTitle}>Suggested strike (this week)</Text>
                  <Text style={styles.suggestedStrike}>
                    • {instrumentLabel}
                    {ltp != null && ` · LTP ₹${Number(ltp).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                  </Text>
                </View>
              );
            })()}
          </View>
        );
      })()}

      {menu === 'Indicies' && !nifty50ClosureSuggestion && !loading && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Indicies</Text>
          <Text style={styles.rowSmall}>No Nifty 50 data yet. Pull to refresh or check connection.</Text>
        </View>
      )}

      {menu === 'VoiceTrade' && navigation && (
        <TouchableOpacity
          style={styles.voiceCard}
          onPress={() => navigation.navigate('VoiceTrade')}
          activeOpacity={0.8}
        >
          <Text style={styles.voiceCardTitle}>🎤 Voice trade</Text>
          <Text style={styles.voiceCardSub}>Place buy/sell orders by voice or text. Tap to open.</Text>
        </TouchableOpacity>
      )}

      {menu === 'AutoTrade' && (
        <AutoTradeContent session={session} />
      )}

      {menu === 'ClearData' && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Clear suggested and added</Text>
          <Text style={styles.rowSmall}>Remove all suggested trades (cached) and all added instruments from Nifty Indicies, IBT, IBT-test, GBT, OBT, LBT, and RBT. This cannot be undone.</Text>
          <TouchableOpacity
            style={[styles.clearAllBtn, { marginTop: 12, alignSelf: 'flex-start' }]}
            onPress={() => {
              Alert.alert(
                'Clear all?',
                'Clear all suggested trades and added instruments (Nifty, IBT, IBT-test, GBT, OBT, LBT, RBT)?',
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Clear all',
                    style: 'destructive',
                    onPress: async () => {
                      await clearSuggestedTrades();
                      setSuggestedTrades([]);
                      setAddedInstrumentsState([]);
                      await setAddedInstruments([]);
                      setSelectedInstrumentKey(null);
                      setIbtAddedInstrumentsState([]);
                      await setIbtAddedInstruments([]);
                      setIbtSelectedInstrument(null);
                      setIbtTestAddedInstrumentsState([]);
                      await setIbtTestAddedInstruments([]);
                      setIbtTestSelectedInstrument(null);
                      setGbtAddedInstrumentsState([]);
                      await setGbtAddedInstruments([]);
                      setGbtSelectedInstrument(null);
                      setObtAddedInstrumentsState([]);
                      await setObtAddedInstruments([]);
                      setObtSelectedInstrument(null);
                      setLbtAddedInstrumentsState([]);
                      await setLbtAddedInstruments([]);
                      setLbtSelectedInstrument(null);
                      setRbtAddedInstrumentsState([]);
                      await setRbtAddedInstruments([]);
                      setRbtSelectedInstrument(null);
                    },
                  },
                ]
              );
            }}
          >
            <Text style={styles.clearAllBtnText}>Clear all suggested and added</Text>
          </TouchableOpacity>
        </View>
      )}

      {menu === 'Theme' && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Color theme</Text>
          <Text style={styles.rowSmall}>Tap a theme to apply. Choice is saved.</Text>
          <View style={styles.themeGrid}>
            {Object.entries(THEMES).map(([key, t]) => (
              <TouchableOpacity
                key={key}
                style={[
                  styles.themeOption,
                  themeKey === key && styles.themeOptionActive,
                ]}
                onPress={async () => {
                  setThemeKey(key);
                  await saveTheme(key);
                }}
              >
                <View style={styles.themeSwatches}>
                  <View style={[styles.themeSwatch, { backgroundColor: t.primary }]} />
                  <View style={[styles.themeSwatch, { backgroundColor: t.success }]} />
                  <View style={[styles.themeSwatch, { backgroundColor: t.background }]} />
                  <View style={[styles.themeSwatch, { backgroundColor: t.card, borderWidth: 1, borderColor: t.border }]} />
                </View>
                <Text style={[styles.themeOptionLabel, themeKey === key && styles.themeOptionLabelActive]}>
                  {t.name}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      )}

      {menu === 'MarketNews' && (
        <View style={styles.card}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <Text style={styles.cardTitle}>Market news</Text>
            <TouchableOpacity
              onPress={() => {
                setMarketNewsError(null);
                setMarketNewsLoading(true);
                fetchMarketNews()
                  .then((list) => setMarketNews(Array.isArray(list) ? list : []))
                  .catch((e) => { setMarketNewsError(e.message || 'Failed to load news'); setMarketNews([]); })
                  .finally(() => setMarketNewsLoading(false));
              }}
              disabled={marketNewsLoading}
            >
              <Text style={[styles.clearAllBtnText, { color: '#387ED1' }]}>Refresh</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.hint}>Latest market-impacting news from Yahoo Finance, ET, MoneyControl. Tap to open.</Text>
          {marketNewsLoading && (
            <View>
              {[1, 2, 3, 4].map((i) => (
                <View key={i} style={styles.skeletonRow}>
                  <View style={[styles.skeletonBar, { flex: 1, height: 16 }]} />
                  <View style={[styles.skeletonBar, { width: 60, height: 12 }]} />
                </View>
              ))}
            </View>
          )}
          {marketNewsError && (
            <Text style={styles.demoNote}>{marketNewsError}</Text>
          )}
          {!marketNewsLoading && marketNews.length > 0 && (
            <ScrollView style={{ maxHeight: 400 }} nestedScrollEnabled showsVerticalScrollIndicator>
              {marketNews.map((item, i) => (
                <TouchableOpacity
                  key={`${i}-${item.link || item.title}`}
                  style={styles.newsItem}
                  onPress={() => item.link && Linking.openURL(item.link)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.newsTitle} numberOfLines={2}>{item.title}</Text>
                  <View style={styles.newsMeta}>
                    <Text style={styles.newsSource}>{item.source}</Text>
                    {item.date && (
                      <Text style={styles.newsDate}>
                        {item.date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                      </Text>
                    )}
                  </View>
                  {item.description ? (
                    <Text style={styles.newsDesc} numberOfLines={2}>{item.description}</Text>
                  ) : null}
                </TouchableOpacity>
              ))}
            </ScrollView>
          )}
          {!marketNewsLoading && !marketNewsError && marketNews.length === 0 && (
            <Text style={styles.rowSmall}>No news loaded. Pull to refresh or check connection.</Text>
          )}
        </View>
      )}

      {/* Trade tab: Positions, Holdings, Voice & Listen – shown once for IBT/IBT-test/GBT */}
      {(menu === 'IBT' || menu === 'IBTTest' || menu === 'GBT' || menu === 'OBT' || menu === 'LBT' || menu === 'RBT') && positions?.net?.length > 0 && (() => {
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

      {(menu === 'IBT' || menu === 'IBTTest' || menu === 'GBT' || menu === 'OBT' || menu === 'LBT') && holdings?.length > 0 && (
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

      {(menu === 'IBT' || menu === 'IBTTest' || menu === 'GBT' || menu === 'OBT' || menu === 'LBT') && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Voice & Listen</Text>
          <Text style={styles.rowSmall}>Enable options to hear PNL and use voice commands.</Text>
          <View style={styles.voiceToggleRow}>
            <Text style={styles.label}>Auto PNL (every 20 sec)</Text>
            <TouchableOpacity
              style={[styles.toggleBtn, pnlListenEnabled && styles.toggleBtnActive]}
              onPress={async () => {
                const next = !pnlListenEnabled;
                setPnlListenEnabled(next);
                await savePnlListenEnabled(next);
              }}
            >
              <Text style={[styles.toggleBtnText, pnlListenEnabled && styles.toggleBtnTextActive]}>{pnlListenEnabled ? 'ON' : 'OFF'}</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.voiceToggleRow}>
            <Text style={styles.label}>Voice: say "exit" to exit all</Text>
            <TouchableOpacity
              style={[styles.toggleBtn, voiceCommandEnabled && styles.toggleBtnActive]}
              onPress={async () => {
                const next = !voiceCommandEnabled;
                setVoiceCommandEnabled(next);
                await saveVoiceCommandEnabled(next);
              }}
            >
              <Text style={[styles.toggleBtnText, voiceCommandEnabled && styles.toggleBtnTextActive]}>{voiceCommandEnabled ? 'ON' : 'OFF'}</Text>
            </TouchableOpacity>
          </View>
          {voiceCommandEnabled && (
            <Text style={[styles.voiceCommandMessage, styles.voiceCommandMicActive]}>Mic active – listening for "exit"</Text>
          )}
          {voiceCommandMessage != null && (
            <Text style={[styles.voiceCommandMessage, voiceCommandMessage.startsWith('Command recognised') && styles.voiceCommandMessageSuccess]}>
              {voiceCommandMessage}
            </Text>
          )}
        </View>
      )}

      {menu === 'IBT' && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>IBT</Text>

          {/* Stepper */}
          <View style={styles.stepperRow}>
            <View style={styles.stepperItem}>
              <View style={[styles.stepperNumCircle, styles.stepperNumDone]}><Text style={styles.stepperNumText}>1</Text></View>
              <Text style={styles.stepperLabel}>Instrument</Text>
            </View>
            <View style={[styles.stepperConnector, ibtSelectedInstrument && styles.stepperConnectorDone]} />
            <View style={styles.stepperItem}>
              <View style={[styles.stepperNumCircle, ibtSelectedInstrument && styles.stepperNumDone]}><Text style={[styles.stepperNumText, !ibtSelectedInstrument && styles.stepperNumTextInactive]}>2</Text></View>
              <Text style={styles.stepperLabel}>Conditions</Text>
            </View>
            <View style={[styles.stepperConnector, ibtPhase !== 'idle' && styles.stepperConnectorDone]} />
            <View style={styles.stepperItem}>
              <View style={[styles.stepperNumCircle, ibtPhase !== 'idle' && styles.stepperNumActive]}><Text style={[styles.stepperNumText, ibtPhase === 'idle' && styles.stepperNumTextInactive]}>3</Text></View>
              <Text style={styles.stepperLabel}>Review</Text>
            </View>
          </View>

          {/* Step 1: Instrument */}
          <View style={styles.stepperSection}>
            <Text style={styles.stepperSectionTitle}>1. Instrument</Text>
            <View style={styles.addOptionBlock}>
              <Text style={styles.suggestedStrikesTitle}>Fetch & Add instrument</Text>
            <Text style={styles.rowSmall}>Enter symbol (e.g. NFO:NIFTY24FEB25800CE) and tap Fetch & Add.</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8, marginBottom: 4 }}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                value={ibtAddInput}
                onChangeText={(t) => { setIbtAddInput(t); setIbtAddError(null); }}
                placeholder="NFO:NIFTY24FEB25800CE"
                autoCapitalize="characters"
                editable={!ibtAddLoading}
              />
              <TouchableOpacity
                accessibilityLabel="Fetch and add instrument"
                accessibilityRole="button"
                style={[styles.buyBtn, ibtAddLoading && styles.watchBtnDisabled]}
                onPress={handleIbtAddOption}
                disabled={ibtAddLoading}
              >
                {ibtAddLoading ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.buyBtnText}>Fetch & Add</Text>}
              </TouchableOpacity>
            </View>
            {ibtAddError ? <Text style={styles.errorInline}>{ibtAddError}</Text> : null}
            {ibtAddedInstruments.length > 0 && (
              <View style={{ marginTop: 12 }}>
                <Text style={styles.label}>Added ({ibtAddedInstruments.length}) – tap to select</Text>
                <ScrollView style={{ maxHeight: 100 }} nestedScrollEnabled>
                  {ibtAddedInstruments.map((i) => (
                    <View key={i.key} style={[styles.addedOptionRow, ibtSelectedInstrument === i.key && styles.instrumentItemActive]}>
                      <TouchableOpacity style={{ flex: 1 }} onPress={() => setIbtSelectedInstrument(i.key)}>
                        <Text style={styles.instrumentKeyText} numberOfLines={1}>{i.name}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => handleIbtRemoveInstrument(i.key)} hitSlop={{ top: 16, bottom: 16, left: 16, right: 16 }}>
                        <Text style={{ color: '#c00', fontSize: 14 }}>Remove</Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </ScrollView>
              </View>
            )}
            </View>
          </View>

          {/* Step 2: Conditions (collapsible) */}
          {ibtSelectedInstrument && (
            <View style={styles.stepperSection}>
              <TouchableOpacity style={styles.stepperSectionHeader} onPress={() => setIbtConditionsCollapsed(!ibtConditionsCollapsed)}>
                <Text style={styles.stepperSectionTitle}>2. Conditions</Text>
                <Text style={styles.stepperChevron}>{ibtConditionsCollapsed ? '▶' : '▼'}</Text>
              </TouchableOpacity>
              {!ibtConditionsCollapsed && (
            <View style={styles.selectedInstrumentBlock}>
              <Text style={styles.suggestedStrikesTitle}>Selected</Text>
              <Text style={styles.suggestedStrike}>{ibtAddedInstruments.find((i) => i.key === ibtSelectedInstrument)?.name || ibtSelectedInstrument}</Text>
              {(ibtLtp != null || ibtOhlc?.last_price != null) ? (
                <Text style={styles.strikeLtp}>LTP: ₹{Number(ibtLtp ?? ibtOhlc?.last_price ?? ibtOhlc?.ohlc?.close ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</Text>
              ) : (
                <View style={[styles.skeletonBar, { width: 100, height: 18, marginTop: 4 }]} />
              )}
              {ibtOhlc && (
                <View style={styles.ohlcRow}>
                  <Text style={styles.ohlcLabel}>O</Text><Text style={styles.ohlcValue}>{Number(ibtOhlc?.ohlc?.open ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</Text>
                  <Text style={styles.ohlcLabel}>H</Text><Text style={styles.ohlcValue}>{Number(ibtOhlc?.ohlc?.high ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</Text>
                  <Text style={styles.ohlcLabel}>L</Text><Text style={styles.ohlcValue}>{Number(ibtOhlc?.ohlc?.low ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</Text>
                  <Text style={styles.ohlcLabel}>C</Text><Text style={styles.ohlcValue}>{Number(ibtOhlc?.ohlc?.close ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</Text>
                </View>
              )}
              <View style={styles.lotTargetSlRow}>
                <View style={styles.lotTargetSlCell}>
                  <Text style={styles.label}>Lots (max {IBT_MAX_LOTS})</Text>
                  <TextInput
                    style={styles.input}
                    value={ibtLot}
                    onChangeText={(t) => {
                      const v = t.replace(/[^0-9]/g, '').slice(0, 3);
                      const n = parseInt(v, 10);
                      if (v === '' || isNaN(n)) setIbtLot('0');
                      else setIbtLot(String(Math.min(n, 999)));
                    }}
                    keyboardType="number-pad"
                    placeholder="0"
                  />
                </View>
                <View style={styles.lotTargetSlCell}>
                  <Text style={styles.label}>Target (₹)</Text>
                  <TextInput
                    style={styles.input}
                    value={ibtTarget}
                    onChangeText={setIbtTarget}
                    keyboardType="number-pad"
                    placeholder="Target"
                  />
                </View>
                <View style={styles.lotTargetSlCell}>
                  <Text style={styles.label}>Stop loss (₹)</Text>
                  <TextInput
                    style={styles.input}
                    value={ibtStopLoss}
                    onChangeText={setIbtStopLoss}
                    keyboardType="number-pad"
                    placeholder="SL"
                  />
                </View>
              </View>

              <Text style={[styles.suggestedStrikesTitle, { marginTop: 12 }]}>Conditions</Text>
              <View style={{ marginTop: 8 }}>
                <Text style={styles.label}>Buy: When Nifty 50 </Text>
                <View style={styles.conditionsRow}>
                  <TouchableOpacity
                    style={[ibtBuyOperator === '<=' ? styles.buyBtn : styles.toggleBtn, { paddingHorizontal: 16 }]}
                    onPress={() => setIbtBuyOperator('<=')}
                  >
                    <Text style={ibtBuyOperator === '<=' ? styles.buyBtnText : styles.toggleBtnText}>&lt;=</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[ibtBuyOperator === '>=' ? styles.buyBtn : styles.toggleBtn, { paddingHorizontal: 16 }]}
                    onPress={() => setIbtBuyOperator('>=')}
                  >
                    <Text style={ibtBuyOperator === '>=' ? styles.buyBtnText : styles.toggleBtnText}>&gt;=</Text>
                  </TouchableOpacity>
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    value={ibtBuyValue}
                    onChangeText={setIbtBuyValue}
                    keyboardType="number-pad"
                    placeholder="e.g. 24500"
                  />
                  <Text style={[styles.label, { marginLeft: 4 }]}>→ Buy</Text>
                </View>
                <Text style={styles.label}>Sell: When Nifty 50 </Text>
                <View style={styles.conditionsRow}>
                  <TouchableOpacity
                    style={[ibtSellOperator === '<=' ? styles.sellBtn : styles.toggleBtn, { paddingHorizontal: 16 }]}
                    onPress={() => setIbtSellOperator('<=')}
                  >
                    <Text style={ibtSellOperator === '<=' ? styles.sellBtnText : styles.toggleBtnText}>&lt;=</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[ibtSellOperator === '>=' ? styles.sellBtn : styles.toggleBtn, { paddingHorizontal: 16 }]}
                    onPress={() => setIbtSellOperator('>=')}
                  >
                    <Text style={ibtSellOperator === '>=' ? styles.sellBtnText : styles.toggleBtnText}>&gt;=</Text>
                  </TouchableOpacity>
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    value={ibtSellValue}
                    onChangeText={setIbtSellValue}
                    keyboardType="number-pad"
                    placeholder="e.g. 24600"
                  />
                  <Text style={[styles.label, { marginLeft: 4 }]}>→ Sell</Text>
                </View>
                <Text style={styles.label}>Or sell: When Nifty 50 </Text>
                <View style={styles.conditionsRow}>
                  <TouchableOpacity
                    style={[ibtSellOperator2 === '<=' ? styles.sellBtn : styles.toggleBtn, { paddingHorizontal: 16 }]}
                    onPress={() => setIbtSellOperator2('<=')}
                  >
                    <Text style={ibtSellOperator2 === '<=' ? styles.sellBtnText : styles.toggleBtnText}>&lt;=</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[ibtSellOperator2 === '>=' ? styles.sellBtn : styles.toggleBtn, { paddingHorizontal: 16 }]}
                    onPress={() => setIbtSellOperator2('>=')}
                  >
                    <Text style={ibtSellOperator2 === '>=' ? styles.sellBtnText : styles.toggleBtnText}>&gt;=</Text>
                  </TouchableOpacity>
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    value={ibtSellValue2}
                    onChangeText={setIbtSellValue2}
                    keyboardType="number-pad"
                    placeholder="e.g. 25500"
                  />
                  <Text style={[styles.label, { marginLeft: 4 }]}>→ Sell</Text>
                </View>
                {ibtStatus ? <Text style={[styles.rowSmall, { marginTop: 8 }]}>{ibtStatus}</Text> : null}
              </View>
            </View>
              )}
            </View>
          )}

          {/* Step 3: Review */}
          {ibtSelectedInstrument && (
            <View style={styles.stepperSection}>
              <Text style={styles.stepperSectionTitle}>3. Review</Text>
              {ibtPhase === 'eandw' && ibtBoughtPrice != null && (ibtLtp != null || ibtOhlc?.last_price != null) && (
                <View style={{ marginTop: 12 }}>
                  <Text style={[styles.strikeLtp, { color: ((ibtLtp ?? ibtOhlc?.last_price ?? ibtOhlc?.ohlc?.close ?? 0) - ibtBoughtPrice) > 0 ? '#0a0' : ((ibtLtp ?? ibtOhlc?.last_price ?? ibtOhlc?.ohlc?.close ?? 0) - ibtBoughtPrice) < 0 ? '#c00' : undefined }]}>PNL: ₹{(((ibtLtp ?? ibtOhlc?.last_price ?? ibtOhlc?.ohlc?.close ?? 0) - ibtBoughtPrice)).toFixed(2)}</Text>
                </View>
              )}
              {ibtPhase === 'exited' && ibtBoughtPrice != null && (
                <View style={{ marginTop: 12 }}>
                  <Text style={styles.strikeLtp}>Bought at: ₹{ibtBoughtPrice.toFixed(2)}</Text>
                  {ibtSoldPrice != null && <Text style={styles.strikeLtp}>Sold at: ₹{ibtSoldPrice.toFixed(2)}</Text>}
                  {ibtBuyTriggerReason && <Text style={styles.rowSmall}>BUY triggered: {ibtBuyTriggerReason}</Text>}
                  {ibtSellTriggerReason && <Text style={styles.rowSmall}>SELL triggered: {ibtSellTriggerReason}</Text>}
                  {ibtPointsCaptured != null && <Text style={[styles.strikeLtp, { color: ibtPointsCaptured > 0 ? '#0a0' : ibtPointsCaptured < 0 ? '#c00' : undefined }]}>Points captured (Instrument LTP): {ibtPointsCaptured >= 0 ? '+' : ''}{ibtPointsCaptured.toFixed(2)}</Text>}
                </View>
              )}
              <View style={{ flexDirection: 'row', gap: 16, marginTop: 14, flexWrap: 'wrap' }}>
                {ibtPhase === 'eandw' && (
                  <>
                    <TouchableOpacity style={[styles.buyBtn, { flex: 1 }]} onPress={() => setIbtStatus(`Updated: Target ₹${ibtTarget.trim() || '-'}, SL ₹${ibtStopLoss.trim() || '-'}, BUY Nifty 50 ${ibtBuyOperator} ${ibtBuyValue.trim() || '-'}, SELL Nifty 50 ${ibtSellOperator} ${ibtSellValue.trim() || '-'}, Or SELL Nifty 50 ${ibtSellOperator2} ${ibtSellValue2.trim() || '-'}`)}>
                      <Text style={styles.buyBtnText}>Update</Text>
                    </TouchableOpacity>
                    <TouchableOpacity accessibilityLabel="Exit all positions" accessibilityRole="button" style={[styles.sellBtn, { flex: 1 }]} onPress={handleIbtExitAll}>
                      <Text style={styles.sellBtnText}>Exit all</Text>
                    </TouchableOpacity>
                  </>
                )}
                {ibtPhase === 'idle' && (
                  <TouchableOpacity
                    style={[
                      styles.buyBtn,
                      { flex: 1 },
                      (parseInt(ibtLot, 10) < 1 || !ibtTarget.trim() || !ibtStopLoss.trim() || !ibtBuyValue.trim() || !ibtSellValue.trim()) && styles.watchBtnDisabled
                    ]}
                    onPress={() => setIbtPhase('watching')}
                    disabled={parseInt(ibtLot, 10) < 1 || !ibtTarget.trim() || !ibtStopLoss.trim() || !ibtBuyValue.trim() || !ibtSellValue.trim()}
                  >
                    <Text style={styles.buyBtnText}>Start</Text>
                  </TouchableOpacity>
                )}
                {(ibtPhase === 'watching' || ibtPhase === 'eandw') && (
                  <>
                    <View style={[ibtPhase === 'watching' ? styles.phaseBadgeWatching : styles.phaseBadgeEntered, { flex: 1 }]}>
                      <Text style={ibtPhase === 'watching' ? styles.phaseBadgeTextWatching : styles.phaseBadgeTextEntered}>{ibtPhase === 'watching' ? 'Watching' : 'Entered'}</Text>
                    </View>
                    {ibtPhase === 'watching' && (
                      <TouchableOpacity accessibilityLabel="Cancel watching" accessibilityRole="button" style={[styles.sellBtn, { flex: 1 }]} onPress={() => { setIbtPhase('idle'); setIbtStatus(''); }}>
                        <Text style={styles.sellBtnText}>Cancel watching</Text>
                      </TouchableOpacity>
                    )}
                  </>
                )}
                {ibtPhase === 'exited' && (
                  <>
                    <View style={[styles.phaseBadgeExited, { flex: 1 }]}>
                      <Text style={styles.phaseBadgeTextExited}>Exited</Text>
                    </View>
                    <TouchableOpacity accessibilityLabel="Reset IBT" accessibilityRole="button" style={[styles.buyBtn, { flex: 1 }]} onPress={() => { setIbtPhase('idle'); setIbtBoughtPrice(null); setIbtSoldPrice(null); setIbtPointsCaptured(null); setIbtBuyTriggerReason(null); setIbtSellTriggerReason(null); setIbtNiftyAtBuy(null); setIbtLot('30'); setIbtTarget('20'); setIbtStopLoss('20'); setIbtSellValue2(''); setIbtStatus(''); }}>
                      <Text style={styles.buyBtnText}>Reset</Text>
                    </TouchableOpacity>
                  </>
                )}
              </View>
            </View>
          )}

          <View style={[styles.niftyPnlBlock, { marginTop: 16 }]}>
            <Text style={styles.suggestedStrikesTitle}>Nifty 50 LTP</Text>
            <Text style={styles.niftyPnlBlockLtp}>
              ₹{(indicesLtp?.[INDEX_KEYS.NIFTY]?.last_price ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </Text>
          </View>
        </View>
      )}

      {menu === 'IBTTest' && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>IBT-test</Text>

          <View style={{ marginBottom: 12 }}>
            <TouchableOpacity style={[styles.buyBtn, { alignSelf: 'flex-start' }]} onPress={handleIbtTestAddTestInstrument}>
              <Text style={styles.buyBtnText}>Add test instrument</Text>
            </TouchableOpacity>
            <Text style={[styles.rowSmall, { marginTop: 4 }]}>Adds NFO:NIFTY24FEB25800CE for testing Buy/Sell.</Text>
          </View>

          <View style={styles.addOptionBlock}>
            <Text style={styles.suggestedStrikesTitle}>Fetch & Add instrument</Text>
            <Text style={styles.rowSmall}>Enter symbol (e.g. NFO:NIFTY24FEB25800CE) and tap Fetch & Add.</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8, marginBottom: 4 }}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                value={ibtTestAddInput}
                onChangeText={(t) => { setIbtTestAddInput(t); setIbtTestAddError(null); }}
                placeholder="NFO:NIFTY24FEB25800CE"
                autoCapitalize="characters"
                editable={!ibtTestAddLoading}
              />
              <TouchableOpacity
                accessibilityLabel="Fetch and add instrument"
                accessibilityRole="button"
                style={[styles.buyBtn, ibtTestAddLoading && styles.watchBtnDisabled]}
                onPress={handleIbtTestAddOption}
                disabled={ibtTestAddLoading}
              >
                {ibtTestAddLoading ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.buyBtnText}>Fetch & Add</Text>}
              </TouchableOpacity>
            </View>
            {ibtTestAddError ? <Text style={styles.errorInline}>{ibtTestAddError}</Text> : null}
            {ibtTestAddedInstruments.length > 0 && (
              <View style={{ marginTop: 12 }}>
                <Text style={styles.label}>Added ({ibtTestAddedInstruments.length}) – tap to select</Text>
                <ScrollView style={{ maxHeight: 100 }} nestedScrollEnabled>
                  {ibtTestAddedInstruments.map((i) => (
                    <View key={i.key} style={[styles.addedOptionRow, ibtTestSelectedInstrument === i.key && styles.instrumentItemActive]}>
                      <TouchableOpacity style={{ flex: 1 }} onPress={() => setIbtTestSelectedInstrument(i.key)}>
                        <Text style={styles.instrumentKeyText} numberOfLines={1}>{i.name}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => handleIbtTestRemoveInstrument(i.key)} hitSlop={{ top: 16, bottom: 16, left: 16, right: 16 }}>
                        <Text style={{ color: '#c00', fontSize: 14 }}>Remove</Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </ScrollView>
              </View>
            )}
          </View>

          {ibtTestSelectedInstrument && (
            <View style={styles.selectedInstrumentBlock}>
              <Text style={styles.suggestedStrikesTitle}>Selected</Text>
              <Text style={styles.suggestedStrike}>{ibtTestAddedInstruments.find((i) => i.key === ibtTestSelectedInstrument)?.name || ibtTestSelectedInstrument}</Text>
              {(ibtTestLtp != null || ibtTestOhlc?.last_price != null) ? (
                <Text style={styles.strikeLtp}>LTP: ₹{Number(ibtTestLtp ?? ibtTestOhlc?.last_price ?? ibtTestOhlc?.ohlc?.close ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</Text>
              ) : (
                <View style={[styles.skeletonBar, { width: 100, height: 18, marginTop: 4 }]} />
              )}
              {ibtTestOhlc && (
                <View style={styles.ohlcRow}>
                  <Text style={styles.ohlcLabel}>O</Text><Text style={styles.ohlcValue}>{Number(ibtTestOhlc?.ohlc?.open ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</Text>
                  <Text style={styles.ohlcLabel}>H</Text><Text style={styles.ohlcValue}>{Number(ibtTestOhlc?.ohlc?.high ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</Text>
                  <Text style={styles.ohlcLabel}>L</Text><Text style={styles.ohlcValue}>{Number(ibtTestOhlc?.ohlc?.low ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</Text>
                  <Text style={styles.ohlcLabel}>C</Text><Text style={styles.ohlcValue}>{Number(ibtTestOhlc?.ohlc?.close ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</Text>
                </View>
              )}
              <View style={styles.lotTargetSlRow}>
                <View style={styles.lotTargetSlCell}>
                  <Text style={styles.label}>Lots (max {IBT_MAX_LOTS})</Text>
                  <TextInput
                    style={styles.input}
                    value={ibtTestLot}
                    onChangeText={(t) => {
                      const v = t.replace(/[^0-9]/g, '').slice(0, 3);
                      const n = parseInt(v, 10);
                      if (v === '' || isNaN(n)) setIbtTestLot('0');
                      else setIbtTestLot(String(Math.min(n, 999)));
                    }}
                    keyboardType="number-pad"
                    placeholder="0"
                  />
                </View>
                <View style={styles.lotTargetSlCell}>
                  <Text style={styles.label}>Target (₹)</Text>
                  <TextInput
                    style={styles.input}
                    value={ibtTestTarget}
                    onChangeText={setIbtTestTarget}
                    keyboardType="number-pad"
                    placeholder="Target"
                  />
                </View>
                <View style={styles.lotTargetSlCell}>
                  <Text style={styles.label}>Stop loss (₹)</Text>
                  <TextInput
                    style={styles.input}
                    value={ibtTestStopLoss}
                    onChangeText={setIbtTestStopLoss}
                    keyboardType="number-pad"
                    placeholder="SL"
                  />
                </View>
              </View>

              <Text style={[styles.suggestedStrikesTitle, { marginTop: 12 }]}>Conditions</Text>
              <View style={{ marginTop: 8 }}>
                <Text style={styles.label}>Buy: When Nifty 50 </Text>
                <View style={styles.conditionsRow}>
                  <TouchableOpacity
                    style={[ibtTestBuyOperator === '<=' ? styles.buyBtn : styles.toggleBtn, { paddingHorizontal: 16 }]}
                    onPress={() => setIbtTestBuyOperator('<=')}
                  >
                    <Text style={ibtTestBuyOperator === '<=' ? styles.buyBtnText : styles.toggleBtnText}>&lt;=</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[ibtTestBuyOperator === '>=' ? styles.buyBtn : styles.toggleBtn, { paddingHorizontal: 16 }]}
                    onPress={() => setIbtTestBuyOperator('>=')}
                  >
                    <Text style={ibtTestBuyOperator === '>=' ? styles.buyBtnText : styles.toggleBtnText}>&gt;=</Text>
                  </TouchableOpacity>
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    value={ibtTestBuyValue}
                    onChangeText={setIbtTestBuyValue}
                    keyboardType="number-pad"
                    placeholder="e.g. 24500"
                  />
                  <Text style={[styles.label, { marginLeft: 4 }]}>→ Buy</Text>
                </View>
                <Text style={styles.label}>Sell: When Nifty 50 </Text>
                <View style={styles.conditionsRow}>
                  <TouchableOpacity
                    style={[ibtTestSellOperator === '<=' ? styles.sellBtn : styles.toggleBtn, { paddingHorizontal: 16 }]}
                    onPress={() => setIbtTestSellOperator('<=')}
                  >
                    <Text style={ibtTestSellOperator === '<=' ? styles.sellBtnText : styles.toggleBtnText}>&lt;=</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[ibtTestSellOperator === '>=' ? styles.sellBtn : styles.toggleBtn, { paddingHorizontal: 16 }]}
                    onPress={() => setIbtTestSellOperator('>=')}
                  >
                    <Text style={ibtTestSellOperator === '>=' ? styles.sellBtnText : styles.toggleBtnText}>&gt;=</Text>
                  </TouchableOpacity>
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    value={ibtTestSellValue}
                    onChangeText={setIbtTestSellValue}
                    keyboardType="number-pad"
                    placeholder="e.g. 24600"
                  />
                  <Text style={[styles.label, { marginLeft: 4 }]}>→ Sell</Text>
                </View>
                <Text style={styles.label}>Or sell: When Nifty 50 </Text>
                <View style={styles.conditionsRow}>
                  <TouchableOpacity
                    style={[ibtTestSellOperator2 === '<=' ? styles.sellBtn : styles.toggleBtn, { paddingHorizontal: 16 }]}
                    onPress={() => setIbtTestSellOperator2('<=')}
                  >
                    <Text style={ibtTestSellOperator2 === '<=' ? styles.sellBtnText : styles.toggleBtnText}>&lt;=</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[ibtTestSellOperator2 === '>=' ? styles.sellBtn : styles.toggleBtn, { paddingHorizontal: 16 }]}
                    onPress={() => setIbtTestSellOperator2('>=')}
                  >
                    <Text style={ibtTestSellOperator2 === '>=' ? styles.sellBtnText : styles.toggleBtnText}>&gt;=</Text>
                  </TouchableOpacity>
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    value={ibtTestSellValue2}
                    onChangeText={setIbtTestSellValue2}
                    keyboardType="number-pad"
                    placeholder="e.g. 25500"
                  />
                  <Text style={[styles.label, { marginLeft: 4 }]}>→ Sell</Text>
                </View>
                {ibtTestStatus ? <Text style={[styles.rowSmall, { marginTop: 8 }]}>{ibtTestStatus}</Text> : null}
              </View>

              {ibtTestPhase === 'eandw' && ibtTestBoughtPrice != null && (ibtTestLtp != null || ibtTestOhlc?.last_price != null) && (
                <View style={{ marginTop: 12 }}>
                  <Text style={[styles.strikeLtp, { color: ((ibtTestLtp ?? ibtTestOhlc?.last_price ?? ibtTestOhlc?.ohlc?.close ?? 0) - ibtTestBoughtPrice) > 0 ? '#0a0' : ((ibtTestLtp ?? ibtTestOhlc?.last_price ?? ibtTestOhlc?.ohlc?.close ?? 0) - ibtTestBoughtPrice) < 0 ? '#c00' : undefined }]}>PNL: ₹{(((ibtTestLtp ?? ibtTestOhlc?.last_price ?? ibtTestOhlc?.ohlc?.close ?? 0) - ibtTestBoughtPrice)).toFixed(2)}</Text>
                </View>
              )}
              {ibtTestPhase === 'exited' && ibtTestBoughtPrice != null && (
                <View style={{ marginTop: 12 }}>
                  <Text style={styles.strikeLtp}>Bought at: ₹{ibtTestBoughtPrice.toFixed(2)}</Text>
                  {ibtTestSoldPrice != null && <Text style={styles.strikeLtp}>Sold at: ₹{ibtTestSoldPrice.toFixed(2)}</Text>}
                  {ibtTestBuyTriggerReason && <Text style={styles.rowSmall}>BUY triggered: {ibtTestBuyTriggerReason}</Text>}
                  {ibtTestSellTriggerReason && <Text style={styles.rowSmall}>SELL triggered: {ibtTestSellTriggerReason}</Text>}
                  {ibtTestPointsCaptured != null && <Text style={[styles.strikeLtp, { color: ibtTestPointsCaptured > 0 ? '#0a0' : ibtTestPointsCaptured < 0 ? '#c00' : undefined }]}>Points captured (Instrument LTP): {ibtTestPointsCaptured >= 0 ? '+' : ''}{ibtTestPointsCaptured.toFixed(2)}</Text>}
                </View>
              )}
              <View style={{ flexDirection: 'row', gap: 16, marginTop: 14, flexWrap: 'wrap' }}>
                {ibtTestPhase === 'eandw' && (
                  <>
                    <TouchableOpacity style={[styles.buyBtn, { flex: 1 }]} onPress={() => setIbtTestStatus(`Updated: Target ₹${ibtTestTarget.trim() || '-'}, SL ₹${ibtTestStopLoss.trim() || '-'}, BUY Nifty 50 ${ibtTestBuyOperator} ${ibtTestBuyValue.trim() || '-'}, SELL Nifty 50 ${ibtTestSellOperator} ${ibtTestSellValue.trim() || '-'}, Or SELL Nifty 50 ${ibtTestSellOperator2} ${ibtTestSellValue2.trim() || '-'}`)}>
                      <Text style={styles.buyBtnText}>Update</Text>
                    </TouchableOpacity>
                    <TouchableOpacity accessibilityLabel="Exit all positions" accessibilityRole="button" style={[styles.sellBtn, { flex: 1 }]} onPress={handleIbtTestExitAll}>
                      <Text style={styles.sellBtnText}>Exit all</Text>
                    </TouchableOpacity>
                  </>
                )}
                {ibtTestPhase === 'idle' && (
                  <TouchableOpacity
                    style={[
                      styles.buyBtn,
                      { flex: 1 },
                      (parseInt(ibtTestLot, 10) < 1 || !ibtTestTarget.trim() || !ibtTestStopLoss.trim() || !ibtTestBuyValue.trim() || !ibtTestSellValue.trim()) && styles.watchBtnDisabled
                    ]}
                    onPress={() => setIbtTestPhase('watching')}
                    disabled={parseInt(ibtTestLot, 10) < 1 || !ibtTestTarget.trim() || !ibtTestStopLoss.trim() || !ibtTestBuyValue.trim() || !ibtTestSellValue.trim()}
                  >
                    <Text style={styles.buyBtnText}>Start</Text>
                  </TouchableOpacity>
                )}
                {(ibtTestPhase === 'watching' || ibtTestPhase === 'eandw') && (
                  <>
                    <View style={[ibtTestPhase === 'watching' ? styles.phaseBadgeWatching : styles.phaseBadgeEntered, { flex: 1 }]}>
                      <Text style={ibtTestPhase === 'watching' ? styles.phaseBadgeTextWatching : styles.phaseBadgeTextEntered}>{ibtTestPhase === 'watching' ? 'Watching' : 'Entered'}</Text>
                    </View>
                    {ibtTestPhase === 'watching' && (
                      <TouchableOpacity accessibilityLabel="Cancel watching" accessibilityRole="button" style={[styles.sellBtn, { flex: 1 }]} onPress={() => { setIbtTestPhase('idle'); setIbtTestStatus(''); }}>
                        <Text style={styles.sellBtnText}>Cancel watching</Text>
                      </TouchableOpacity>
                    )}
                  </>
                )}
                {ibtTestPhase === 'exited' && (
                  <>
                    <View style={[styles.phaseBadgeExited, { flex: 1 }]}>
                      <Text style={styles.phaseBadgeTextExited}>Exited</Text>
                    </View>
                    <TouchableOpacity style={[styles.buyBtn, { flex: 1 }]} onPress={() => { setIbtTestPhase('idle'); setIbtTestBoughtPrice(null); setIbtTestSoldPrice(null); setIbtTestPointsCaptured(null); setIbtTestBuyTriggerReason(null); setIbtTestSellTriggerReason(null); setIbtTestNiftyAtBuy(null); setIbtTestLot('30'); setIbtTestTarget('20'); setIbtTestStopLoss('20'); setIbtTestStatus(''); }}>
                      <Text style={styles.buyBtnText}>Reset</Text>
                    </TouchableOpacity>
                  </>
                )}
              </View>
            </View>
          )}

          <View style={[styles.niftyPnlBlock, { marginTop: 16 }]}>
            <Text style={styles.suggestedStrikesTitle}>Nifty 50 LTP (test – moves 25400–25800)</Text>
            <Text style={styles.niftyPnlBlockLtp}>
              ₹{ibtTestNifty.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </Text>
          </View>
        </View>
      )}

      {menu === 'GBT' && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>GBT</Text>

          <View style={[styles.niftyPnlBlock, { marginBottom: 12 }]}>
            <Text style={styles.suggestedStrikesTitle}>GIFT NIFTY (Futures) LTP</Text>
            <Text style={styles.niftyPnlBlockLtp}>
              ₹{(indicesLtp?.[INDEX_KEYS.GIFT_NIFTY]?.last_price ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </Text>
          </View>

          <View style={styles.addOptionBlock}>
            <Text style={styles.suggestedStrikesTitle}>Fetch & Add instrument</Text>
            <Text style={styles.rowSmall}>Enter symbol (e.g. NFO:NIFTY24FEB25800CE) and tap Fetch & Add.</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8, marginBottom: 4 }}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                value={gbtAddInput}
                onChangeText={(t) => { setGbtAddInput(t); setGbtAddError(null); }}
                placeholder="NFO:NIFTY24FEB25800CE"
                autoCapitalize="characters"
                editable={!gbtAddLoading}
              />
              <TouchableOpacity
                accessibilityLabel="Fetch and add instrument"
                accessibilityRole="button"
                style={[styles.buyBtn, gbtAddLoading && styles.watchBtnDisabled]}
                onPress={handleGbtAddOption}
                disabled={gbtAddLoading}
              >
                {gbtAddLoading ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.buyBtnText}>Fetch & Add</Text>}
              </TouchableOpacity>
            </View>
            {gbtAddError ? <Text style={styles.errorInline}>{gbtAddError}</Text> : null}
            {gbtAddedInstruments.length > 0 && (
              <View style={{ marginTop: 12 }}>
                <Text style={styles.label}>Added ({gbtAddedInstruments.length}) – tap to select</Text>
                <ScrollView style={{ maxHeight: 100 }} nestedScrollEnabled>
                  {gbtAddedInstruments.map((i) => (
                    <View key={i.key} style={[styles.addedOptionRow, gbtSelectedInstrument === i.key && styles.instrumentItemActive]}>
                      <TouchableOpacity style={{ flex: 1 }} onPress={() => setGbtSelectedInstrument(i.key)}>
                        <Text style={styles.instrumentKeyText} numberOfLines={1}>{i.name}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => handleGbtRemoveInstrument(i.key)} hitSlop={{ top: 16, bottom: 16, left: 16, right: 16 }}>
                        <Text style={{ color: '#c00', fontSize: 14 }}>Remove</Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </ScrollView>
              </View>
            )}
          </View>

          {gbtSelectedInstrument && (
            <View style={styles.selectedInstrumentBlock}>
              <Text style={styles.suggestedStrikesTitle}>Selected</Text>
              <Text style={styles.suggestedStrike}>{gbtAddedInstruments.find((i) => i.key === gbtSelectedInstrument)?.name || gbtSelectedInstrument}</Text>
              {gbtLtp != null ? (
                <Text style={styles.strikeLtp}>LTP: ₹{Number(gbtLtp).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</Text>
              ) : (
                <View style={[styles.skeletonBar, { width: 100, height: 18, marginTop: 4 }]} />
              )}
              {gbtOhlc && (
                <View style={styles.ohlcRow}>
                  <Text style={styles.ohlcLabel}>O</Text><Text style={styles.ohlcValue}>{Number(gbtOhlc?.ohlc?.open ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</Text>
                  <Text style={styles.ohlcLabel}>H</Text><Text style={styles.ohlcValue}>{Number(gbtOhlc?.ohlc?.high ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</Text>
                  <Text style={styles.ohlcLabel}>L</Text><Text style={styles.ohlcValue}>{Number(gbtOhlc?.ohlc?.low ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</Text>
                  <Text style={styles.ohlcLabel}>C</Text><Text style={styles.ohlcValue}>{Number(gbtOhlc?.ohlc?.close ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</Text>
                </View>
              )}
              <View style={styles.lotTargetSlRow}>
                <View style={styles.lotTargetSlCell}>
                  <Text style={styles.label}>Lots (max {GBT_MAX_LOTS})</Text>
                  <TextInput
                    style={styles.input}
                    value={gbtLot}
                    onChangeText={(t) => {
                      const v = t.replace(/[^0-9]/g, '').slice(0, 3);
                      const n = parseInt(v, 10);
                      if (v === '' || isNaN(n)) setGbtLot('0');
                      else setGbtLot(String(Math.min(n, 999)));
                    }}
                    keyboardType="number-pad"
                    placeholder="0"
                  />
                </View>
                <View style={styles.lotTargetSlCell}>
                  <Text style={styles.label}>Target (₹)</Text>
                  <TextInput
                    style={styles.input}
                    value={gbtTarget}
                    onChangeText={setGbtTarget}
                    keyboardType="number-pad"
                    placeholder="Target"
                  />
                </View>
                <View style={styles.lotTargetSlCell}>
                  <Text style={styles.label}>Stop loss (₹)</Text>
                  <TextInput
                    style={styles.input}
                    value={gbtStopLoss}
                    onChangeText={setGbtStopLoss}
                    keyboardType="number-pad"
                    placeholder="SL"
                  />
                </View>
              </View>

              <Text style={[styles.suggestedStrikesTitle, { marginTop: 12 }]}>Conditions</Text>
              <View style={{ marginTop: 8 }}>
                <Text style={styles.label}>Buy: When GIFT NIFTY </Text>
                <View style={styles.conditionsRow}>
                  <TouchableOpacity
                    style={[gbtBuyOperator === '<=' ? styles.buyBtn : styles.toggleBtn, { paddingHorizontal: 16 }]}
                    onPress={() => setGbtBuyOperator('<=')}
                  >
                    <Text style={gbtBuyOperator === '<=' ? styles.buyBtnText : styles.toggleBtnText}>&lt;=</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[gbtBuyOperator === '>=' ? styles.buyBtn : styles.toggleBtn, { paddingHorizontal: 16 }]}
                    onPress={() => setGbtBuyOperator('>=')}
                  >
                    <Text style={gbtBuyOperator === '>=' ? styles.buyBtnText : styles.toggleBtnText}>&gt;=</Text>
                  </TouchableOpacity>
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    value={gbtBuyValue}
                    onChangeText={setGbtBuyValue}
                    keyboardType="number-pad"
                    placeholder="e.g. 24500"
                  />
                  <Text style={[styles.label, { marginLeft: 4 }]}>→ Buy</Text>
                </View>
                <Text style={styles.label}>Sell: When GIFT NIFTY </Text>
                <View style={styles.conditionsRow}>
                  <TouchableOpacity
                    style={[gbtSellOperator === '<=' ? styles.sellBtn : styles.toggleBtn, { paddingHorizontal: 16 }]}
                    onPress={() => setGbtSellOperator('<=')}
                  >
                    <Text style={gbtSellOperator === '<=' ? styles.sellBtnText : styles.toggleBtnText}>&lt;=</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[gbtSellOperator === '>=' ? styles.sellBtn : styles.toggleBtn, { paddingHorizontal: 16 }]}
                    onPress={() => setGbtSellOperator('>=')}
                  >
                    <Text style={gbtSellOperator === '>=' ? styles.sellBtnText : styles.toggleBtnText}>&gt;=</Text>
                  </TouchableOpacity>
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    value={gbtSellValue}
                    onChangeText={setGbtSellValue}
                    keyboardType="number-pad"
                    placeholder="e.g. 24600"
                  />
                  <Text style={[styles.label, { marginLeft: 4 }]}>→ Sell</Text>
                </View>
                {gbtStatus ? <Text style={[styles.rowSmall, { marginTop: 8 }]}>{gbtStatus}</Text> : null}
              </View>

              {gbtPhase === 'eandw' && gbtBoughtPrice != null && (gbtLtp != null || gbtOhlc?.last_price != null) && (
                <View style={{ marginTop: 12 }}>
                  <Text style={[styles.strikeLtp, { color: ((gbtLtp ?? gbtOhlc?.last_price ?? gbtOhlc?.ohlc?.close ?? 0) - gbtBoughtPrice) > 0 ? '#0a0' : ((gbtLtp ?? gbtOhlc?.last_price ?? gbtOhlc?.ohlc?.close ?? 0) - gbtBoughtPrice) < 0 ? '#c00' : undefined }]}>PNL: ₹{(((gbtLtp ?? gbtOhlc?.last_price ?? gbtOhlc?.ohlc?.close ?? 0) - gbtBoughtPrice)).toFixed(2)}</Text>
                </View>
              )}
              {gbtPhase === 'exited' && gbtBoughtPrice != null && (
                <View style={{ marginTop: 12 }}>
                  <Text style={styles.strikeLtp}>Bought at: ₹{gbtBoughtPrice.toFixed(2)}</Text>
                  {gbtSoldPrice != null && <Text style={styles.strikeLtp}>Sold at: ₹{gbtSoldPrice.toFixed(2)}</Text>}
                  {gbtBuyTriggerReason && <Text style={styles.rowSmall}>BUY triggered: {gbtBuyTriggerReason}</Text>}
                  {gbtSellTriggerReason && <Text style={styles.rowSmall}>SELL triggered: {gbtSellTriggerReason}</Text>}
                  {gbtPointsCaptured != null && <Text style={[styles.strikeLtp, { color: gbtPointsCaptured > 0 ? '#0a0' : gbtPointsCaptured < 0 ? '#c00' : undefined }]}>Points captured (Instrument LTP): {gbtPointsCaptured >= 0 ? '+' : ''}{gbtPointsCaptured.toFixed(2)}</Text>}
                </View>
              )}
              <View style={{ flexDirection: 'row', gap: 16, marginTop: 14, flexWrap: 'wrap' }}>
                {gbtPhase === 'eandw' && (
                  <>
                    <TouchableOpacity style={[styles.buyBtn, { flex: 1 }]} onPress={() => setGbtStatus(`Updated: Target ₹${gbtTarget.trim() || '-'}, SL ₹${gbtStopLoss.trim() || '-'}, BUY GIFT NIFTY ${gbtBuyOperator} ${gbtBuyValue.trim() || '-'}, SELL GIFT NIFTY ${gbtSellOperator} ${gbtSellValue.trim() || '-'}`)}>
                      <Text style={styles.buyBtnText}>Update</Text>
                    </TouchableOpacity>
                    <TouchableOpacity accessibilityLabel="Exit all positions" accessibilityRole="button" style={[styles.sellBtn, { flex: 1 }]} onPress={handleGbtExitAll}>
                      <Text style={styles.sellBtnText}>Exit all</Text>
                    </TouchableOpacity>
                  </>
                )}
                {gbtPhase === 'idle' && (
                  <TouchableOpacity
                    style={[
                      styles.buyBtn,
                      { flex: 1 },
                      (parseInt(gbtLot, 10) < 1 || !gbtTarget.trim() || !gbtStopLoss.trim() || !gbtBuyValue.trim() || !gbtSellValue.trim()) && styles.watchBtnDisabled
                    ]}
                    onPress={() => setGbtPhase('watching')}
                    disabled={parseInt(gbtLot, 10) < 1 || !gbtTarget.trim() || !gbtStopLoss.trim() || !gbtBuyValue.trim() || !gbtSellValue.trim()}
                  >
                    <Text style={styles.buyBtnText}>Start</Text>
                  </TouchableOpacity>
                )}
                {(gbtPhase === 'watching' || gbtPhase === 'eandw') && (
                  <>
                    <View style={[gbtPhase === 'watching' ? styles.phaseBadgeWatching : styles.phaseBadgeEntered, { flex: 1 }]}>
                      <Text style={gbtPhase === 'watching' ? styles.phaseBadgeTextWatching : styles.phaseBadgeTextEntered}>{gbtPhase === 'watching' ? 'Watching' : 'Entered'}</Text>
                    </View>
                    {gbtPhase === 'watching' && (
                      <TouchableOpacity accessibilityLabel="Cancel watching" accessibilityRole="button" style={[styles.sellBtn, { flex: 1 }]} onPress={() => { setGbtPhase('idle'); setGbtStatus(''); }}>
                        <Text style={styles.sellBtnText}>Cancel watching</Text>
                      </TouchableOpacity>
                    )}
                  </>
                )}
                {gbtPhase === 'exited' && (
                  <>
                    <View style={[styles.phaseBadgeExited, { flex: 1 }]}>
                      <Text style={styles.phaseBadgeTextExited}>Exited</Text>
                    </View>
                    <TouchableOpacity style={[styles.buyBtn, { flex: 1 }]} onPress={() => { setGbtPhase('idle'); setGbtBoughtPrice(null); setGbtSoldPrice(null); setGbtPointsCaptured(null); setGbtBuyTriggerReason(null); setGbtSellTriggerReason(null); setGbtNiftyAtBuy(null); setGbtLot('30'); setGbtTarget('20'); setGbtStopLoss('20'); setGbtStatus(''); }}>
                      <Text style={styles.buyBtnText}>Reset</Text>
                    </TouchableOpacity>
                  </>
                )}
              </View>
            </View>
          )}
        </View>
      )}

      {menu === 'OBT' && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>OBT (Option-based)</Text>
          <Text style={styles.rowSmall}>Conditions are based on the option instrument LTP (not index).</Text>

          <View style={styles.stepperRow}>
            <View style={styles.stepperItem}>
              <View style={[styles.stepperNumCircle, styles.stepperNumDone]}><Text style={styles.stepperNumText}>1</Text></View>
              <Text style={styles.stepperLabel}>Instrument</Text>
            </View>
            <View style={[styles.stepperConnector, obtSelectedInstrument && styles.stepperConnectorDone]} />
            <View style={styles.stepperItem}>
              <View style={[styles.stepperNumCircle, obtSelectedInstrument && styles.stepperNumDone]}><Text style={[styles.stepperNumText, !obtSelectedInstrument && styles.stepperNumTextInactive]}>2</Text></View>
              <Text style={styles.stepperLabel}>Conditions</Text>
            </View>
            <View style={[styles.stepperConnector, obtPhase !== 'idle' && styles.stepperConnectorDone]} />
            <View style={styles.stepperItem}>
              <View style={[styles.stepperNumCircle, obtPhase !== 'idle' && styles.stepperNumActive]}><Text style={[styles.stepperNumText, obtPhase === 'idle' && styles.stepperNumTextInactive]}>3</Text></View>
              <Text style={styles.stepperLabel}>Review</Text>
            </View>
          </View>

          <View style={styles.stepperSection}>
            <Text style={styles.stepperSectionTitle}>1. Instrument</Text>
            <View style={styles.addOptionBlock}>
              <Text style={styles.suggestedStrikesTitle}>Index: 5 CE + 5 PE (NIFTY only)</Text>
              <Text style={styles.rowSmall}>Tap NIFTY to pull 5 CE + 5 PE. Select SENSEX to filter or add SENSEX options via Fetch & Add.</Text>
              <View style={[styles.conditionsRow, { marginTop: 8, marginBottom: 12 }]}>
                <TouchableOpacity
                  accessibilityLabel="Fetch 5 CE and 5 PE for NIFTY"
                  accessibilityRole="button"
                  style={[styles.toggleBtn, obtIndexUnderlying === 'NIFTY' && styles.toggleBtnActive, { flex: 1 }]}
                  onPress={() => {
                    setObtIndexUnderlying('NIFTY');
                    handleObtFetchNifty5Ce5Pe();
                  }}
                  disabled={obtAddLoading}
                >
                  {obtIndexUnderlying === 'NIFTY' && obtAddLoading ? <ActivityIndicator size="small" color="#fff" /> : <Text style={[styles.toggleBtnText, obtIndexUnderlying === 'NIFTY' && styles.toggleBtnTextActive]}>NIFTY</Text>}
                </TouchableOpacity>
                <TouchableOpacity
                  accessibilityLabel="Select SENSEX index filter"
                  accessibilityRole="button"
                  style={[styles.toggleBtn, obtIndexUnderlying === 'SENSEX' && styles.toggleBtnActive, { flex: 1 }]}
                  onPress={() => setObtIndexUnderlying('SENSEX')}
                >
                  <Text style={[styles.toggleBtnText, obtIndexUnderlying === 'SENSEX' && styles.toggleBtnTextActive]}>SENSEX</Text>
                </TouchableOpacity>
              </View>
              <Text style={styles.suggestedStrikesTitle}>Fetch & Add option</Text>
              <Text style={styles.rowSmall}>Enter symbol (e.g. NFO:NIFTY24FEB25800CE) and tap Fetch & Add.</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8, marginBottom: 4 }}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  value={obtAddInput}
                  onChangeText={(t) => { setObtAddInput(t); setObtAddError(null); }}
                  placeholder="NFO:NIFTY24FEB25800CE"
                  autoCapitalize="characters"
                  editable={!obtAddLoading}
                />
                <TouchableOpacity
                  accessibilityLabel="Fetch and add instrument"
                  accessibilityRole="button"
                  style={[styles.buyBtn, obtAddLoading && styles.watchBtnDisabled]}
                  onPress={handleObtAddOption}
                  disabled={obtAddLoading}
                >
                  {obtAddLoading ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.buyBtnText}>Fetch & Add</Text>}
                </TouchableOpacity>
              </View>
              {obtAddError ? <Text style={styles.errorInline}>{obtAddError}</Text> : null}
              {obtAddedInstruments.length > 0 && (() => {
                const byIndex = obtAddedInstruments.filter((i) =>
                  (obtIndexUnderlying === 'NIFTY' && i.key.includes('NIFTY')) || (obtIndexUnderlying === 'SENSEX' && i.key.includes('SENSEX'))
                );
                const byCePe = obtCePeFilter === 'all' ? byIndex : byIndex.filter((i) => i.key.endsWith(obtCePeFilter));
                return (
                <View style={{ marginTop: 12 }}>
                  <View style={[styles.conditionsRow, { marginBottom: 8 }]}>
                    <Text style={styles.label}>Filter: </Text>
                    <TouchableOpacity
                      accessibilityLabel="Show all options"
                      accessibilityRole="button"
                      style={[styles.toggleBtn, obtCePeFilter === 'all' && styles.toggleBtnActive, { paddingHorizontal: 14 }]}
                      onPress={() => setObtCePeFilter('all')}
                    >
                      <Text style={[styles.toggleBtnText, obtCePeFilter === 'all' && styles.toggleBtnTextActive]}>All</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      accessibilityLabel="Show CE only"
                      accessibilityRole="button"
                      style={[styles.toggleBtn, obtCePeFilter === 'CE' && styles.toggleBtnActive, { paddingHorizontal: 14 }]}
                      onPress={() => setObtCePeFilter('CE')}
                    >
                      <Text style={[styles.toggleBtnText, obtCePeFilter === 'CE' && styles.toggleBtnTextActive]}>CE</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      accessibilityLabel="Show PE only"
                      accessibilityRole="button"
                      style={[styles.toggleBtn, obtCePeFilter === 'PE' && styles.toggleBtnActive, { paddingHorizontal: 14 }]}
                      onPress={() => setObtCePeFilter('PE')}
                    >
                      <Text style={[styles.toggleBtnText, obtCePeFilter === 'PE' && styles.toggleBtnTextActive]}>PE</Text>
                    </TouchableOpacity>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                    <Text style={styles.label}>{obtIndexUnderlying} {obtCePeFilter !== 'all' ? obtCePeFilter + ' ' : ''}({byCePe.length}) – tap to select</Text>
                    <TouchableOpacity
                      onPress={async () => {
                        setObtAddedInstrumentsState([]);
                        await setObtAddedInstruments([]);
                        setObtSelectedInstrument(null);
                      }}
                      style={{ paddingHorizontal: 12, paddingVertical: 6 }}
                    >
                      <Text style={{ color: '#c00', fontSize: 14 }}>Clear all</Text>
                    </TouchableOpacity>
                  </View>
                  <ScrollView style={{ maxHeight: 320 }} nestedScrollEnabled showsVerticalScrollIndicator>
                    {byCePe.map((i) => {
                      const ltp = obtInstrumentsLtp[i.key]?.last_price ?? obtInstrumentsLtp[i.key.replace(/^([A-Z]+):/, '$1: ')]?.last_price;
                      return (
                      <View key={i.key} style={[styles.addedOptionRow, obtSelectedInstrument === i.key && styles.instrumentItemActive]}>
                        <TouchableOpacity style={{ flex: 1, minWidth: 0 }} onPress={() => setObtSelectedInstrument(i.key)}>
                          <Text style={styles.instrumentKeyText} numberOfLines={1}>{i.name}</Text>
                          <Text style={[styles.rowSmall, { marginTop: 2, fontWeight: '600' }]}>
                            LTP: {ltp != null ? `₹${Number(ltp).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '–'}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity onPress={() => handleObtRemoveInstrument(i.key)} hitSlop={{ top: 16, bottom: 16, left: 16, right: 16 }}>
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

          {obtSelectedInstrument && (
            <View style={styles.stepperSection}>
              <TouchableOpacity style={styles.stepperSectionHeader} onPress={() => setObtConditionsCollapsed(!obtConditionsCollapsed)}>
                <Text style={styles.stepperSectionTitle}>2. Conditions (Option LTP)</Text>
                <Text style={styles.stepperChevron}>{obtConditionsCollapsed ? '▶' : '▼'}</Text>
              </TouchableOpacity>
              {!obtConditionsCollapsed && (
                <View style={styles.selectedInstrumentBlock}>
                  <Text style={styles.suggestedStrikesTitle}>Selected</Text>
                  <Text style={styles.suggestedStrike}>{obtAddedInstruments.find((i) => i.key === obtSelectedInstrument)?.name || obtSelectedInstrument}</Text>
                  {(obtLtp != null || obtOhlc?.last_price != null) ? (
                    <Text style={styles.strikeLtp}>Option LTP: ₹{Number(obtLtp ?? obtOhlc?.last_price ?? obtOhlc?.ohlc?.close ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</Text>
                  ) : (
                    <View style={[styles.skeletonBar, { width: 100, height: 18, marginTop: 4 }]} />
                  )}
                  <View style={styles.lotTargetSlRow}>
                    <View style={styles.lotTargetSlCell}>
                      <Text style={styles.label}>Lots (max {OBT_MAX_LOTS})</Text>
                      <TextInput
                        style={styles.input}
                        value={obtLot}
                        onChangeText={(t) => {
                          const v = t.replace(/[^0-9]/g, '').slice(0, 3);
                          const n = parseInt(v, 10);
                          if (v === '' || isNaN(n)) setObtLot('0');
                          else setObtLot(String(Math.min(n, 999)));
                        }}
                        keyboardType="number-pad"
                        placeholder="0"
                      />
                    </View>
                    <View style={styles.lotTargetSlCell}>
                      <Text style={styles.label}>Target (₹)</Text>
                      <TextInput style={styles.input} value={obtTarget} onChangeText={setObtTarget} keyboardType="number-pad" placeholder="Target" />
                    </View>
                    <View style={styles.lotTargetSlCell}>
                      <Text style={styles.label}>Stop loss (₹)</Text>
                      <TextInput style={styles.input} value={obtStopLoss} onChangeText={setObtStopLoss} keyboardType="number-pad" placeholder="SL" />
                    </View>
                  </View>
                  <Text style={[styles.suggestedStrikesTitle, { marginTop: 12 }]}>Buy: When Option LTP</Text>
                  <View style={styles.conditionsRow}>
                    <TouchableOpacity style={[obtBuyOperator === '<=' ? styles.buyBtn : styles.toggleBtn, { paddingHorizontal: 16 }]} onPress={() => setObtBuyOperator('<=')}>
                      <Text style={obtBuyOperator === '<=' ? styles.buyBtnText : styles.toggleBtnText}>&lt;=</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[obtBuyOperator === '>=' ? styles.buyBtn : styles.toggleBtn, { paddingHorizontal: 16 }]} onPress={() => setObtBuyOperator('>=')}>
                      <Text style={obtBuyOperator === '>=' ? styles.buyBtnText : styles.toggleBtnText}>&gt;=</Text>
                    </TouchableOpacity>
                    <TextInput style={[styles.input, { flex: 1 }]} value={obtBuyValue} onChangeText={setObtBuyValue} keyboardType="number-pad" placeholder="e.g. 85" />
                    <Text style={[styles.label, { marginLeft: 4 }]}>→ Buy</Text>
                  </View>
                  <Text style={[styles.suggestedStrikesTitle, { marginTop: 8 }]}>Sell: When Option LTP</Text>
                  <View style={styles.conditionsRow}>
                    <TouchableOpacity style={[obtSellOperator === '<=' ? styles.sellBtn : styles.toggleBtn, { paddingHorizontal: 16 }]} onPress={() => setObtSellOperator('<=')}>
                      <Text style={obtSellOperator === '<=' ? styles.sellBtnText : styles.toggleBtnText}>&lt;=</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[obtSellOperator === '>=' ? styles.sellBtn : styles.toggleBtn, { paddingHorizontal: 16 }]} onPress={() => setObtSellOperator('>=')}>
                      <Text style={obtSellOperator === '>=' ? styles.sellBtnText : styles.toggleBtnText}>&gt;=</Text>
                    </TouchableOpacity>
                    <TextInput style={[styles.input, { flex: 1 }]} value={obtSellValue} onChangeText={setObtSellValue} keyboardType="number-pad" placeholder="e.g. 95" />
                    <Text style={[styles.label, { marginLeft: 4 }]}>or</Text>
                  </View>
                  <View style={styles.conditionsRow}>
                    <TouchableOpacity style={[obtSellOperator2 === '<=' ? styles.sellBtn : styles.toggleBtn, { paddingHorizontal: 16 }]} onPress={() => setObtSellOperator2('<=')}>
                      <Text style={obtSellOperator2 === '<=' ? styles.sellBtnText : styles.toggleBtnText}>&lt;=</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[obtSellOperator2 === '>=' ? styles.sellBtn : styles.toggleBtn, { paddingHorizontal: 16 }]} onPress={() => setObtSellOperator2('>=')}>
                      <Text style={obtSellOperator2 === '>=' ? styles.sellBtnText : styles.toggleBtnText}>&gt;=</Text>
                    </TouchableOpacity>
                    <TextInput style={[styles.input, { flex: 1 }]} value={obtSellValue2} onChangeText={setObtSellValue2} keyboardType="number-pad" placeholder="e.g. 75" />
                    <Text style={[styles.label, { marginLeft: 4 }]}>→ Sell</Text>
                  </View>
                  {obtStatus ? <Text style={[styles.rowSmall, { marginTop: 8 }]}>{obtStatus}</Text> : null}
                  {obtPhase === 'eandw' && obtBoughtPrice != null && (obtLtp != null || obtOhlc?.last_price != null) && (
                    <Text style={[styles.strikeLtp, { color: ((obtLtp ?? obtOhlc?.last_price ?? 0) - obtBoughtPrice) > 0 ? '#0a0' : ((obtLtp ?? obtOhlc?.last_price ?? 0) - obtBoughtPrice) < 0 ? '#c00' : undefined }]}>PNL: ₹{(((obtLtp ?? obtOhlc?.last_price ?? 0) - obtBoughtPrice)).toFixed(2)}</Text>
                  )}
                  {obtPhase === 'exited' && obtBoughtPrice != null && (
                    <View style={{ marginTop: 12 }}>
                      <Text style={styles.strikeLtp}>Bought at: ₹{obtBoughtPrice.toFixed(2)}</Text>
                      {obtSoldPrice != null && <Text style={styles.strikeLtp}>Sold at: ₹{obtSoldPrice.toFixed(2)}</Text>}
                      {obtBuyTriggerReason && <Text style={styles.rowSmall}>BUY: {obtBuyTriggerReason}</Text>}
                      {obtSellTriggerReason && <Text style={styles.rowSmall}>SELL: {obtSellTriggerReason}</Text>}
                      {obtPointsCaptured != null && <Text style={[styles.strikeLtp, { color: obtPointsCaptured > 0 ? '#0a0' : obtPointsCaptured < 0 ? '#c00' : undefined }]}>Points: {obtPointsCaptured >= 0 ? '+' : ''}{obtPointsCaptured.toFixed(2)}</Text>}
                    </View>
                  )}
                  <View style={{ flexDirection: 'row', gap: 16, marginTop: 14, flexWrap: 'wrap' }}>
                    {obtPhase === 'eandw' && (
                      <>
                        <TouchableOpacity style={[styles.sellBtn, { flex: 1 }]} onPress={handleObtExitAll}>
                          <Text style={styles.sellBtnText}>Exit all</Text>
                        </TouchableOpacity>
                      </>
                    )}
                    {obtPhase === 'idle' && (
                      <TouchableOpacity
                        style={[styles.buyBtn, { flex: 1 }, (parseInt(obtLot, 10) < 1 || !obtTarget.trim() || !obtStopLoss.trim() || !obtBuyValue.trim() || !obtSellValue.trim()) && styles.watchBtnDisabled]}
                        onPress={() => setObtPhase('watching')}
                        disabled={parseInt(obtLot, 10) < 1 || !obtTarget.trim() || !obtStopLoss.trim() || !obtBuyValue.trim() || !obtSellValue.trim()}
                      >
                        <Text style={styles.buyBtnText}>Start</Text>
                      </TouchableOpacity>
                    )}
                    {(obtPhase === 'watching' || obtPhase === 'eandw') && (
                      <>
                        <View style={[obtPhase === 'watching' ? styles.phaseBadgeWatching : styles.phaseBadgeEntered, { flex: 1 }]}>
                          <Text style={obtPhase === 'watching' ? styles.phaseBadgeTextWatching : styles.phaseBadgeTextEntered}>{obtPhase === 'watching' ? 'Watching' : 'Entered'}</Text>
                        </View>
                        {obtPhase === 'watching' && (
                          <TouchableOpacity style={[styles.sellBtn, { flex: 1 }]} onPress={() => { setObtPhase('idle'); setObtStatus(''); }}>
                            <Text style={styles.sellBtnText}>Cancel watching</Text>
                          </TouchableOpacity>
                        )}
                      </>
                    )}
                    {obtPhase === 'exited' && (
                      <>
                        <View style={[styles.phaseBadgeExited, { flex: 1 }]}>
                          <Text style={styles.phaseBadgeTextExited}>Exited</Text>
                        </View>
                        <TouchableOpacity style={[styles.buyBtn, { flex: 1 }]} onPress={() => { setObtPhase('idle'); setObtBoughtPrice(null); setObtSoldPrice(null); setObtPointsCaptured(null); setObtBuyTriggerReason(null); setObtSellTriggerReason(null); setObtLot('0'); setObtTarget(''); setObtStopLoss(''); setObtStatus(''); }}>
                          <Text style={styles.buyBtnText}>Reset</Text>
                        </TouchableOpacity>
                      </>
                    )}
                  </View>
                </View>
              )}
            </View>
          )}
        </View>
      )}

      {menu === 'LBT' && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>LBT (Option-based)</Text>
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
                  <Text style={styles.label}>Test instrument (150–800)</Text>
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
                    onPress={() => { setLbtUseTestInstrument(true); setLbtUseGiftNiftyForTest(false); lbtTestPriceRef.current = 400; setLbtTestInstrumentPrice(400); }}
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
                  <Text style={styles.suggestedStrike}>Test instrument (₹150–800, simulated)</Text>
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
          <Text style={styles.rowSmall}>Uses WebSocket tick stream to build the current minute Open / High / Low / Close from live ticks. 1) Fetch & Add an instrument. 2) Select it and tap Start.</Text>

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
            <View style={{ alignItems: 'center', marginTop: 14 }}>
              <Text style={[styles.cardTitle, { fontSize: 28, fontVariant: ['tabular-nums'] }]}>{rbtClockMMSS || '--:--'}</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 16, marginTop: 14, flexWrap: 'wrap' }}>
              {!rbtMinuteRunning ? (
                <TouchableOpacity
                  style={[styles.buyBtn, { flex: 1 }]}
                  onPress={() => {
                    setRbtMinuteRunning(true);
                    setRbtPrevMinuteOpen(null); setRbtPrevMinuteHigh(null); setRbtPrevMinuteLow(null); setRbtPrevMinuteClose(null);
                    setRbtCurrentMinuteOpen(null); setRbtCurrentMinuteHigh(null); setRbtCurrentMinuteLow(null); setRbtCurrentMinuteClose(null);
                    setRbtLastTickPrice(null); setRbtLastTickAt(null); setRbtTickCount(0);
                  }}
                  disabled={!rbtSelectedInstrument}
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

      {menu === 'NiftyIndicies' && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Nifty Indicies</Text>
          {(positions?.net?.length > 0 || (holdings?.length > 0)) && (() => {
            const positionsPnl = (positions?.net || []).reduce((sum, p) => sum + (Number(p.pnl) || 0), 0);
            const holdingsPnl = (holdings || []).reduce((sum, h) => sum + (Number(h.pnl) || 0), 0);
            const totalPnl = positionsPnl + holdingsPnl;
            return (
              <View style={styles.niftyPnlBlock}>
                <Text style={styles.suggestedStrikesTitle}>P&L</Text>
                {positions?.net?.length > 0 && (
                  <Text style={styles.rowSmall}>
                    Positions: <Text style={[styles.pnlValue, positionsPnl >= 0 ? styles.pnlPositive : styles.pnlNegative]}>
                      ₹{positionsPnl.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </Text>
                  </Text>
                )}
                {holdings?.length > 0 && (
                  <Text style={styles.rowSmall}>
                    Holdings: <Text style={[styles.pnlValue, holdingsPnl >= 0 ? styles.pnlPositive : styles.pnlNegative]}>
                      ₹{holdingsPnl.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </Text>
                  </Text>
                )}
                <Text style={[styles.pnlTotal, totalPnl >= 0 ? styles.pnlPositive : styles.pnlNegative]}>
                  Total: ₹{totalPnl.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </Text>
              </View>
            );
          })()}
          <View style={styles.addOptionBlock}>
            <Text style={styles.suggestedStrikesTitle}>Add option</Text>
            <Text style={styles.rowSmall}>Enter symbol and tap Fetch & Add to load from Kite (e.g. NFO:NIFTY24FEB25800CE).</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8, marginBottom: 4 }}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                value={addOptionInput}
                onChangeText={(t) => { setAddOptionInput(t); setAddOptionError(null); }}
                placeholder="NFO:NIFTY24FEB25800CE or NIFTY24FEB25800CE"
                autoCapitalize="characters"
                editable={!addOptionLoading}
              />
              <TouchableOpacity
                style={[styles.buyBtn, addOptionLoading && styles.watchBtnDisabled]}
                onPress={handleAddOption}
                disabled={addOptionLoading}
              >
                {addOptionLoading ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.buyBtnText}>Fetch & Add</Text>
                )}
              </TouchableOpacity>
            </View>
            {addOptionError ? <Text style={styles.errorInline}>{addOptionError}</Text> : null}
            {addedInstruments.length > 0 && (
              <View style={{ marginTop: 12 }}>
                <Text style={styles.label}>Added ({addedInstruments.length}) – tap to show below</Text>
                <ScrollView style={{ maxHeight: 120 }} nestedScrollEnabled>
                  {addedInstruments.map((i) => (
                    <View key={i.key} style={[styles.addedOptionRow, selectedInstrumentKey === i.key && styles.instrumentItemActive]}>
                      <TouchableOpacity style={{ flex: 1 }} onPress={() => setSelectedInstrumentKey(i.key)}>
                        <Text style={styles.instrumentKeyText} numberOfLines={1}>{i.name}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => handleRemoveAddedInstrument(i.key)} hitSlop={{ top: 16, bottom: 16, left: 16, right: 16 }}>
                        <Text style={{ color: '#c00', fontSize: 14 }}>Remove</Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </ScrollView>
              </View>
            )}
          </View>
          {selectedInstrumentKey && (() => {
            const all = [...getSearchableInstrumentsFromOhlcCache(ohlcCache), ...addedInstruments];
            const inst = all.find((i) => i.key === selectedInstrumentKey);
            const ltp = niftyIndiciesLtp?.[selectedInstrumentKey]?.last_price ?? niftyIndiciesOhlc?.[selectedInstrumentKey]?.last_price;
            const ohlc = niftyIndiciesOhlc?.[selectedInstrumentKey]?.ohlc;
            const fmt = (v) => (v != null ? Number(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '–');
            return (
              <View style={styles.selectedInstrumentBlock}>
                <Text style={styles.suggestedStrikesTitle}>Selected</Text>
                <Text style={styles.suggestedStrike}>{(inst?.name || '').replace(/^NIFTY\s+/i, '') || selectedInstrumentKey}</Text>
                <View style={styles.priceDetailsBlock}>
                  {ltp != null && (
                    <Text style={styles.strikeLtp}>LTP: ₹{fmt(ltp)}</Text>
                  )}
                  {ohlc && (
                    <View style={styles.ohlcRow}>
                      <Text style={styles.ohlcLabel}>O</Text><Text style={styles.ohlcValue}>{fmt(ohlc.open)}</Text>
                      <Text style={styles.ohlcLabel}>H</Text><Text style={styles.ohlcValue}>{fmt(ohlc.high)}</Text>
                      <Text style={styles.ohlcLabel}>L</Text><Text style={styles.ohlcValue}>{fmt(ohlc.low)}</Text>
                      <Text style={styles.ohlcLabel}>C</Text><Text style={styles.ohlcValue}>{fmt(ohlc.close)}</Text>
                    </View>
                  )}
                </View>
                {niftyIndiciesWatchedPositions[selectedInstrumentKey] && (() => {
                  const w = niftyIndiciesWatchedPositions[selectedInstrumentKey];
                  return (
                    <Text style={styles.rowSmall}>
                      Watching: buy ₹{fmt(w.boughtPrice)} → target ₹{fmt(w.boughtPrice + w.target)}, SL ₹{fmt(w.boughtPrice - w.stopLoss)}
                    </Text>
                  );
                })()}
                <View style={styles.lotTargetSlRow}>
                  <View style={styles.lotTargetSlCell}>
                    <Text style={styles.label}>Lot</Text>
                    <TextInput
                      accessibilityLabel="Lot quantity"
                      ref={niftyIndiciesLotRef}
                      style={styles.input}
                      value={niftyIndiciesLot}
                      onChangeText={setNiftyIndiciesLot}
                      keyboardType="number-pad"
                      placeholder="1"
                      returnKeyType="next"
                      onSubmitEditing={() => niftyIndiciesTargetRef.current?.focus()}
                      blurOnSubmit={false}
                    />
                  </View>
                  <View style={styles.lotTargetSlCell}>
                    <Text style={styles.label}>Target</Text>
                    <TextInput
                      accessibilityLabel="Target price in rupees"
                      ref={niftyIndiciesTargetRef}
                      style={styles.input}
                      value={niftyIndiciesProfitTarget}
                      onChangeText={setNiftyIndiciesProfitTarget}
                      keyboardType="number-pad"
                      placeholder="₹"
                      returnKeyType="next"
                      onSubmitEditing={() => niftyIndiciesStopLossRef.current?.focus()}
                      blurOnSubmit={false}
                    />
                  </View>
                  <View style={styles.lotTargetSlCell}>
                    <Text style={styles.label}>Stop loss</Text>
                    <TextInput
                      accessibilityLabel="Stop loss price in rupees"
                      ref={niftyIndiciesStopLossRef}
                      style={styles.input}
                      value={niftyIndiciesLossTarget}
                      onChangeText={setNiftyIndiciesLossTarget}
                      keyboardType="number-pad"
                      placeholder="₹"
                      returnKeyType="done"
                    />
                  </View>
                </View>
                <View style={{ flexDirection: 'row', gap: 16, marginTop: 12 }}>
                  <TouchableOpacity
                    accessibilityLabel="Buy selected instrument"
                    accessibilityRole="button"
                    style={[styles.buyBtn, niftyIndiciesBuying && styles.watchBtnDisabled, { flex: 1 }]}
                    onPress={handleNiftyIndiciesBuy}
                    disabled={niftyIndiciesBuying || niftyIndiciesSelling}
                  >
                    {niftyIndiciesBuying ? (
                      <ActivityIndicator size="small" color="#fff" />
                    ) : (
                      <Text style={styles.buyBtnText}>Buy</Text>
                    )}
                  </TouchableOpacity>
                  <TouchableOpacity
                    accessibilityLabel="Sell selected instrument"
                    accessibilityRole="button"
                    style={[styles.sellBtn, niftyIndiciesSelling && styles.watchBtnDisabled, { flex: 1 }]}
                    onPress={handleNiftyIndiciesSell}
                    disabled={niftyIndiciesBuying || niftyIndiciesSelling}
                  >
                    {niftyIndiciesSelling ? (
                      <ActivityIndicator size="small" color="#fff" />
                    ) : (
                      <Text style={styles.sellBtnText}>Sell</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            );
          })()}
        </View>
      )}

      {menu === 'Profile' && margins && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Margins</Text>
          {margins.equity?.enabled && (
            <View style={styles.marginBlock}>
              <Text style={styles.marginLabel}>Equity</Text>
              <Text style={styles.marginValue}>
                Net: ₹{Number(margins.equity.net).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
              </Text>
              <Text style={styles.rowSmall}>
                Available: ₹{Number(margins.equity.available?.live_balance ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
              </Text>
            </View>
          )}
          {margins.commodity?.enabled && (
            <View style={styles.marginBlock}>
              <Text style={styles.marginLabel}>Commodity</Text>
              <Text style={styles.marginValue}>
                Net: ₹{Number(margins.commodity.net).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
              </Text>
            </View>
          )}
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
  logoutBtn: { padding: 12, minHeight: 44, justifyContent: 'center' },
  logoutBtnText: { color: t.danger, fontSize: 16 },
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
