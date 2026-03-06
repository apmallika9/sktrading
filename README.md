# Zerodha Connect – Mobile App (no backend)

Sample mobile app that integrates with **Zerodha Kite Connect API** using only the app (no backend). Suitable for **personal/private use** only.

## Flow

1. You tap **Login with Zerodha** → in-app WebView opens Kite login.
2. You sign in on Zerodha (with 2FA if enabled).
3. Zerodha redirects to the URL you registered (e.g. `zerodhaconnect://kite/callback` or an https URL).
4. The app captures the `request_token` from that redirect, then exchanges it for an `access_token` **inside the app** (using your API key and secret from config).
5. The app uses the `access_token` to call Kite APIs (profile, margins) and shows the data.

## Prerequisites

- Node.js 18+
- [Expo CLI](https://docs.expo.dev/get-started/installation/) (or use `npx expo`)
- Zerodha trading account with [2FA TOTP](https://support.zerodha.com/category/trading-and-markets/general-kite/login-credentials-of-trading-platforms/articles/time-based-otp-setup) enabled
- [Kite Connect](https://developers.kite.trade/) app with API key and secret

## Setup

1. **Clone / open the project and install dependencies**

   ```bash
   cd c:\repos\demo_test
   npm install
   ```

2. **Configure Kite credentials (personal use only)**

   - Copy `src/config.example.js` to `src/config.js`.
   - In [Kite Developer Console](https://developers.kite.trade/), note your **API key** and **API secret**.
   - Set **Redirect URL** for your app. Two options:
     - **Custom scheme (recommended for mobile):** e.g. `zerodhaconnect://kite/callback`  
       Use the same value in `src/config.js` as `KITE_REDIRECT_URL`.
     - **HTTPS URL:** e.g. `https://your-domain.com/kite-redirect`  
       Use that exact base URL (without query params) as `KITE_REDIRECT_URL` in `src/config.js`. The app will detect the redirect when the WebView loads this URL with `request_token` and `status`.
   - In `src/config.js`, set:
     - `KITE_API_KEY` = your API key  
     - `KITE_API_SECRET` = your API secret  
     - `KITE_REDIRECT_URL` = redirect URL you registered (custom scheme or https base URL).

3. **Run the app**

   ```bash
   npx expo start
   ```

   Then run on device/emulator (e.g. press `a` for Android or `i` for iOS).

## Run without Expo Go

If your device doesn’t support Expo Go, use one of these:

### Option 1: Web (browser)

Run the app in the browser (PC or phone):

```bash
npx expo start
```

Then press **`w`** in the terminal, or run:

```bash
npm run web
```

- **Kite redirect for web:** In [Kite Developer Console](https://developers.kite.trade/), add a redirect URL that points to your web app, e.g.:
  - Local: `http://localhost:8081/` (use the port Expo shows in the terminal)
  - Same network (phone): `http://192.168.0.184:8081/` (replace with your PC’s IP and port)
- In `src/config.js`, set `KITE_REDIRECT_URL` to that same URL (e.g. `http://localhost:8081/` or `http://192.168.0.184:8081/`).
- Login will redirect the full page to Kite; after login you are sent back to the app with the token.

### Option 2: Development build (APK on your device)

Build and install a standalone APK so the app runs without Expo Go:

1. **Install Android Studio** and the Android SDK: [developer.android.com/studio](https://developer.android.com/studio).
2. **Enable USB debugging** on your Android device (Settings → Developer options).
3. Connect the device via USB (or use an Android emulator).
4. From the project folder:

   ```bash
   npx expo run:android
   ```

   This builds the app and installs it on the connected device/emulator. Open the installed app; no Expo Go needed.

## Security (important)

- **Personal use only.** This app does **not** use a backend; the API secret is stored in the app config (`src/config.js`).
- **Do not distribute** the app or share `config.js` with anyone. Anyone with the secret can trade on your account.
- **Do not commit** `src/config.js` to version control (it’s in `.gitignore`).
- For any **public or multi-user** use, you must use a backend that holds the secret and performs the token exchange; the mobile app should only send the `request_token` to your server.

## Project structure

- `App.js` – Entry, navigation, login vs home.
- `src/config.js` – Your Kite API key, secret, and redirect URL (create from `config.example.js`).
- `src/kite.js` – Token exchange and Kite API calls (no backend).
- `src/storage.js` – Local session (e.g. AsyncStorage).
- `src/screens/LoginScreen.js` – WebView login and redirect handling.
- `src/screens/HomeScreen.js` – Profile, margins, and link to Voice trade.
- `src/screens/VoiceTradeScreen.js` – Voice/text command to place buy/sell orders.
- `src/voice/parseCommand.js` – Parses commands like “Buy 10 Reliance”, “Sell 5 Infosys”.

## Kite Connect docs

- [Kite Connect v3](https://kite.trade/docs/connect/v3/)
- [Mobile / desktop apps](https://kite.trade/docs/connect/v3/apps/)
- [Authentication](https://kite.trade/docs/connect/v3/user/)
