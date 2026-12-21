import { defineManifest } from '@crxjs/vite-plugin'
import pkg from './package.json'

export default defineManifest({
  manifest_version: 3,
  name: 'Float Video',
  version: pkg.version,
  description: 'Float a page video above other apps, rotate it and add a second video.',
  permissions: ['storage'],
  content_scripts: [{
    js: ['src/content/index.ts'],
    matches: ['<all_urls>'],
  }],
})
