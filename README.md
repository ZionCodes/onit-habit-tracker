# Onit

A personal habit tracker for Android: Expo SDK 57, expo-router, TypeScript, and a Zustand offline-first store that syncs to Supabase.

## Set up after cloning

```bash
git clone https://github.com/ZionCodes/onit-habit-tracker.git habit-tracker
cd habit-tracker
cp .env.example .env      # Supabase URL + publishable key (safe to share; tables use row-level security)
npm install
npx expo start            # open in the Onit dev build on your phone
```

To publish an over-the-air update or build an APK, sign in to Expo first with `npx eas-cli@latest login`. The project is already linked through `extra.eas.projectId` in `app.json`.

## Releasing

Run these before every release:

```bash
npx tsc --noEmit
npx expo lint
npx expo-doctor
npx expo export --platform android
npm test
```

- **JS-only changes** go out as an over-the-air update: `npx eas-cli@latest update --channel preview --environment preview --platform android --message "..."`. The Supabase values come from the EAS `preview` environment (set on expo.dev). After publishing, check the bundle contains them: `grep -a -c xpdqsjcpclyslpseujrn dist/_expo/static/js/android/*.hbc` should print 1.
- **A new APK** (`npx eas-cli@latest build --profile preview --platform android`) is needed only when native modules, permissions, the widget config or the `app.json` version change. The EAS free plan has limited builds, and `runtimeVersion` follows the app version.
- **Dependency upgrades** (`npx expo install --fix`, `npm audit fix`) belong with a new APK build, never in an OTA update. They bump native packages such as `expo-modules-core`, and the installed APK wouldn't match.

## Project layout

- `src/app/`: screens (expo-router)
- `src/components/`: shared UI
- `src/lib/`: store, sync, stats and theme
- `src/widget/`: Android home-screen widgets
- `supabase/`: schema and migrations, run by hand in the Supabase SQL editor
- `docs/`: design notes and the parked Phase 2 plan

No Android SDK or emulator is needed. EAS builds in the cloud, and testing happens on the phone.
