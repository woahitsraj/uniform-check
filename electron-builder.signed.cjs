const { build } = require('./package.json');

module.exports = {
  ...build,
  forceCodeSigning: true,
  directories: { ...build.directories, output: 'release-signed' },
  mac: {
    ...build.mac,
    hardenedRuntime: true,
    notarize: true,
    entitlements: 'electron/entitlements.mac.plist',
    entitlementsInherit: 'electron/entitlements.mac.plist',
    // Locale data is covered by the framework's resource seal.
    signIgnore: ['\\.lproj/locale\\.pak$'],
    binaries: ['Contents/Resources/app.asar.unpacked/electron/speech-mac']
  }
};
