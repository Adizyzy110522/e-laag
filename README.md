# E-Laag

A free, offline-first tour guide app for places in Leyte (Matalom, Bato, Hilongos), by Cazmire Creates.
Built with Expo SDK 58 (React Native 0.88, expo-router, TypeScript). The app lives in [`mobile/`](mobile/).

## Set up on a new Windows laptop

### 1. Install the tools

| Tool | Version used | Notes |
|---|---|---|
| Git for Windows | any recent | Line endings: keep the default (`core.autocrlf=true`). |
| Node.js | **24.x** (see [`mobile/.nvmrc`](mobile/.nvmrc)) | npm 11 comes with it. |
| JDK | the `jbr` bundled with Android Studio (or JDK 17+) | Set `JAVA_HOME` to it. |
| Android SDK | platforms `android-36`, build-tools 36, NDK `27.1.12297006`, CMake 3.22.1 / 3.31.6 | Default path `%LOCALAPPDATA%\Android\Sdk`. Set `ANDROID_HOME` to it and add `%ANDROID_HOME%\platform-tools` to `PATH`. |

You don't need Android Studio's interface: `sdkmanager` (in the SDK's `cmdline-tools`) can install
everything.

- **PowerShell note:** `sdkmanager.bat` splits package names at `;`. Put the packages in a text file,
  one per line, and run `sdkmanager --package_file=packages.txt`.

### 2. Clone to a SHORT path

```powershell
git clone https://github.com/Adizyzy110522/e-laag.git C:\dev\cazmire-tourguide
cd C:\dev\cazmire-tourguide
git checkout feature/place-map-modal   # the latest work, until it's merged into master
```

> **Keep the path short (like `C:\dev\...`).** The Android C++ build (react-native-screens etc.)
> fails past Windows' 260-character path limit when the repo lives deep under `Documents`.
> Mapping a drive with `subst` doesn't help, because autolinking resolves the real path.

### 3. Install and run

```powershell
cd mobile
npm ci                      # exact versions from package-lock.json
npm test                    # jest; everything should pass
npx tsc --noEmit            # type check
npm run android             # = expo run:android: builds the native app and installs it
```

- `android/` isn't in git (it's generated). The first `npm run android` creates it, and a full first
  native build takes about **30 minutes**. Later builds are much faster.
- Plug a phone in (USB debugging on) or start an emulator first. `adb devices` should list it.
- After the first install, day-to-day you only need `npx expo start --dev-client`. With a phone on USB,
  also run `adb reverse tcp:8081 tcp:8081`, again after every replug. Code changes hot-reload, and only
  native changes need `npm run android` again.
- **If a CMake error mentions the version**, add
  `cmake.dir=C:/Users/<you>/AppData/Local/Android/Sdk/cmake/3.31.6` to `mobile/android/local.properties`.

### 4. Phone tips

- **Infinix / Xiaomi:** after turning on Developer options, also enable **USB debugging**, then accept
  the "Allow USB debugging?" prompt on the phone.
- **Phone not listed** although Windows sees it: run `adb kill-server` and then `adb start-server`.
- **Install fails with `INSTALL_FAILED_UPDATE_INCOMPATIBLE`:** a build signed with a different key is
  already on the phone. Uninstall it first (`adb uninstall com.cazmire.elaag`); this deletes its data.

## Where things are

- `mobile/app/`: screens (expo-router): Home, area, place, report, settings.
- `mobile/src/`: components, map engine (offline tiles, routing, GPS), theme, sample data.
- `mobile/assets/map/`: the bundled offline map of Region 8 (tiles, roads, towns, glyphs).
- `mobile/docs/superpowers/`: design specs and implementation plans, one per feature.
- `CLAUDE.md`: project context and conventions, for working with Claude Code.
