const fs = require('node:fs');
const crypto = require('node:crypto');

const SECRET_KEYS = ['COOKIE_SECRET', 'SESSION_SECRET'];

/**
 * Fills in any blank secrets in the given .env file with random values.
 * Secrets that already have a value are left untouched.
 *
 * @param {string} envFile path to the .env file
 * @return {string[]} the keys that were generated
 */
function generateSecrets (envFile) {
  let contents = fs.readFileSync(envFile).toString();
  const generated = [];

  for (const key of SECRET_KEYS) {
    const blank = new RegExp(`^${key}=\\s*$`, 'm');

    if (blank.test(contents)) {
      const secret = crypto.randomBytes(32).toString('hex');
      contents = contents.replace(blank, () => `${key}=${secret}`);
      generated.push(key);
    }
  }

  fs.writeFileSync(envFile, contents);

  return generated;
}

module.exports = {generateSecrets};
