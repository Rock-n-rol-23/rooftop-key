/* Public build options. Never put bot tokens, webhook secrets or user data here.
   Leave these values blank for the standalone, ad-free web edition. */
window.RKPlatformConfig = Object.freeze({
  platform: 'auto', // auto | web | telegram | yandex
  api: '',           // HTTPS address of the game backend, including /api
  bot: '',           // Bot username, without @
  app: '',           // Mini App short name, empty for a main Mini App
  adsGram: Object.freeze({hint:'', rescue:'', double:'', archive:'', gift:''}),
  yandexSdk: '',     // Yandex archive uses /sdk.js. On a custom domain use the official external SDK URL.
  yandexGame: '',    // Public game URL for sharing from the Yandex edition
  analytics: true    // Without api, events stay in a bounded, in-memory log.
});
