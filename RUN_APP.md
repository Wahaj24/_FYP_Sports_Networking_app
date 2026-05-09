# 🏃 Running Your Sports Matchmaking App

## Quick Start

### **Option 1: Using NPM Scripts (Recommended)**

```bash
# Standard development mode (shows menu to choose device)
npm start

# Directly open in web browser
npm run web

# Directly open in Android Emulator
npm run android

# Directly open in iOS Simulator
npm run ios
```

---

## **Option 2: Using Windows Batch Script**

### **Simple Usage:**
```cmd
# Development mode (interactive menu)
start.bat

# Or just double-click start.bat in File Explorer
```

### **With Options:**
```cmd
# Open directly in Web Browser
start.bat web

# Open directly in Android Emulator
start.bat android

# Open directly in iOS Simulator
start.bat ios

# Clear cache and start fresh
start.bat --clear-cache

# Use tunnel mode (cloud connection, no LAN needed)
start.bat --tunnel

# Reset .expo folder completely
start.bat reset
```

---

## **Option 3: Using PowerShell Script**

### **Basic Usage:**
```powershell
# Open PowerShell in the project folder and run:
.\start.ps1

# Or with explicit mode:
.\start.ps1 -Mode dev
```

### **With Options:**
```powershell
# Open in specific platform
.\start.ps1 -Mode web
.\start.ps1 -Mode android
.\start.ps1 -Mode ios

# Clear cache on startup
.\start.ps1 -ClearCache

# Use tunnel mode
.\start.ps1 -Tunnel

# Reset Expo cache
.\start.ps1 -Mode reset
```

**Note:** If PowerShell execution policy blocks this, run first:
```powershell
Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
```

---

## **Keyboard Shortcuts in Development**

Once the Expo server is running, you can press:

| Key | Action |
|-----|--------|
| **a** | Open in Android Emulator |
| **i** | Open in iOS Simulator |
| **w** | Open in Web Browser |
| **r** | Reload app |
| **c** | Clear cache |
| **d** | Debug JS |
| **m** | Toggle dev menu |
| **q** | Quit Expo CLI |

---

## **First Time Setup**

### **1. Install Dependencies**
```bash
npm install
```

### **2. Set Up Environment Variables**
Create `.env.local` in the project root:
```
EXPO_PUBLIC_SUPABASE_URL=your_supabase_url
EXPO_PUBLIC_SUPABASE_KEY=your_public_anon_key
```

### **3. Apply Database Schema**
- Go to Supabase SQL Editor
- Copy entire contents of `supabase/schema.sql`
- Paste and execute in Supabase

### **4. Start Development**
```bash
npm start
```
Then press 'a' for Android, 'i' for iOS, or 'w' for Web.

---

## **Troubleshooting**

### **"Cannot find expo"**
```bash
npm install -g expo-cli
# or
npx expo@latest --version
```

### **Port 8081 Already in Use**
```bash
# Kill process using port 8081
# Windows PowerShell:
Get-Process | Where-Object { $_.Handles -eq 8081 } | Stop-Process -Force

# Then restart
npm start
```

### **Cache Issues**
```bash
# Clear all Expo cache
npm start -- --clear

# Or use the script
start.bat --clear-cache
```

### **Android Emulator Not Found**
- Install Android Studio
- Create a virtual device via AVD Manager
- Ensure Android SDK is in PATH

---

## **Development Tips**

✅ **Hot Reload** - App reloads when you save files (enabled by default)

✅ **Fast Refresh** - Preserves component state during reloads

✅ **Network Inspection** - Use Expo DevTools to inspect API calls

✅ **Logs** - Check terminal for detailed error messages

✅ **Supabase Auth** - Auto-saved to AsyncStorage, persists across sessions

---

## **Deployment**

When ready to build for production:

```bash
# Create native APK for Android
eas build --platform android

# Create IPA for iOS (requires Apple developer account)
eas build --platform ios

# Or create web build
eas build --platform web
```

More info: https://docs.expo.dev/build/introduction/

---

**Questions?** Check [Expo Docs](https://docs.expo.dev) or [Supabase Docs](https://supabase.com/docs)
