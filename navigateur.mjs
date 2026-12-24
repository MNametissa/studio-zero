// Ouvre Chrome (ou Firefox) sans fenêtre, avec la carte graphique. CHROME et FIREFOX donnent leur chemin s'il n'est pas standard.
import { existsSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const trouver = (env, L) => process.env[env] || L.find(existsSync) || (() => { throw Error(`navigateur introuvable : indiquer son chemin dans ${env}`); })();
export const ouvrir = (quoi, plus = []) => puppeteer.launch(quoi === 'firefox'
  ? { browser: 'firefox', executablePath: trouver('FIREFOX', ['/usr/bin/firefox', '/Applications/Firefox.app/Contents/MacOS/firefox']), headless: true, extraPrefsFirefox: { 'media.autoplay.default': 0 } }
  : { executablePath: trouver('CHROME', ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']), headless: true, protocolTimeout: 600000, args: ['--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', ...plus] });
