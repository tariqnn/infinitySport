// Hostinger drops the `public` folder when it deploys, so the logo, photos and
// video were missing on the live site. It always keeps `.next/static`, so a copy
// is placed there. next.config.ts sends requests to it when `public` is missing.
const fs = require('node:fs');
const path = require('node:path');

const source = path.join(__dirname, 'public');
const target = path.join(__dirname, '.next', 'static', 'public-files');
fs.rmSync(target, { recursive: true, force: true });
fs.cpSync(source, target, { recursive: true });
console.log(`[copy-public] ${fs.readdirSync(target).length} files kept in .next/static/public-files`);
