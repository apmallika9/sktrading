# Build APK for Android

## Steps

1. **Open a terminal** in the project root: `c:\repos\sktrading1`

2. **Go to the Android folder:**
   ```bash
   cd android
   ```

3. **Build the release APK:**
   ```bash
   .\gradlew.bat assembleRelease
   ```
   (First run can take 5–10 minutes while Gradle downloads dependencies.)

4. **APK output path (after a successful build):**
   ```
   c:\repos\sktrading1\android\app\build\outputs\apk\release\app-release.apk
   ```

## Install on your phone

- Copy `app-release.apk` to your phone (USB, cloud, email, etc.).
- On the phone, open the APK file and allow "Install from unknown sources" if prompted.
- Tap **Install**.

## Troubleshooting

- **"Access is denied"** – Run the terminal as Administrator, or run the same command from Android Studio.
- **SDK not found** – In `android\local.properties` set `sdk.dir` to your Android SDK path (e.g. `C:\\Users\\YourName\\AppData\\Local\\Android\\Sdk`).
- **npm script** – From project root you can run: `npm run build:apk` (runs the Gradle command above).
