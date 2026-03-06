import React, { useRef, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Platform,
} from 'react-native';
import { WebView } from 'react-native-webview';
import * as Linking from 'expo-linking';
import { getLoginUrl, getRedirectUrl, exchangeToken } from '../kite';
import { saveSession } from '../storage';

const MOCK_SESSION = {
  demo: true,
  access_token: 'demo',
  user_id: 'DEMO0000',
  user_name: 'Demo User',
  email: 'demo@example.com',
};

const REDIRECT_URL = getRedirectUrl();
const isWeb = Platform.OS === 'web';

function parseRedirectUrl(url) {
  try {
    const u = new URL(url);
    const token = u.searchParams.get('request_token');
    const status = u.searchParams.get('status');
    return { token, status };
  } catch {
    return { token: null, status: null };
  }
}

async function handleRedirectUrl(url, onSuccess, onError) {
  const { token, status } = parseRedirectUrl(url);
  if (!token || status !== 'success') return false;
  try {
    const data = await exchangeToken(token);
    await saveSession({
      access_token: data.access_token,
      user_id: data.user_id,
      user_name: data.user_name,
      email: data.email,
    });
    onSuccess();
    return true;
  } catch (e) {
    onError(e);
    return false;
  }
}

export default function LoginScreen({ onLoggedIn }) {
  const [loading, setLoading] = React.useState(false);
  const [exchanging, setExchanging] = React.useState(false);
  const webViewRef = useRef(null);

  // Web: handle return from Kite redirect (URL has ?request_token=...&status=success)
  useEffect(() => {
    if (!isWeb || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const token = params.get('request_token');
    const status = params.get('status');
    if (!token || status !== 'success') return;
    setExchanging(true);
    const url = window.location.href;
    handleRedirectUrl(url, () => {
      window.history.replaceState({}, '', window.location.pathname || '/');
      onLoggedIn();
    }, (e) => {
      setExchanging(false);
      const msg = (e?.message || '').toLowerCase();
      const isCorsOrNetwork = msg.includes('failed to fetch') || msg.includes('network') || (e?.name === 'TypeError');
      const hint = isCorsOrNetwork
        ? ' In the browser, Zerodha API often blocks this (CORS). Use the mobile app (Expo Go or APK) to log in.'
        : '';
      alert('Token exchange failed. ' + (e.message || '') + hint);
    });
  }, [onLoggedIn]);

  useEffect(() => {
    if (isWeb) return;
    const sub = Linking.addEventListener('url', (event) => {
      const url = event?.url;
      if (!url || (!url.startsWith(REDIRECT_URL) && !url.includes('request_token='))) return;
      setLoading(false);
      setExchanging(true);
      handleRedirectUrl(url, onLoggedIn, (e) => {
        setExchanging(false);
        Alert.alert('Error', e.message || 'Token exchange failed.');
      });
    });
    return () => sub.remove();
  }, [onLoggedIn]);

  const handleLoginPress = useCallback(() => {
    if (isWeb) {
      window.location.href = getLoginUrl();
      return;
    }
    setLoading(true);
  }, []);

  const handleNavigationStateChange = useCallback(
    async (navState) => {
      const url = navState?.url || '';
      if (!url) return;

      const isRedirect =
        url.startsWith(REDIRECT_URL) ||
        url.includes('request_token=');

      if (!isRedirect) return;

      setLoading(false);
      setExchanging(true);
      const done = await handleRedirectUrl(url, onLoggedIn, (e) => {
        setExchanging(false);
        Alert.alert('Error', e.message || 'Token exchange failed.');
      });
      if (!done) {
        setExchanging(false);
        const status = parseRedirectUrl(url).status;
        Alert.alert('Login failed', status === 'failure' ? 'Login was denied or failed.' : 'Could not get request token.');
      }
    },
    [onLoggedIn]
  );

  const handleShouldStartLoadWithRequest = useCallback(
    (request) => {
      const url = request.url || '';
      if (url.startsWith(REDIRECT_URL) || url.includes('request_token=')) {
        handleNavigationStateChange({ url });
        return false;
      }
      return true;
    },
    [handleNavigationStateChange]
  );

  const handleDemoPress = useCallback(async () => {
    await saveSession(MOCK_SESSION);
    onLoggedIn();
  }, [onLoggedIn]);

  if (exchanging) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#387ED1" />
        <Text style={styles.exchangingText}>Completing login…</Text>
      </View>
    );
  }

  if (loading && !isWeb) {
    return (
      <View style={styles.flex}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Zerodha login</Text>
          <TouchableOpacity onPress={() => setLoading(false)} style={styles.closeBtn}>
            <Text style={styles.closeBtnText}>Cancel</Text>
          </TouchableOpacity>
        </View>
        <WebView
          ref={webViewRef}
          source={{ uri: getLoginUrl() }}
          onNavigationStateChange={handleNavigationStateChange}
          onShouldStartLoadWithRequest={handleShouldStartLoadWithRequest}
          javaScriptEnabled
          domStorageEnabled
          thirdPartyCookiesEnabled
          sharedCookiesEnabled
          style={styles.webview}
        />
      </View>
    );
  }

  return (
    <View style={styles.centered}>
      <Text style={styles.title}>Zerodha Connect</Text>
      <Text style={styles.subtitle}>Sign in with your Zerodha account</Text>
      <TouchableOpacity style={styles.button} onPress={handleLoginPress} activeOpacity={0.8}>
        <Text style={styles.buttonText}>Login with Zerodha</Text>
      </TouchableOpacity>
      {isWeb && (
        <Text style={styles.webHint}>
          Login in browser may fail (CORS). For real login use the mobile app: Expo Go or build APK.
        </Text>
      )}
      <TouchableOpacity style={styles.demoButton} onPress={handleDemoPress} activeOpacity={0.8}>
        <Text style={styles.demoButtonText}>Try demo (no API key)</Text>
      </TouchableOpacity>
      <Text style={styles.note}>Personal use only. Keep your API secret secure.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    marginBottom: 8,
    color: '#111',
  },
  subtitle: {
    fontSize: 16,
    color: '#666',
    marginBottom: 32,
  },
  button: {
    backgroundColor: '#387ED1',
    paddingVertical: 14,
    paddingHorizontal: 32,
    borderRadius: 8,
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  demoButton: {
    marginTop: 12,
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#387ED1',
  },
  demoButtonText: {
    color: '#387ED1',
    fontSize: 15,
    fontWeight: '500',
  },
  webHint: {
    marginTop: 12,
    fontSize: 12,
    color: '#c00',
    textAlign: 'center',
    paddingHorizontal: 16,
  },
  note: {
    marginTop: 24,
    fontSize: 12,
    color: '#999',
    textAlign: 'center',
  },
  exchangingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#666',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
  },
  closeBtn: {
    padding: 8,
  },
  closeBtnText: {
    color: '#387ED1',
    fontSize: 16,
  },
  webview: {
    flex: 1,
  },
});
