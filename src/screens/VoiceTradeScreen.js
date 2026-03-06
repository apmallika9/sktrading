import React, { useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Alert,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { getSession } from '../storage';
import { placeOrder } from '../kite';
import { parseVoiceCommand } from '../voice/parseCommand';

const isWeb = Platform.OS === 'web';

function useSpeechRecognition() {
  const [listening, setListening] = useState(false);
  const [supported, setSupported] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!isWeb || typeof window === 'undefined') return;
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    setSupported(!!SpeechRecognition);
  }, []);

  const startListening = useCallback((onResult) => {
    if (!isWeb || typeof window === 'undefined') return;
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setError('Speech not supported');
      return;
    }
    setError(null);
    const rec = new SpeechRecognition();
    rec.continuous = false;
    rec.interimResults = false;
    rec.lang = 'en-IN';
    rec.onstart = () => setListening(true);
    rec.onend = () => setListening(false);
    rec.onresult = (e) => {
      const transcript = e.results?.[0]?.[0]?.transcript ?? '';
      if (transcript.trim()) onResult(transcript.trim());
    };
    rec.onerror = (e) => {
      setListening(false);
      setError(e.error === 'not-allowed' ? 'Microphone permission denied' : e.error);
    };
    rec.start();
  }, []);

  return { startListening, listening, supported, error };
}

export default function VoiceTradeScreen({ session: initialSession, onBack }) {
  const [session, setSession] = useState(initialSession);
  const [commandText, setCommandText] = useState('');
  const [parsed, setParsed] = useState(null);
  const [placing, setPlacing] = useState(false);
  const [result, setResult] = useState(null);

  const { startListening, listening, supported, error } = useSpeechRecognition();

  useEffect(() => {
    getSession().then((s) => s?.access_token && setSession(s));
  }, []);

  const handleParse = useCallback(() => {
    setResult(null);
    const cmd = parseVoiceCommand(commandText);
    setParsed(cmd);
    if (!cmd) {
      setResult({ error: 'Could not parse. Try: "Buy 10 Reliance" or "Sell 5 Infosys"' });
    }
  }, [commandText]);

  const handlePlaceOrder = useCallback(async () => {
    if (!parsed) return;
    setPlacing(true);
    setResult(null);
    try {
      const s = session || (await getSession());
      if (!s?.access_token) {
        setResult({ error: 'Not logged in' });
        setPlacing(false);
        return;
      }
      if (s.demo) {
        setResult({
          success: true,
          message: `Demo: ${parsed.transaction_type} ${parsed.quantity} ${parsed.tradingsymbol} (no real order)`,
        });
        setPlacing(false);
        return;
      }
      const orderParams = {
        tradingsymbol: parsed.tradingsymbol,
        exchange: parsed.exchange || 'NSE',
        transaction_type: parsed.transaction_type,
        order_type: parsed.order_type || 'MARKET',
        quantity: String(parsed.quantity),
        product: parsed.product || 'MIS',
        validity: parsed.validity || 'DAY',
      };
      if (parsed.order_type === 'LIMIT' && parsed.price != null) {
        orderParams.price = String(parsed.price);
      }
      const data = await placeOrder(s.access_token, orderParams);
      setResult({
        success: true,
        message: `Order placed. Order ID: ${data?.order_id || '—'}`,
      });
      setParsed(null);
      setCommandText('');
    } catch (e) {
      setResult({ error: e.message || 'Order failed' });
    } finally {
      setPlacing(false);
    }
  }, [parsed, session]);

  const handleVoiceResult = useCallback((transcript) => {
    setCommandText(transcript);
    const cmd = parseVoiceCommand(transcript);
    setParsed(cmd);
    setResult(null);
  }, []);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack} style={styles.backBtn}>
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Voice trade</Text>
      </View>

      <Text style={styles.hint}>
        Equity: &quot;Buy 10 Reliance&quot;, &quot;Sell 5 Infosys at 2500&quot;. Options: &quot;Buy 1 lot Nifty 24500 CE&quot;, &quot;Sell Bank Nifty 40000 PE&quot;, or full symbol &quot;Buy 25 NIFTY08FEB2424500CE&quot;
      </Text>

      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          placeholder="e.g. Buy 10 Reliance"
          value={commandText}
          onChangeText={setCommandText}
          onSubmitEditing={handleParse}
          editable={!listening}
        />
        {isWeb && supported && (
          <TouchableOpacity
            style={[styles.micBtn, listening && styles.micBtnActive]}
            onPress={() => startListening(handleVoiceResult)}
            disabled={listening}
          >
            <Text style={styles.micBtnText}>{listening ? 'Listening…' : '🎤'}</Text>
          </TouchableOpacity>
        )}
      </View>
      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      <TouchableOpacity style={styles.parseBtn} onPress={handleParse}>
        <Text style={styles.parseBtnText}>Parse command</Text>
      </TouchableOpacity>

      {parsed && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Order preview</Text>
          <Text style={styles.row}>
            {parsed.transaction_type} {parsed.quantity} {parsed.tradingsymbol}
            {parsed.price != null ? ` @ ₹${parsed.price}` : ''}
          </Text>
          <Text style={styles.rowSmall}>
            {parsed.order_type} • {parsed.product} • {parsed.exchange}
            {parsed.isOption ? ' • Option' : ''}
          </Text>
          <TouchableOpacity
            style={styles.placeBtn}
            onPress={handlePlaceOrder}
            disabled={placing}
          >
            {placing ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Text style={styles.placeBtnText}>Place order</Text>
            )}
          </TouchableOpacity>
        </View>
      )}

      {result && (
        <View style={[styles.card, result.error ? styles.cardError : styles.cardSuccess]}>
          <Text style={result.error ? styles.resultError : styles.resultSuccess}>
            {result.error || result.message}
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, paddingBottom: 32 },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  backBtn: { padding: 8, marginRight: 8 },
  backBtnText: { fontSize: 16, color: '#387ED1' },
  title: { fontSize: 20, fontWeight: '700', color: '#111' },
  hint: { fontSize: 14, color: '#666', marginBottom: 12 },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
  },
  micBtn: {
    padding: 12,
    backgroundColor: '#f0f0f0',
    borderRadius: 8,
  },
  micBtnActive: { backgroundColor: '#387ED1' },
  micBtnText: { fontSize: 18 },
  errorText: { fontSize: 12, color: '#c00', marginBottom: 8 },
  parseBtn: {
    backgroundColor: '#387ED1',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: 16,
  },
  parseBtnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#eee',
  },
  cardError: { borderColor: '#fcc', backgroundColor: '#fff5f5' },
  cardSuccess: { borderColor: '#cfc', backgroundColor: '#f5fff5' },
  cardTitle: { fontSize: 16, fontWeight: '600', marginBottom: 8, color: '#333' },
  row: { fontSize: 16, color: '#111', marginBottom: 4 },
  rowSmall: { fontSize: 14, color: '#666', marginBottom: 12 },
  placeBtn: {
    backgroundColor: '#28a745',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  placeBtnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  resultError: { color: '#c00', fontSize: 14 },
  resultSuccess: { color: '#0a0', fontSize: 14 },
});
