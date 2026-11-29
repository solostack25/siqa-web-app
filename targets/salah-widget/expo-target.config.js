/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = (config) => ({
  type: 'widget',
  name: 'SalahWidget',
  displayName: 'Siqa Salah',
  bundleIdentifier: '.salahwidget',
  deploymentTarget: '17.0',
  icon: '../../assets/icon.png',
  colors: {
    $accent: '#D4AC73',
    $widgetBackground: '#0A0F1C',
  },
  // Same App Group as the app, so the app can hand over the prayer times.
  entitlements: {
    'com.apple.security.application-groups':
      config.ios.entitlements['com.apple.security.application-groups'],
  },
});
