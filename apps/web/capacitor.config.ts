/**
 * Capacitor 7 Cross-Platform Native Configuration (Android Google Play + iOS App Store)
 * Run inside `apps/web` when packaging native binaries:
 *   npm i @capacitor/core @capacitor/cli @capacitor/android @capacitor/ios
 *   npx cap add android && npx cap add ios && npx cap sync
 */
const config = {
  appId: 'io.mosa0114.notebookarcade',
  appName: 'ألعاب الدفتر والقلم',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    iosScheme: 'https',
    cleartext: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      backgroundColor: '#CFA05E',
      showSpinner: false,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#1D4ED8',
    },
  },
};

export default config;
