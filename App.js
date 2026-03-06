import React, { useState, useEffect, Suspense } from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { getSession } from './src/storage';
import LoginScreen from './src/screens/LoginScreen';
import HomeScreen from './src/screens/HomeScreen';
import VoiceTradeScreen from './src/screens/VoiceTradeScreen';
import AutoTradeScreen from './src/screens/AutoTradeScreen';

const Stack = createNativeStackNavigator();

/** Set to true to use the legacy (monolithic) HomeScreen; false to use the main HomeScreen. */
const USE_LEGACY_HOME = false;

/** Loaded only when USE_LEGACY_HOME is true – keeps legacy code out of the initial bundle. */
const HomeScreenLegacyLazy = React.lazy(() => import('./src/screens/HomeScreenLegacy'));

export default function App() {
  const [session, setSession] = useState(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    getSession().then((s) => {
      setSession(s);
      setChecking(false);
    });
  }, []);

  if (checking) {
    return null;
  }

  const HomeScreenWrapper = (props) => {
    if (!USE_LEGACY_HOME) {
      return <HomeScreen {...props} session={session} onLogout={() => setSession(null)} />;
    }
    return (
      <Suspense fallback={
        <View style={styles.fallback}>
          <ActivityIndicator size="large" color="#387ED1" />
        </View>
      }>
        <HomeScreenLegacyLazy {...props} session={session} onLogout={() => setSession(null)} />
      </Suspense>
    );
  };
  const VoiceTradeScreenWrapper = (props) => (
    <VoiceTradeScreen {...props} session={session} onBack={() => props.navigation.goBack()} />
  );
  const AutoTradeScreenWrapper = (props) => (
    <AutoTradeScreen {...props} session={session} onBack={() => props.navigation.goBack()} />
  );
  const LoginScreenWrapper = (props) => (
    <LoginScreen {...props} onLoggedIn={() => getSession().then(setSession)} />
  );

  return (
    <NavigationContainer>
      <StatusBar style="auto" />
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {session?.access_token ? (
          <>
            <Stack.Screen name="Home" component={HomeScreenWrapper} />
            <Stack.Screen name="VoiceTrade" component={VoiceTradeScreenWrapper} />
            <Stack.Screen name="AutoTrade" component={AutoTradeScreenWrapper} />
          </>
        ) : (
          <Stack.Screen name="Login" component={LoginScreenWrapper} />
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  fallback: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff' },
});
