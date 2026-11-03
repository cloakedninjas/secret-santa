const express = require('express');
const app = require('../lib/app');
const {safeEqual, createRateLimiter} = require('../lib/security');

const config = app.getConfig();
const router = new express.Router();

const loginLimiter = createRateLimiter({windowMs: 15 * 60 * 1000, max: 10});
const signupLimiter = createRateLimiter({windowMs: 60 * 60 * 1000, max: 20});

const renderIndex = (res, extra = {}) => {
  res.render('index', Object.assign({
    title: config.title,
    deadline: config.deadline,
    spendLimit: config['spend-limit'],
    error: null,
    values: {}
  }, extra));
};

router.get('/', function (req, res) {
  renderIndex(res);
});

router.post('/save', function (req, res) {
  if (!signupLimiter.hit(req.ip)) {
    res.status(429);
    renderIndex(res, {error: 'Too many sign-ups from your address, try again later', values: req.body});
    return;
  }

  try {
    app.addSubscriber(req.body);
  } catch (err) {
    res.status(400);
    renderIndex(res, {error: err.message, values: req.body});
    return;
  }

  res.render('registered');
});

router.get('/login', app.ensureLoggedIn, function (req, res) {
  res.render('login');
});

router.post('/login', app.ensureLoggedIn, function (req, res, next) {
  if (loginLimiter.blocked(req.ip)) {
    res.status(429);
    res.render('login', {error: 'Too many attempts, try again later'});
    return;
  }

  const password = req.body.password;

  if (typeof password === 'string' && safeEqual(password, config['admin-password'])) {
    loginLimiter.reset(req.ip);
    app.initSession(req, (err) => {
      if (err) {
        next(err);
        return;
      }

      res.redirect('/admin');
    });
  } else {
    loginLimiter.hit(req.ip);
    res.status(401);
    res.render('login', {
      error: 'Incorrect password'
    });
  }
});

module.exports = router;
