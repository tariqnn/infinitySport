const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const appName = process.argv[2];
if (!['portal', 'admin'].includes(appName)) {
  throw new Error('Usage: node scripts/hostinger-build-app.js portal|admin');
}

const appRelativePath = path.join('apps', appName);
const appRoot = path.join(root, appRelativePath);
const distDir = appName === 'portal' ? (process.env.PORTAL_BUILD_DIR || '.next-portal-cinematic-v20') : '.next-admin-cinematic-v3';
const buildDir = path.join(appRoot, distDir);
const standaloneDir = path.join(buildDir, 'standalone');
const standaloneAppDir = path.join(standaloneDir, appRelativePath);
const outputDir = path.join(root, 'hostinger-output');
const resolvedOutput = path.resolve(outputDir);
if (path.dirname(resolvedOutput) !== root) throw new Error('Hostinger output path must stay inside the repository root.');

execFileSync('npm', ['run', `build:${appName}`], { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' });
if (!fs.existsSync(path.join(standaloneAppDir, 'server.js'))) {
  throw new Error(`Expected standalone server not found for ${appName}: ${path.join(standaloneAppDir, 'server.js')}`);
}

fs.rmSync(outputDir, { recursive: true, force: true });
fs.mkdirSync(outputDir, { recursive: true });
fs.cpSync(standaloneDir, outputDir, { recursive: true });

const staticSource = path.join(buildDir, 'static');
const staticTarget = path.join(outputDir, appRelativePath, distDir, 'static');
if (fs.existsSync(staticSource)) fs.cpSync(staticSource, staticTarget, { recursive: true, force: true });

const publicSource = path.join(appRoot, 'public');
const publicTarget = path.join(outputDir, appRelativePath, 'public');
if (fs.existsSync(publicSource)) fs.cpSync(publicSource, publicTarget, { recursive: true, force: true });

const appSegments = appRelativePath.split(path.sep);
fs.writeFileSync(
  path.join(outputDir, 'server.js'),
  `const path = require('node:path');\nconst appEntry = path.join(__dirname, ...${JSON.stringify(appSegments)}, 'server.js');\nprocess.chdir(path.dirname(appEntry));\nrequire(appEntry);\n`,
  'utf8',
);

console.log(`[hostinger-build] Ready: ${appName} -> ${path.relative(root, outputDir)}`);
