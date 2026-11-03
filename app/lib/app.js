const fs = require('node:fs');
const path = require('node:path');
const ejs = require('ejs');
const SendGridAdapter = require('../adapters/send-grid');

class App {
  constructor () {
    this.config = {
      'title': process.env.TITLE || 'Node Secret Santa',
      'admin-password': process.env.ADMIN_PASSWORD || '',
      'deadline': process.env.DEADLINE || '',
      'spend-limit': process.env.SPEND_LIMIT || '',
      'email-server': {
        'type': process.env.EMAIL_TYPE || 'sendgrid',
        'from-address': process.env.EMAIL_FROM_ADDRESS || '',
        'options': {
          'api-key': process.env.SENDGRID_API_KEY || ''
        }
      },
      'cookie-secret': process.env.COOKIE_SECRET || '',
      'session-secret': process.env.SESSION_SECRET || ''
    };
    this.storageLocation = path.join(__dirname, '../../data/storage.json');
    this.listLocation = path.join(__dirname, '../../data/list.json');
    this.emailTemplateLocation = path.join(__dirname, '../views/email.ejs');
  }

  getConfig () {
    return this.config;
  }

  getStorage () {
    if (!fs.existsSync(this.storageLocation)) {
      return {subscribers: []};
    }

    const db = fs.readFileSync(this.storageLocation);
    return JSON.parse(db.toString());
  }

  /**
   * Writes a file atomically so a crash can't leave truncated JSON behind.
   *
   * @param {string} location
   * @param {*} data
   */
  writeJson (location, data) {
    fs.mkdirSync(path.dirname(location), {recursive: true});

    const tmp = `${location}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data));
    fs.renameSync(tmp, location);
  }

  /**
   * Validates and trims signup input.
   *
   * @param {Object} input raw form fields
   * @return {{errors: string[], data: Object}}
   */
  validateSubscriber (input) {
    const limits = {name: 100, email: 254, colour: 100, animal: 100, idea: 500};
    const data = {};
    const errors = [];

    Object.keys(limits).forEach((field) => {
      const value = input && input[field];
      data[field] = typeof value === 'string' ? value.trim() : '';

      if (data[field].length > limits[field]) {
        errors.push(`${field} is too long`);
      }
    });

    if (!data.name) {
      errors.push('Please enter your name');
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
      errors.push('Please enter a valid email address');
    }

    return {errors, data};
  }

  /**
   * Adds a subscriber. Throws an Error with a user-facing message if the
   * signup is invalid, a duplicate, or the draw has already happened.
   *
   * @param {Object} input raw form fields
   */
  addSubscriber (input) {
    const {errors, data} = this.validateSubscriber(input);

    if (errors.length) {
      throw new Error(errors[0]);
    }

    if (this.haveEmailsAlreadySent()) {
      throw new Error('Sign-ups are closed, the draw has already been made');
    }

    const storage = this.getStorage();
    const email = data.email.toLowerCase();

    if (storage.subscribers.some((s) => s.email.toLowerCase() === email)) {
      throw new Error('That email address is already signed up');
    }

    storage.subscribers.push(data);
    this.writeJson(this.storageLocation, storage);
  }

  haveEmailsAlreadySent () {
    return fs.existsSync(this.listLocation);
  }

  /**
   * Draws names and emails everyone. Refuses to replace an existing draw
   * unless `regenerate` is set.
   */
  async createAndSendEmails ({regenerate = false} = {}) {
    if (!regenerate && this.haveEmailsAlreadySent()) {
      throw new Error('The draw has already been made, use re-send or regenerate instead');
    }

    const list = this.assignRecipients();
    const messages = this.composeEmails(list);

    await this.sendEmails(messages);

    return list;
  }

  async resendRecipientList () {
    if (!this.haveEmailsAlreadySent()) {
      throw new Error('No draw has been made yet');
    }

    const list = JSON.parse(fs.readFileSync(this.listLocation).toString());
    const messages = this.composeEmails(list);

    await this.sendEmails(messages);

    return list;
  }

  assignRecipients () {
    const storage = this.getStorage();
    if (storage.subscribers.length < 2) {
      throw new Error('At least two people must sign up before a draw can be made');
    }

    const subscribers = this.shuffle(storage.subscribers);
    const list = [];

    for (let i = 0; i < subscribers.length; i++) {
      const subscriber = subscribers[i];
      let recipient;

      if (i === subscribers.length - 1) {
        recipient = subscribers[0];
      } else {
        recipient = subscribers[i + 1];
      }

      list.push({
        person: subscriber.email,
        recipient: recipient.email,
        sent: false
      });
    }

    this.writeJson(this.listLocation, list);

    return list;
  }

  composeEmails (emailList) {
    const subject = 'Your Secret Santa drawing';
    const messageBody = fs.readFileSync(this.emailTemplateLocation).toString();
    const subscribers = this.getStorage().subscribers;
    const messages = [];

    for (let i = 0; i < emailList.length; i++) {
      const senderEmail = emailList[i].person;
      const recipientEmail = emailList[i].recipient;
      const sender = this.getItemByEmail(subscribers, senderEmail);
      const recipient = this.getItemByEmail(subscribers, recipientEmail);

      if (sender && recipient) {
        messages.push({
          to: senderEmail,
          subject: subject,
          html: ejs.render(messageBody, {
            name: sender.name,
            recipient: recipient.name,
            colour: recipient.colour,
            animal: recipient.animal,
            idea: recipient.idea,
            deadline: this.config.deadline,
            spendLimit: this.config['spend-limit']
          })
        });
      }
    }

    return messages;
  }

  async sendEmails (messages) {
    const emailConfig = this.config['email-server'];

    if (emailConfig.type !== 'sendgrid') {
      throw new Error(`Unsupported EMAIL_TYPE "${emailConfig.type}", only "sendgrid" is supported`);
    }

    const adapter = new SendGridAdapter(emailConfig.options, emailConfig['from-address']);

    return adapter.send(messages);
  }

  /*
   * Express middleware to check for session
   */
  ensureLoggedIn (req, res, next) {
    if (req.session.user && req.path === '/login') {
      res.redirect('/admin');
    } else if (!req.session.user && req.path !== '/login') {
      res.status(401);
      res.render('login');
    } else {
      next();
    }
  }

  /**
   * Marks the session as logged in. The session id is regenerated to prevent
   * session fixation, which also issues a fresh CSRF token.
   *
   * @param {Object} req
   * @param {Function} callback called with an error, if any
   */
  initSession (req, callback) {
    req.session.regenerate((err) => {
      if (err) {
        callback(err);
        return;
      }

      req.session.user = true;
      callback();
    });
  }

  getItemByEmail (list, email) {
    for (let i = 0; i < list.length; i++) {
      if (list[i].email === email) {
        return list[i];
      }
    }

    return null;
  }

  /**
   * http://bost.ocks.org/mike/shuffle/
   * @param {Array} array
   * @return {Array}
   */
  shuffle (array) {
    let counter = array.length;
    let temp;
    let index;

    // While there are elements in the array
    while (counter > 0) {
      // Pick a random index
      index = Math.floor(Math.random() * counter);

      // Decrease counter by 1
      counter--;

      // And swap the last element with it
      temp = array[counter];
      array[counter] = array[index];
      array[index] = temp;
    }

    return array;
  }
}

module.exports = new App();
