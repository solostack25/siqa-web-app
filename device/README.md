# Siqa Home (the tablet)

One repo, one push: siqa.us, the iOS/Android apps and the tablet all update from `master`.

| Part | Where | How it reaches the tablet |
|---|---|---|
| Screens: clock, salah row, Gems, Ask Siqa, settings, Quran tab | `device/web/` | Vercel builds them into `siqa.us/device/` on every deploy. Tablets check every ~5 min, download, keep a copy for offline, and switch over the next time they're on the home screen. |
| Learn Quran and anything else on siqa.us | `app/`, `components/`, `lib/` | Live on siqa.us; the tablet opens it in its site view. |
| Native shell: lockdown, Wi-Fi, voice, athan audio, updater | `device/android/` | `.github/workflows/device-apk.yml` builds and signs it and publishes it to the `device-latest` release. Tablets install it silently (checked every 6 h, or Settings → Check for updates). |

## Signing key (once)
APKs must always be signed with `siqa-home.keystore`. Keep a backup of it and its password
somewhere safe, and add both as repo secrets (Settings → Secrets and variables → Actions):
- `DEVICE_KEYSTORE_B64` = base64 of the keystore
- `DEVICE_KEYSTORE_PASSWORD` = its password

## Local builds
```
node device/web/build.mjs /tmp/device        # screens → /tmp/device/index.html (open in Chrome)
node device/web/build.mjs device/android/assets
KEYSTORE=... KEYSTORE_PASS=... VERSION_CODE=8 device/android/build.sh   # needs aapt, dalvik-exchange, zipalign, apksigner
```

## Setting up a tablet
Factory reset → skip Google sign-in → enable USB debugging, then:
```
adb install -r SiqaHome.apk
adb shell dpm set-device-owner us.siqa.device/.AdminReceiver
adb reboot
```
