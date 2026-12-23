import { defineManifest } from '@crxjs/vite-plugin'
import pkg from './package.json'

export default defineManifest({
  manifest_version: 3,
  name: 'PinSpin',
  version: pkg.version,
  description: 'Float a page video above other apps, rotate it, or pin part of your screen.',
  permissions: ['storage', 'downloads', 'offscreen'],
  host_permissions: ['<all_urls>'], // read the wanted part of a video file from any site
  background: { service_worker: 'src/background/index.ts', type: 'module' },
  action: { default_popup: 'src/popup/index.html' as string, default_title: 'PinSpin' },
  content_scripts: [{
    js: ['src/content/index.ts'],
    matches: ['<all_urls>'],
  }],
})
