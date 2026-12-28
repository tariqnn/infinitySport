const crypto = require('node:crypto');

if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== 'function') {
  throw new Error('Run this script in an interactive terminal so the password is not echoed.');
}

const iterations = 310_000;
const salt = crypto.randomBytes(16);
let password = '';
process.stdout.write('Password (hidden): ');
process.stdin.setRawMode(true);
process.stdin.setEncoding('utf8');
process.stdin.resume();
process.stdin.on('data', (chunk) => {
  for (const character of chunk) {
    if (character === '\u0003') {
      process.stdout.write('\nCancelled.\n');
      process.exit(130);
    }
    if (character === '\r' || character === '\n') {
      process.stdin.setRawMode(false);
      process.stdin.pause();
      process.stdout.write('\n');
      if (password.length < 14) {
        password = '';
        process.stderr.write('Use a password with at least 14 characters.\n');
        process.exit(1);
      }
      const derived = crypto.pbkdf2Sync(password, salt, iterations, 32, 'sha256');
      password = '';
      process.stdout.write(`pbkdf2-sha256$${iterations}$${salt.toString('base64url')}$${derived.toString('base64url')}\n`);
      process.exit(0);
    }
    if (character === '\u007f' || character === '\b') password = password.slice(0, -1);
    else password += character;
  }
});
