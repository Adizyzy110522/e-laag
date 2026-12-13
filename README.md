# E-Laag

A free, offline-first tour guide app for places in Leyte, by Cazmire Creates. Built with Expo SDK 58
(React Native 0.88, expo-router, TypeScript) and a Cloudflare Worker backend.

- [`mobile/`](mobile/): E-Laag, the app people use.
- [`dev/`](dev/): E-laag: Dev, the owner's app for towns, places, events and photos.
- [`backend/`](backend/): the API both apps talk to (Cloudflare Workers, D1, R2).
- [`shared/`](shared/): code the apps and the backend share.

The setup steps below are written for `mobile/`; `dev/` is set up the same way.

## Set up on a new Windows laptop

### 1. Install the tools

| Tool | Version used | Notes |
|---|---|---|
| Git for Windows | any recent | Line endings: keep the default (`core.autocrlf=true`). |
| Node.js | **24.x** (see [`mobile/.nvmrc`](mobile/.nvmrc)) | npm 11 comes with it. |
| JDK | the `jbr` bundled with Android Studio (or JDK 17+) | Set `JAVA_HOME` to it. |
| Android SDK | platform `android-37`, NDK `27.1.12297006`, **CMake 3.31.6** | Put it at a path **without spaces**, like `C:\Android\Sdk` (see below). Set `ANDROID_HOME` to it and add `%ANDROID_HOME%\platform-tools` and `%ANDROID_HOME%\emulator` to `PATH`. Gradle downloads build-tools 37 by itself. |

You can install the SDK packages from Android Studio (**SDK Manager → SDK Tools → Show Package Details**)
or with `sdkmanager` (in the SDK's `cmdline-tools`).

- **PowerShell note:** `sdkmanager.bat` splits package names at `;`. Put the packages in a text file,
  one per line, and run `sdkmanager --package_file=packages.txt`.

> **The SDK path must not contain spaces.** Android Studio's default, `%LOCALAPPDATA%\Android\Sdk`,
> has a space in it when your Windows username does (like `C:\Users\First Last\...`). Then the C++
> build calls the compiler by its short DOS name (`CLANG_~1.EXE`), clang no longer knows it's the
> C++ compiler, and linking fails with hundreds of `undefined symbol: std::__ndk1::...` errors.
> Use `C:\Android\Sdk`, and set it in Android Studio under **Settings → Languages & Frameworks →
> Android SDK → Android SDK Location** so it doesn't download a second copy somewhere else.

### 2. Clone to a SHORT path

```powershell
git clone https://github.com/Adizyzy110522/e-laag.git C:\dev\cazmire-tourguide
cd C:\dev\cazmire-tourguide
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
npx expo prebuild --platform android   # creates android/ (it's generated, not in git)
```

Before the first native build, create `mobile/android/local.properties` so the build uses the SDK
path above and CMake 3.31.6:

```properties
sdk.dir=C\:/Android/Sdk
cmake.dir=C\:/Android/Sdk/cmake/3.31.6
```

CMake 3.22.1 (the default) comes with an old `ninja` that fails with "Filename longer than 260
characters" on gesture-handler's generated files, even with Windows long paths turned on. 3.31.6
doesn't. If you ever delete `android/`, create this file again.

Then build and install:

```powershell
npm run android             # = expo run:android: builds the native app and installs it
```

- A full first native build takes about **30 minutes**. Later builds take a couple of minutes.
- Plug a phone in (USB debugging on) or start an emulator first (Android Studio → **Device Manager**).
  `adb devices` should list it.
- Run only one build at a time. Two builds at once (say, one in VS Code and one in Android Studio)
  write into the same `.cxx` folders and can fail with odd CMake errors such as
  `CMAKE_RC_COMPILER not set`. Stop the extra one and build again.
- After the first install, day-to-day you only need `npx expo start --dev-client`. With a phone on USB,
  also run `adb reverse tcp:8081 tcp:8081`, again after every replug. Code changes hot-reload, and only
  native changes need `npm run android` again.
- **After changing the SDK location or CMake version**, delete the old C++ build caches before
  building again: `mobile/android/app/.cxx` and every `mobile/node_modules/*/android/.cxx`. They
  remember the old paths.

### 4. Phone tips

- **Infinix / Xiaomi:** after turning on Developer options, also enable **USB debugging**, then accept
  the "Allow USB debugging?" prompt on the phone.
- **Phone not listed** although Windows sees it: run `adb kill-server` and then `adb start-server`.
- **Install fails with `INSTALL_FAILED_UPDATE_INCOMPATIBLE`:** a build signed with a different key is
  already on the phone. Uninstall it first (`adb uninstall com.cazmire.elaag`); this deletes its data.

## Build APKs for a phone

Run this in a terminal you can see, so Gradle's live progress bar shows:

```powershell
powershell -ExecutionPolicy Bypass -File .\build-apks.ps1            # both apps
powershell -ExecutionPolicy Bypass -File .\build-apks.ps1 -Only dev  # just E-Laag Dev
```

It shows a step counter for each app, then copies `E-Laag.apk` and `E-Laag-Dev.apk` to the
Desktop, and plays a tone and a voice when it's done (or failed).

### The release key

Both apps are signed with one private release key. Phone installers (Infinix's, for one) reject
apps signed with Android's public debug key, and app stores need a private key too. So the build
script refuses to hand over a debug-signed APK.

- **Once per PC:** `powershell -ExecutionPolicy Bypass -File .\make-release-key.ps1`, and type a
  password. It creates `%USERPROFILE%\.elaag\elaag-release.jks` and puts the `ELAAG_RELEASE_*`
  settings in `%USERPROFILE%\.gradle\gradle.properties`. Neither is in the repo.
- **Back up the key file and its password** outside the PC. Every update must be signed with the same
  key: without it, installed copies can't be updated.
- `shared/android/release-signing.gradle` does the signing. Each app's `withReleaseSigning` config
  plugin applies it in `android/app/build.gradle`, so it survives `expo prebuild`.
- Switching from the debug key to the release key means uninstalling the old copy once (see
  `INSTALL_FAILED_UPDATE_INCOMPATIBLE` above).

## Where things are

- `mobile/app/`: screens (expo-router): Home, area, place, report, settings.
- `mobile/src/`: components, map engine (offline tiles, routing, GPS), theme, sample data.
- `mobile/assets/map/`: the bundled offline map of Region 8 (tiles, roads, towns, glyphs).
- `mobile/docs/superpowers/`: design specs and implementation plans, one per feature.
- `dev/app/`: Dev's screens: Home, Municipalities, a town's places, the place and event editors.
- `backend/src/` and `backend/migrations/`: the API and its D1 database tables.
- `shared/`: places, events and towns (with their checks), the theme, and the release signing.
- `CLAUDE.md`: project context and conventions, for working with Claude Code.
