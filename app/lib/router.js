const path = require('node:path');
const express = require('express');
const engine = require('ejs-locals');
const cookieParser = require('cookie-parser');
const session = require('express-session');
const secretSanta = require('../lib/app');
const {securityHeaders} = require('../lib/security');
const config = secretSanta.getConfig();

const requiredSettings = {
  'cookie-secret': 'COOKIE_SECRET',
  'session-secret': 'SESSION_SECRET',
  'admin-password': 'ADMIN_PASSWORD'
};
const missingSettings = Object.keys(requiredSettings)
    .filter((key) => config[key].trim() === '')
    .map((key) => requiredSettings[key]);

if (missingSettings.length) {
  console.error(`Startup aborted: the following variables in .env are blank: ${missingSettings.join(', ')}`);
  console.error('Please define a value for each of them and restart.');
  process.exit(1);
}

const app = express();

app.disable('x-powered-by');
if (process.env.TRUST_PROXY) {
  app.set('trust proxy', process.env.TRUST_PROXY === 'true' ? 1 : process.env.TRUST_PROXY);
}

const indexController = require('../controllers/index');
const adminController = require('../controllers/admin');

app.engine('ejs', engine);
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, '../views'));

app.use(securityHeaders);
app.use(express.static(path.join(__dirname, '../../public')));
app.use(express.urlencoded({extended: false, limit: '10kb'}));
app.use(cookieParser(config['cookie-secret']));

app.use(session({
  secret: config['session-secret'],
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: 'auto',
    maxAge: 2 * 60 * 60 * 1000
  }
}));

app.use('/', indexController);
app.use('/admin', adminController);

const port = process.env.PORT || 3000;

const server = app.listen(port, process.env.IP, function () {
  console.log('Listening on port %d', server.address().port);
});
