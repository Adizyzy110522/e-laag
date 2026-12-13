# E-Laag

E-Laag is a free tour guide app for Leyte, made by Cazmire Creates. "Laag" is Bisaya for going out
on a trip. The app works offline: the map of Region 8, its roads and its towns ship inside it, and
places, events and photos are saved on the phone once they've downloaded.

It's built with Expo (SDK 58, React Native, TypeScript) and a small Cloudflare Worker backend. The
repo holds four parts:

| Folder | What it is |
|---|---|
| [`mobile/`](mobile/) | E-Laag, the app people use |
| [`dev/`](dev/) | E-laag: Dev, where the owner adds towns, places, events and photos |
| [`backend/`](backend/) | the API both apps talk to (Workers, D1, R2) |
| [`shared/`](shared/) | code the apps and the backend have in common |

## Setting up on Windows

These steps use `mobile/`. Setting up `dev/` works the same way.

### Tools

| Tool | Version | Notes |
|---|---|---|
| Git for Windows | any recent | keep the default line endings (`core.autocrlf=true`) |
| Node.js | 24.x ([`mobile/.nvmrc`](mobile/.nvmrc)) | comes with npm 11 |
| JDK | Android Studio's bundled `jbr`, or JDK 17+ | point `JAVA_HOME` at it |
| Android SDK | platform `android-37`, NDK `27.1.12297006`, CMake 3.31.6 | install it at `C:\Android\Sdk`, set `ANDROID_HOME`, and add `platform-tools` and `emulator` to `PATH` |

Install the SDK packages from Android Studio (SDK Manager → SDK Tools → Show Package Details) or
with `sdkmanager`. In PowerShell, `sdkmanager.bat` splits package names at the `;`, so list them in
a text file, one per line, and run `sdkmanager --package_file=packages.txt`.

Don't put the SDK in a folder with a space in its path. Android Studio's default,
`%LOCALAPPDATA%\Android\Sdk`, has one whenever your Windows username does. The C++ build then calls
the compiler by its short DOS name, clang stops treating it as the C++ compiler, and linking fails
with hundreds of `undefined symbol: std::__ndk1::...` errors. Use `C:\Android\Sdk`, and set the same
path in Android Studio (Settings → Languages & Frameworks → Android SDK) so it doesn't download a
second copy.

### Clone

```powershell
git clone https://github.com/Adizyzy110522/e-laag.git C:\dev\e-laag
cd C:\dev\e-laag
```

Keep the repo at a short path like this one. Deep inside `Documents`, the Android C++ build runs
past Windows' 260-character path limit. Mapping a drive letter with `subst` doesn't get around it.

### Install, test, build

```powershell
cd mobile
npm ci                                  # exact versions from package-lock.json
npm test                                # everything should pass
npx tsc --noEmit                        # type check
npx expo prebuild --platform android    # generates android/, which isn't in git
```

Before the first native build, create `mobile/android/local.properties`:

```properties
sdk.dir=C\:/Android/Sdk
cmake.dir=C\:/Android/Sdk/cmake/3.31.6
```

The CMake line matters. The default CMake 3.22.1 ships an old `ninja` that fails with "Filename
longer than 260 characters" on gesture-handler's generated files, even with long paths turned on.
If you ever delete `android/`, you'll need this file again.

Then plug in a phone with USB debugging on (or start an emulator) and run:

```powershell
npm run android
```

The first build takes about half an hour; after that it's a couple of minutes. For everyday work
you only need `npx expo start --dev-client`, since code changes reload on their own. With a phone on
USB, run `adb reverse tcp:8081 tcp:8081` too, and again each time you replug it.

A few things that have bitten before:

- Run one build at a time. Two at once (VS Code and Android Studio, say) write into the same `.cxx`
  folders and fail with odd CMake errors like `CMAKE_RC_COMPILER not set`.
- If you change the SDK location or the CMake version, delete `mobile/android/app/.cxx` and every
  `mobile/node_modules/*/android/.cxx` first. They remember the old paths.
- On Infinix and Xiaomi phones, turning on Developer options isn't enough: switch on USB debugging
  too and accept the prompt on the phone.
- If Windows sees the phone but `adb devices` doesn't, run `adb kill-server` then `adb start-server`.
- `INSTALL_FAILED_UPDATE_INCOMPATIBLE` means a copy signed with a different key is already
  installed. Uninstall it (`adb uninstall com.cazmire.elaag`), which also deletes its data.

## Building APKs

From the repo root, in a terminal you can watch:

```powershell
powershell -ExecutionPolicy Bypass -File .\build-apks.ps1            # both apps
powershell -ExecutionPolicy Bypass -File .\build-apks.ps1 -Only dev  # just E-laag: Dev
```

It builds each app in turn, copies `E-Laag.apk` and `E-Laag-Dev.apk` to the Desktop, and plays a
sound when it's done.

### The release key

Both apps are signed with one private key. Phone installers (Infinix's, for one) refuse apps signed
with Android's public debug key, and app stores won't take them either, so the build script stops if
an APK comes out debug-signed.

To set the key up on a new PC, run `make-release-key.ps1` once and type a password. The key goes in
`%USERPROFILE%\.elaag\elaag-release.jks` and its settings in `%USERPROFILE%\.gradle\gradle.properties`,
both outside the repo. Keep a backup of the key file and its password somewhere other than the PC:
every update has to be signed with the same key, and installed copies can't be updated without it.

The signing itself lives in `shared/android/release-signing.gradle`. Each app has a small
`withReleaseSigning` config plugin that hooks it into `android/app/build.gradle`, so it survives
`expo prebuild`. Moving a phone from a debug-signed copy to a release-signed one means uninstalling
the old copy once.

## Dev stats

The three cards under your name on Dev's Home show how many people have E-Laag open right now,
how many installs there are, and how much of the free 10 GB of photo storage is used. Tap one for
the Stats screen, which splits storage between E-Laag's photos and the Cazmire Creates galleries (they share
the same Cloudflare account) and shows the database size.

The counts work on their own. E-Laag sends a random ID with its version check, made from nothing
about the person or phone, and the backend counts the IDs it has seen. Someone counts as live if
their app checked in during the last 10 minutes. Downloads stay at 0 until the website exists.

Storage needs a read-only Cloudflare key, set up once. In the Cloudflare dashboard, go to My
Profile, then API Tokens, and create a custom token with one permission, Account, Account
Analytics, Read, limited to this account. Then, in `backend/`:

```powershell
npx wrangler secret put CF_ANALYTICS_TOKEN   # paste the token
npx wrangler secret put CF_ACCOUNT_ID        # paste the account ID from the dashboard
```

Until both are set, the storage line shows a dash and the Stats screen says the key is missing.

## Finding your way around

- `mobile/app/` has E-Laag's screens: Home, a town, a place, events, the report form and settings.
- `mobile/src/` has the components, the offline map (tiles, routing, GPS) and the theme.
- `mobile/assets/map/` is the bundled map of Region 8.
- `dev/app/` has Dev's screens: Municipalities, a town's places, and the place and event editors.
- `backend/src/` is the API, and `backend/migrations/` its database tables.
- `mobile/docs/superpowers/` holds a design note and a plan for each feature.
- `CLAUDE.md` is the project brief for working on it with Claude Code.
