import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator,
  TextInput,
} from 'react-native';
import { getSession } from '../storage';
import {
  kiteGet,
  getQuoteLtp,
  placeOrder,
  INDEX_KEYS,
  buildOptionSymbol,
  getOptionInstrumentKey,
  getStrikesAroundAtm,
  getIndexKeyForUnderlying,
  roundToStrike,
} from '../kite';

const POLL_INTERVAL_MS = 8000;
const TARGET_POINTS_DEFAULT = 10;

const INDEX_OPTIONS = [
  { key: 'NIFTY', label: 'Nifty 50' },
  { key: 'BANKNIFTY', label: 'Bank Nifty' },
];

/** Shared content: all automated trading options (used in Home menu and in AutoTrade screen). */
export function AutoTradeContent({ session: initialSession }) {
  const [session, setSession] = useState(initialSession);
  const [indexUnderlying, setIndexUnderlying] = useState('NIFTY');
  const [indexLtp, setIndexLtp] = useState(null);
  const [strikeOptions, setStrikeOptions] = useState([24400, 24500, 24600, 24700]);
  const [strike, setStrike] = useState(24500);
  const [optionType, setOptionType] = useState('CE');
  const [targetPoints, setTargetPoints] = useState(String(TARGET_POINTS_DEFAULT));
  const [vix, setVix] = useState(null);
  const [watching, setWatching] = useState(false);
  const [status, setStatus] = useState('Idle');
  const [position, setPosition] = useState(null);
  const [ltp, setLtp] = useState(null);
  const [placing, setPlacing] = useState(false);
  const pollRef = useRef(null);

  // Max number of trades (orders) for this session; empty = unlimited
  const [maxTrades, setMaxTrades] = useState('');
  const [tradesCount, setTradesCount] = useState(0);
  const tradesCountRef = useRef(0);

  useEffect(() => {
    getSession().then((s) => s?.access_token && setSession(s));
  }, []);

  const indexKey = getIndexKeyForUnderlying(indexUnderlying);

  // Fetch index LTP and compute strike options for selected index
  useEffect(() => {
    if (!session?.access_token) return;
    const fetchIndexLtp = async () => {
      if (session.demo) {
        const mockLtp = indexUnderlying === 'BANKNIFTY' ? 50100 : 24520;
        setIndexLtp(mockLtp);
        setStrikeOptions(getStrikesAroundAtm(indexUnderlying, mockLtp, 3));
        return;
      }
      try {
        const quote = await getQuoteLtp(session.access_token, [indexKey]);
        const ltp = quote?.[indexKey]?.last_price;
        if (ltp != null) {
          setIndexLtp(ltp);
          setStrikeOptions(getStrikesAroundAtm(indexUnderlying, ltp, 3));
        }
      } catch (_) {
        setIndexLtp(null);
        setStrikeOptions(indexUnderlying === 'BANKNIFTY' ? [49900, 50000, 50100, 50200] : [24400, 24500, 24600, 24700]);
      }
    };
    fetchIndexLtp();
  }, [session?.access_token, session?.demo, indexUnderlying, indexKey]);

  // When index or strike options change, ensure selected strike is in list; else set to ATM or middle strike
  useEffect(() => {
    if (strikeOptions.length === 0) return;
    if (!strikeOptions.includes(strike)) {
      const atm = indexLtp != null ? roundToStrike(indexUnderlying, indexLtp) : null;
      const fallback = strikeOptions.includes(atm) ? atm : strikeOptions[Math.floor(strikeOptions.length / 2)];
      setStrike(fallback != null ? fallback : strikeOptions[0]);
    }
  }, [indexUnderlying, strikeOptions, indexLtp]);

  const tradingsymbol = buildOptionSymbol(indexUnderlying, strike, optionType);
  const instrumentKey = getOptionInstrumentKey(indexUnderlying, strike, optionType);

  const fetchVixAndLtp = useCallback(async () => {
    const s = session || (await getSession());
    if (!s?.access_token) return;
    try {
      const keys = [INDEX_KEYS.INDIA_VIX, instrumentKey];
      const quote = await getQuoteLtp(s.access_token, keys);
      setVix(quote[INDEX_KEYS.INDIA_VIX]?.last_price ?? null);
      setLtp(quote[instrumentKey]?.last_price ?? null);
    } catch (_) {
      setVix(null);
      setLtp(null);
    }
  }, [session, instrumentKey]);

  useEffect(() => {
    if (session?.access_token && !session?.demo) {
      fetchVixAndLtp();
      const t = setInterval(fetchVixAndLtp, 15000);
      return () => clearInterval(t);
    }
    if (session?.demo) {
      setVix(14.5);
      setLtp(92);
    }
  }, [session, fetchVixAndLtp]);

  const checkAndExit = useCallback(async () => {
    const s = session || (await getSession());
    if (!s?.access_token || s?.demo || !position || placing) return;

    const max = maxTrades.trim() ? Number(maxTrades) : null;
    if (max != null && tradesCountRef.current >= max) {
      setStatus('Max trades reached.');
      return;
    }

    const target = Number(targetPoints) || TARGET_POINTS_DEFAULT;
    const avg = Number(position.average_price) || 0;
    const last = Number(ltp) || 0;
    const qty = Number(position.quantity) || 0;

    if (qty > 0) {
      if (last - avg >= target) {
        setPlacing(true);
        setStatus('Placing exit (target hit)…');
        try {
          await placeOrder(s.access_token, {
            tradingsymbol: position.tradingsymbol,
            exchange: position.exchange || 'NFO',
            transaction_type: 'SELL',
            order_type: 'MARKET',
            quantity: Math.abs(qty),
            product: position.product || 'NRML',
            validity: 'DAY',
          });
          tradesCountRef.current += 1;
          setTradesCount(tradesCountRef.current);
          setStatus('Target hit. Exit order placed.');
          setPosition(null);
        } catch (e) {
          setStatus(`Exit failed: ${e.message || 'Error'}`);
          Alert.alert('Exit failed', e.message || 'Could not place exit order');
        } finally {
          setPlacing(false);
        }
      }
    } else if (qty < 0) {
      if (avg - last >= target) {
        setPlacing(true);
        setStatus('Placing exit (target hit)…');
        try {
          await placeOrder(s.access_token, {
            tradingsymbol: position.tradingsymbol,
            exchange: position.exchange || 'NFO',
            transaction_type: 'BUY',
            order_type: 'MARKET',
            quantity: Math.abs(qty),
            product: position.product || 'NRML',
            validity: 'DAY',
          });
          tradesCountRef.current += 1;
          setTradesCount(tradesCountRef.current);
          setStatus('Target hit. Exit order placed.');
          setPosition(null);
        } catch (e) {
          setStatus(`Exit failed: ${e.message || 'Error'}`);
          Alert.alert('Exit failed', e.message || 'Could not place exit order');
        } finally {
          setPlacing(false);
        }
      }
    }
  }, [session, position, ltp, targetPoints, placing, maxTrades]);

  const poll = useCallback(async () => {
    const s = session || (await getSession());
    if (!s?.access_token) return;

    if (s.demo) {
      setPosition({
        tradingsymbol,
        exchange: 'NFO',
        product: 'NRML',
        quantity: 25,
        average_price: 82,
      });
      setLtp(92);
      setStatus('Demo: watching (simulated position)');
      return;
    }

    try {
      const [positionsRes, quoteRes] = await Promise.all([
        kiteGet('/portfolio/positions', s.access_token),
        getQuoteLtp(s.access_token, [instrumentKey]),
      ]);
      const net = positionsRes?.net || [];
      const pos = net.find((p) => p.tradingsymbol === tradingsymbol && Number(p.quantity) !== 0);
      const last = quoteRes?.[instrumentKey]?.last_price ?? null;

      setLtp(last);
      setPosition(pos || null);

      if (pos) {
        setStatus('Position found. Watching for target…');
        await checkAndExit();
      } else {
        setStatus('Watching. No position in this strike yet.');
      }
    } catch (e) {
      setStatus(`Error: ${e.message || 'Fetch failed'}`);
    }
  }, [session, tradingsymbol, instrumentKey, checkAndExit]);

  useEffect(() => {
    if (!watching) {
      if (pollRef.current) clearInterval(pollRef.current);
      pollRef.current = null;
      if (status === 'Watching. No position in this strike yet.' || status.startsWith('Position found')) setStatus('Idle');
      return;
    }
    poll();
    pollRef.current = setInterval(poll, POLL_INTERVAL_MS);
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [watching, strike, optionType, indexUnderlying, session?.access_token, session?.demo]);

  const pointsDiff = position && ltp != null
    ? (Number(position.quantity) > 0 ? Number(ltp) - Number(position.average_price) : Number(position.average_price) - Number(ltp))
    : null;

  return (
    <>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Number of trades</Text>
        <Text style={styles.hint}>Limit how many orders automation can place this session. Leave empty for unlimited.</Text>
        <Text style={styles.label}>Max trades</Text>
        <TextInput
          style={styles.input}
          value={maxTrades}
          onChangeText={setMaxTrades}
          keyboardType="number-pad"
          placeholder="e.g. 5 (empty = unlimited)"
        />
        <View style={styles.tradesCountRow}>
          <Text style={styles.rowSmall}>Trades this session: {tradesCount}</Text>
          <TouchableOpacity onPress={() => { tradesCountRef.current = 0; setTradesCount(0); }}>
            <Text style={styles.resetCountText}>Reset count</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Watch one strike (volatility / VIX)</Text>
        <Text style={styles.hint}>Select index and strike. When you have a position in that strike, we monitor LTP and auto-exit when profit reaches target points.</Text>

        <Text style={styles.label}>Index</Text>
        <View style={styles.typeRow}>
          {INDEX_OPTIONS.map((opt) => (
            <TouchableOpacity
              key={opt.key}
              style={[styles.typeBtn, indexUnderlying === opt.key && styles.typeBtnActive]}
              onPress={() => setIndexUnderlying(opt.key)}
            >
              <Text style={[styles.typeBtnText, indexUnderlying === opt.key && styles.typeBtnTextActive]}>{opt.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
        {indexLtp != null && (
          <Text style={styles.rowSmall}>Index LTP: ₹{Number(indexLtp).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</Text>
        )}

        <Text style={styles.label}>Strike</Text>
        <View style={styles.strikeRow}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.strikeScroll}>
            {strikeOptions.map((s) => (
              <TouchableOpacity
                key={s}
                style={[styles.strikeChip, strike === s && styles.strikeChipActive]}
                onPress={() => setStrike(s)}
              >
                <Text style={[styles.strikeChipText, strike === s && styles.strikeChipTextActive]}>{s}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        <Text style={styles.label}>Option type</Text>
        <View style={styles.typeRow}>
          <TouchableOpacity
            style={[styles.typeBtn, optionType === 'CE' && styles.typeBtnActive]}
            onPress={() => setOptionType('CE')}
          >
            <Text style={[styles.typeBtnText, optionType === 'CE' && styles.typeBtnTextActive]}>CE</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.typeBtn, optionType === 'PE' && styles.typeBtnActive]}
            onPress={() => setOptionType('PE')}
          >
            <Text style={[styles.typeBtnText, optionType === 'PE' && styles.typeBtnTextActive]}>PE</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.label}>Capture target (points)</Text>
        <TextInput
          style={styles.input}
          value={targetPoints}
          onChangeText={setTargetPoints}
          keyboardType="number-pad"
          placeholder="10"
        />

        <View style={styles.vixRow}>
          <Text style={styles.label}>India VIX</Text>
          <Text style={styles.vixValue}>{vix != null ? vix.toFixed(2) : '—'}</Text>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Status</Text>
        <Text style={styles.statusText}>{status}</Text>
        {position && (
          <View style={styles.positionInfo}>
            <Text style={styles.rowSmall}>Symbol: {position.tradingsymbol}</Text>
            <Text style={styles.rowSmall}>Qty: {position.quantity} · Avg: ₹{Number(position.average_price || 0).toFixed(2)}</Text>
            {ltp != null && <Text style={styles.rowSmall}>LTP: ₹{Number(ltp).toFixed(2)}</Text>}
            {pointsDiff != null && (
              <Text style={[styles.pointsDiff, pointsDiff >= 0 ? styles.pnlPositive : styles.pnlNegative]}>
                Points: {pointsDiff >= 0 ? '+' : ''}{pointsDiff.toFixed(1)} (target: {Number(targetPoints) || TARGET_POINTS_DEFAULT})
              </Text>
            )}
          </View>
        )}
        {placing && <ActivityIndicator size="small" color="#387ED1" style={styles.loader} />}
      </View>

      <TouchableOpacity
        style={[styles.watchBtn, watching && styles.watchBtnActive]}
        onPress={() => setWatching(!watching)}
        disabled={placing}
      >
        <Text style={[styles.watchBtnText, watching && styles.watchBtnTextActive]}>
          {watching ? 'Stop watching' : 'Start watching'}
        </Text>
      </TouchableOpacity>
    </>
  );
}

export default function AutoTradeScreen({ session: initialSession, onBack }) {
  const [session, setSession] = useState(initialSession);
  useEffect(() => {
    getSession().then((s) => s?.access_token && setSession(s));
  }, []);
  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack} style={styles.backBtn}>
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Automated trade</Text>
      </View>
      <AutoTradeContent session={session} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, paddingBottom: 32 },
  contentWrap: { paddingBottom: 16 },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 20 },
  backBtn: { padding: 8, marginRight: 8 },
  backBtnText: { fontSize: 16, color: '#387ED1' },
  title: { fontSize: 20, fontWeight: '700', color: '#111' },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  cardTitle: { fontSize: 16, fontWeight: '600', marginBottom: 8, color: '#333' },
  hint: { fontSize: 13, color: '#666', marginBottom: 12, lineHeight: 18 },
  label: { fontSize: 14, fontWeight: '500', color: '#555', marginBottom: 6 },
  strikeRow: { marginBottom: 12 },
  strikeScroll: { marginHorizontal: -4 },
  strikeChip: { paddingHorizontal: 14, paddingVertical: 8, marginRight: 8, borderRadius: 8, backgroundColor: '#f0f0f0' },
  strikeChipActive: { backgroundColor: '#387ED1' },
  strikeChipText: { fontSize: 14, color: '#333', fontWeight: '500' },
  strikeChipTextActive: { color: '#fff' },
  typeRow: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  typeBtn: { paddingHorizontal: 20, paddingVertical: 10, borderRadius: 8, backgroundColor: '#f0f0f0' },
  typeBtnActive: { backgroundColor: '#387ED1' },
  typeBtnText: { fontSize: 15, fontWeight: '600', color: '#333' },
  typeBtnTextActive: { color: '#fff' },
  input: { borderWidth: 1, borderColor: '#ddd', borderRadius: 8, padding: 12, fontSize: 16, marginBottom: 12 },
  tradesCountRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  resetCountText: { fontSize: 13, color: '#387ED1', fontWeight: '500' },
  vixRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  vixValue: { fontSize: 16, fontWeight: '600', color: '#333' },
  statusText: { fontSize: 14, color: '#555', marginBottom: 8 },
  positionInfo: { marginTop: 4 },
  rowSmall: { fontSize: 13, color: '#666', marginBottom: 2 },
  pointsDiff: { fontSize: 14, fontWeight: '600', marginTop: 4 },
  pnlPositive: { color: '#0d8050' },
  pnlNegative: { color: '#c00' },
  loader: { marginTop: 8 },
  watchBtn: { backgroundColor: '#387ED1', borderRadius: 12, padding: 16, alignItems: 'center' },
  watchBtnActive: { backgroundColor: '#c00' },
  watchBtnDisabled: { opacity: 0.5 },
  watchBtnText: { fontSize: 16, fontWeight: '600', color: '#fff' },
  watchBtnTextActive: { color: '#fff' },
});
