// Writes capacitor.config.json from environment variables, so each tenant/build can point at its own Vercel URL.
// Usage: ELEVATE_APP_URL=https://learn.example.com ELEVATE_APP_NAME="JLR Excellence" node configure.mjs
import { writeFileSync } from 'node:fs';
const url = (process.env.ELEVATE_APP_URL ?? 'https://your-app.vercel.app').replace(/\/$/, '');
const host = new URL(url).host;
const config = {
  appId: process.env.ELEVATE_APP_ID ?? 'com.axeno.elevate',
  appName: process.env.ELEVATE_APP_NAME ?? 'JLR Excellence',
  webDir: 'www',
  server: { url: `${url}/home`, cleartext: url.startsWith('http://'), errorPath: 'offline.html', allowNavigation: [host, '*.supabase.co'] },
  android: { allowMixedContent: false, captureInput: true, webContentsDebuggingEnabled: process.env.ELEVATE_DEBUG === 'true' },
  plugins: {
    SplashScreen: { launchShowDuration: 900, backgroundColor: process.env.ELEVATE_SPLASH_COLOR ?? '#1E1E1E', showSpinner: false },
    PushNotifications: { presentationOptions: ['badge', 'sound', 'alert'] },
  },
};
writeFileSync(new URL('./capacitor.config.json', import.meta.url), JSON.stringify(config, null, 2));
console.log(`capacitor.config.json → ${config.server.url} (${config.appId})`);
