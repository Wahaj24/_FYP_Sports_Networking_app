# Maestro Automated Testing Guide

This guide details how to set up, run, and maintain Maestro UI tests for the Expo React Native app on Windows.

## 1. Prerequisites
- **Android Emulator**: Ensure you have an Android emulator running (`adb devices` should list `emulator-5554` or similar).
- **Java**: Java must be installed (verify with `java -version`).
- **Node.js & npm**: Required to run the Expo app locally (`node -v` and `npm -v`).
- **Expo Go**: The tests are configured to launch the Expo Go app (`host.exp.exponent`) on the emulator.

## 2. Installation Steps Completed
1. Created the `maestro/` folder containing the following test flows:
   - `login-user.yaml`
   - `login-vendor.yaml`
   - `discover-matches.yaml`
   - `create-match.yaml`
   - `venue-booking.yaml`
   - `vendor-dashboard.yaml`
2. Added `testID` and `accessibilityLabel` identifiers to UI elements (email, password, buttons, tabs) without altering app logic.
3. Attempted automatic Maestro installation via PowerShell. If network issues prevented download, please follow the manual steps below.

### Manual Maestro Installation (If not installed)
1. Download `maestro.zip` from the [GitHub latest release](https://github.com/mobile-dev-inc/maestro/releases/latest).
2. Extract the contents to `C:\maestro`.
3. Add `C:\maestro\bin` to your system's `PATH` environment variable.
4. If PATH does not update immediately, you can use the direct path: `C:\maestro\bin\maestro.bat`.

## 3. How to Start Emulator & Expo
1. **Start the Emulator**: Open Android Studio -> Virtual Device Manager -> Start your emulator. Verify it's connected using:
   ```powershell
   adb devices
   ```
2. **Start Expo**: In your project directory (`C:\coding\playpal2\playpal\playpal`), start the Expo development server:
   ```powershell
   npx expo start -c
   ```
3. Open the app on the emulator by pressing `a` in the Expo terminal.

## 4. How to Run Maestro Tests
Ensure the emulator is running and the Expo app is installed/loaded. Run tests from the project root:

**Login as User:**
```powershell
C:\maestro\bin\maestro.bat test maestro\login-user.yaml
```

**Login as Vendor:**
```powershell
C:\maestro\bin\maestro.bat test maestro\login-vendor.yaml
```

**Discover Matches:**
```powershell
C:\maestro\bin\maestro.bat test maestro\discover-matches.yaml
```

**Create Match:**
```powershell
C:\maestro\bin\maestro.bat test maestro\create-match.yaml
```

**Book Venue:**
```powershell
C:\maestro\bin\maestro.bat test maestro\venue-booking.yaml
```

**Vendor Dashboard:**
```powershell
C:\maestro\bin\maestro.bat test maestro\vendor-dashboard.yaml
```

## 5. Known Limitations
- Maestro interacts with Expo Go, so if your app is built into a standalone APK, you will need to change `appId: host.exp.exponent` to your app's actual package name in the YAML files.
- The `assertVisible` steps assume the app loads quickly. If the emulator is slow, you might need to add `extendedWaitUntil` or `delay` steps in the YAML files.
- Network restrictions on the machine might prevent the automatic download script from fetching Maestro from GitHub; a manual download via browser is recommended in such environments.
