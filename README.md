# Uniform Check

An offline Electron app for macOS and Windows, built with Svelte 5 and SvelteKit. Choose recurring times and days, write an announcement, and select its voice, speed, and volume.

## Download

Get the installer from [GitHub Releases](https://github.com/woahitsraj/uniform-check/releases/latest). Choose `mac-arm64.dmg` for an Apple Silicon Mac, `mac-x64.dmg` for an Intel Mac, or `windows-x64-setup.exe` for Windows. On Mac, open the DMG and drag Uniform Check into Applications. On Windows, run the installer.

The Mac app requires macOS 14 or newer.

The Mac downloads in [Uniform Check 1.1.0](https://github.com/woahitsraj/uniform-check/releases/tag/v1.1.0) are Developer ID signed, notarized by Apple, and include stapled notarization tickets. Windows is currently unsigned and may show a SmartScreen warning. Do not disable system security settings.

## Run

Use Node.js 24 or newer.

On macOS, building also requires Apple's Command Line Tools for `swiftc`. The compiled speech helper ships inside the app, so users installing the app do not need Swift.

```sh
npm ci
npm run dev
```

To run the production UI locally:

```sh
npm run build
npm start
```

## Use

1. Click **Add**, choose a local time, and select its weekdays. Add more reminders as needed.
2. Edit the announcement and volume, then click **Save**. Changes take effect only after saving.
3. Check your connected audio output before clicking **Preview**. Tests use the values currently in the editor, including unsaved text and volume.
4. Close the window to keep reminders running. Use the bell in the menu bar or system tray to reopen, pause, or quit the app.

The Voice menu lists installed voices. Recommended prefers enhanced or premium English voices on macOS and the system's selected speech voice on Windows. Speaking speed ranges from 0.70× to 1.30×. Stop cancels playback and restores the previous volume and mute state.

For better Mac voices, download an enhanced or premium voice in System Settings > Accessibility > Read & Speak > System voice, then click Reload voices in the app. These voices require a one-time download; playback remains offline. See [Apple's voice instructions](https://support.apple.com/en-euro/guide/mac-help/mchlp2290/27/mac/27). The app cannot improve the quality of a compact voice that is already installed. Windows lists voices available to System.Speech; Narrator-only natural voices may not be available to that API.

The app temporarily unmutes the current audio output and changes its volume, then restores the previous volume and mute setting after speech, including ordinary speech errors. It does not switch from headphones to built-in speakers. Fixed-volume outputs may reject system volume changes. Force-quitting the app or its native speech process during playback can prevent restoration.

Schedules follow the laptop's local timezone and clock. The computer must be awake, the user logged in, and the app running. Reminders missed during sleep or shutdown are skipped. On resume the current minute is skipped too. Reminders at the same time are combined into one announcement; a reminder due while an announcement is already speaking is treated as covered by that announcement. Each saved reminder is claimed before speaking to avoid repeating it after a restart. Failed announcements are shown in the app and are not automatically retried.

Enable **Start at login** in the installed app to start in the background. Development mode does not change system login settings. Closing the window preserves unsaved edits in memory, but quitting does not save them.

## Build installers

```sh
npm run package:mac
npm run package:win
```

Build the macOS DMG/ZIP on a Mac and the Windows NSIS installer on Windows. Outputs go in `release/`. Publishing a GitHub release automatically builds Apple Silicon Mac, Intel Mac, and Windows installers and attaches them to that release. A manually triggered workflow saves installers as workflow artifacts. Builds are unsigned until you configure your own Apple signing/notarization and Windows signing credentials.

## Check

For a signed Mac release, install a Developer ID Application certificate with its private key and configure a `notarytool` Keychain profile named `uniform-check-notary`. Then run `npm run package:mac:signed`. Set `APPLE_KEYCHAIN_PROFILE` to use another profile, and `CSC_NAME` to select a certificate if more than one is installed. This command requires signing and notarization, signs the native speech helper too, and verifies the stapled app with Gatekeeper. Installers go in `release-signed/`.

To build the other Mac architecture on the same machine, use `npm run package:mac:signed -- x64` or `npm run package:mac:signed -- arm64`. The native speech helper is compiled for the selected architecture before packaging. Signed output is separated into `release-signed/x64/` and `release-signed/arm64/`.

Certificates and credentials stay outside the project. The CI workflow builds unsigned test installers; it does not have your signing credentials. Signed Mac releases are built locally and uploaded after verification. New workflow runs preserve existing release assets. Avoid rerunning the original v1.1.0 build, which predates that protection and could overwrite signed downloads.

```sh
npm run check
npm test
npm run build
```

The focused tests cover local-day scheduling, duplicate prevention, invalid settings, and durable storage. Native Windows speech and Core Audio require a Windows machine for verification.

## Implementation

The Electron main process owns the scheduler, settings file, and native playback. The SvelteKit renderer is a static app served through a restricted local `app://` protocol, with no Node integration. A sandboxed preload exposes only settings and announcement operations. IPC validates both its sender and the settings payload, following [Electron's security guidance](https://www.electronjs.org/docs/latest/tutorial/security).

macOS uses a compiled AVFoundation helper for speech and AppleScript for system volume. Its voice catalog includes the installed voice's quality and omits novelty voices. Windows uses Windows PowerShell, System.Speech, and the Core Audio default playback endpoint. Cancellation kills only the Mac speech helper, with volume restoration in Electron's finally block. Windows cancellation signals the worker to stop speech and run its own finally block. The message is passed as an argument or base64 value, never interpolated as executable script. No API keys, accounts, cloud services, or network calls are needed at runtime.

Settings and the last claimed minute per reminder are stored atomically in `reminders.json` under Electron's user-data folder. If the file is unreadable, the app preserves it, shows an error, and blocks saving rather than silently overwriting it.
