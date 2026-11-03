const express = require('express');
const app = require('../lib/app');
const {csrfToken, verifyCsrf} = require('../lib/security');

const router = new express.Router();

router.use(app.ensureLoggedIn);
router.use(csrfToken);

router.get('/', (req, res) => {
  const storage = app.getStorage();

  res.render('admin', {
    subscribers: storage.subscribers,
    alreadySent: app.haveEmailsAlreadySent()
  });
});

/**
 * Wraps a send action so failures are shown to the admin rather than
 * reporting success (or leaking a stack trace).
 *
 * @param {Function} action async function returning the recipient list
 * @return {Function} express handler
 */
const sendAction = (action) => async (req, res) => {
  try {
    const recipients = await action();
    res.render('admin-review-send', {recipients, error: null});
  } catch (err) {
    console.error('Sending emails failed:', err);
    res.status(500);
    res.render('admin-review-send', {recipients: [], error: err.message});
  }
};

router.post('/create-send', verifyCsrf, sendAction(() => app.createAndSendEmails()));

router.post('/re-send', verifyCsrf, sendAction(() => app.resendRecipientList()));

router.post('/regenerate', verifyCsrf, sendAction(() => app.createAndSendEmails({regenerate: true})));

module.exports = router;
