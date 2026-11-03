const fs = require('node:fs');
const dotenv = require('dotenv');
const {generateSecrets} = require('./app/lib/setup');

const exampleEnvFile = '.example.env';
const envFile = '.env';
const storageDir = 'data';
const storageFile = `${storageDir}/storage.json`;

if (!fs.existsSync(envFile)) {
  // create .env from the example
  fs.copyFileSync(exampleEnvFile, envFile);
  generateSecrets(envFile);

  // create storage
  fs.mkdirSync(storageDir, {recursive: true});
  fs.writeFileSync(storageFile, JSON.stringify({
    subscribers: []
  }));

  console.warn('No .env file detected, one has been created from .example.env');
  console.log('COOKIE_SECRET and SESSION_SECRET have been generated for you');
  console.log('Set ADMIN_PASSWORD and modify .env as needed, then start the app again');
} else {
  dotenv.config({path: envFile, quiet: true});
  require('./app/lib/router');
}
