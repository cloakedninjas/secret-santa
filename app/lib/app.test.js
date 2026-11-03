const fs = require('fs');
const ejs = require('ejs');
const app = require('./app');
const SendGridAdapter = require('../adapters/send-grid');

describe('App', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('config', () => {
    const envKeys = ['TITLE', 'ADMIN_PASSWORD', 'DEADLINE', 'SPEND_LIMIT', 'EMAIL_TYPE',
      'EMAIL_FROM_ADDRESS', 'SENDGRID_API_KEY', 'COOKIE_SECRET', 'SESSION_SECRET'];
    let originalEnv;

    const loadConfig = () => {
      let config;
      jest.isolateModules(() => {
        config = require('./app').getConfig();
      });
      return config;
    };

    beforeEach(() => {
      originalEnv = {};
      envKeys.forEach((key) => {
        originalEnv[key] = process.env[key];
        delete process.env[key];
      });
    });

    afterEach(() => {
      envKeys.forEach((key) => {
        if (originalEnv[key] === undefined) {
          delete process.env[key];
        } else {
          process.env[key] = originalEnv[key];
        }
      });
    });

    it('should map environment variables onto the config', () => {
      process.env.TITLE = 'Office Santa';
      process.env.ADMIN_PASSWORD = 'admin';
      process.env.DEADLINE = 'Dec 1st';
      process.env.SPEND_LIMIT = '$20';
      process.env.EMAIL_TYPE = 'sendgrid';
      process.env.EMAIL_FROM_ADDRESS = 'santa@example.com';
      process.env.SENDGRID_API_KEY = 'key-123';
      process.env.COOKIE_SECRET = 'cookie';
      process.env.SESSION_SECRET = 'session';

      expect(loadConfig()).toEqual({
        'title': 'Office Santa',
        'admin-password': 'admin',
        'deadline': 'Dec 1st',
        'spend-limit': '$20',
        'email-server': {
          'type': 'sendgrid',
          'from-address': 'santa@example.com',
          'options': {'api-key': 'key-123'}
        },
        'cookie-secret': 'cookie',
        'session-secret': 'session'
      });
    });

    it('should default secrets and password to blank strings when unset', () => {
      const config = loadConfig();

      expect(config['admin-password']).toBe('');
      expect(config['cookie-secret']).toBe('');
      expect(config['session-secret']).toBe('');
      expect(config['email-server'].options['api-key']).toBe('');
    });

    it('should default title and email type', () => {
      const config = loadConfig();

      expect(config.title).toBe('Node Secret Santa');
      expect(config['email-server'].type).toBe('sendgrid');
    });
  });

  describe('ensureLoggedIn()', () => {
    it('should redirect to admin if a user is present and /login is requested', () => {
      const req = {
        session: {
          user: true
        },
        path: '/login'
      };

      const res = {
        redirect: (route) => {
          expect(route).toBe('/admin');
        }
      };

      app.ensureLoggedIn(req, res);
    });

    it('should issue a 401 when not logged in, then render login page', () => {
      const req = {
        session: {
          user: null
        },
        path: '/secret-page'
      };

      const res = {
        status: (code) => {
          expect(code).toBe(401);
        },
        render: (page) => {
          expect(page).toBe('login');
        }
      };

      app.ensureLoggedIn(req, res);
    });

    it('should continue to next middleware if authenticated', (done) => {
      const req = {
        session: {
          user: true
        },
        path: '/secret-page'
      };

      const next = () => {
        done();
      };

      app.ensureLoggedIn(req, null, next);
    });
  });

  describe('initSession()', () => {
    it('should set the session var', () => {
      const req = {
        session: {regenerate: (cb) => cb()}
      };
      const callback = jest.fn();

      app.initSession(req, callback);

      expect(req.session.user).toBe(true);
      expect(callback).toHaveBeenCalledWith();
    });
  });

  describe('haveEmailsAlreadySent()', () => {
    const dummyListLocation = './data/test-list.json';

    beforeAll(() => {
      app.listLocation = dummyListLocation;
    });

    afterAll(() => {
      fs.unlinkSync(dummyListLocation);
    });

    it('should return true if list exists', () => {
      expect(app.haveEmailsAlreadySent()).toBe(false);

      fs.writeFileSync(dummyListLocation, '{}');
      expect(app.haveEmailsAlreadySent()).toBe(true);
    });
  });

  describe('createAndSendEmails()', () => {
    it('should allocate and send emails', async () => {
      const assign = jest.spyOn(app, 'assignRecipients').mockImplementation();
      const composeEmails = jest.spyOn(app, 'composeEmails').mockImplementation();
      const sendEmails = jest.spyOn(app, 'sendEmails').mockImplementation();
      const list = [
        {
          person: 'alice@test.com',
          recipient: 'bob@test.com'
        }, {
          person: 'bob@test.com',
          recipient: 'alice@test.com'
        }
      ];
      const messages = [
        {
          to: 'someone@test.com',
          subject: 'Hello'
        }
      ];

      assign.mockReturnValue(list);
      composeEmails.mockReturnValue(messages);

      await app.createAndSendEmails();

      expect(composeEmails).toHaveBeenCalledWith(list);
      expect(sendEmails).toHaveBeenCalledWith(messages);
    });
  });

  describe('resendRecipientList()', () => {
    const dummyListLocation = './data/test-list.json';

    beforeAll(() => {
      app.listLocation = dummyListLocation;

      const list = [
        {
          person: 'alice@test.com',
          recipient: 'bob@test.com'
        }, {
          person: 'bob@test.com',
          recipient: 'alice@test.com'
        }
      ];

      fs.writeFileSync(dummyListLocation, JSON.stringify(list));
    });

    afterAll(() => {
      fs.unlinkSync(dummyListLocation);
    });

    it('should send emails from existing list', async () => {
      const composeEmails = jest.spyOn(app, 'composeEmails').mockImplementation();
      const sendEmails = jest.spyOn(app, 'sendEmails').mockImplementation();
      const list = [
        {
          person: 'alice@test.com',
          recipient: 'bob@test.com'
        }, {
          person: 'bob@test.com',
          recipient: 'alice@test.com'
        }
      ];
      const messages = [
        {
          to: 'someone@test.com',
          subject: 'Hello'
        }
      ];

      composeEmails.mockReturnValue(messages);

      await app.resendRecipientList();

      expect(composeEmails).toHaveBeenCalledWith(list);
      expect(sendEmails).toHaveBeenCalledWith(messages);
    });
  });

  describe('assignRecipients()', () => {
    const dummyListLocation = './data/test-list.json';

    beforeEach(() => {
      app.listLocation = dummyListLocation;
    });

    afterEach(() => {
      fs.unlinkSync(dummyListLocation);
    });

    it('should shuffle provided users', () => {
      jest.spyOn(app, 'getStorage').mockReturnValue({
        subscribers: [
          {'name': 'Alice'},
          {'name': 'Bob'}
        ]
      });
      const shuffle = jest.spyOn(app, 'shuffle').mockReturnValue([]);

      app.assignRecipients();

      expect(shuffle).toHaveBeenCalledWith(expect.arrayContaining([
        {'name': 'Alice'},
        {'name': 'Bob'}
      ].map((o) => expect.objectContaining(o))));
    });

    it('should output correct format to correct location', () => {
      jest.spyOn(app, 'getStorage').mockReturnValue({
        subscribers: [{}, {}, {}]
      });

      jest.spyOn(app, 'shuffle').mockReturnValue([
        {
          name: 'Alice',
          email: 'alice@test.com'
        }, {
          name: 'Bob',
          email: 'bob@test.com'
        }, {
          name: 'Charlie',
          email: 'charlie@test.com'
        }
      ]);

      const result = app.assignRecipients();
      const list = JSON.parse(fs.readFileSync(dummyListLocation).toString());

      expect(list).toEqual(expect.arrayContaining([
        {
          person: 'alice@test.com',
          recipient: 'bob@test.com',
          sent: false
        }, {
          person: 'bob@test.com',
          recipient: 'charlie@test.com',
          sent: false
        }, {
          person: 'charlie@test.com',
          recipient: 'alice@test.com',
          sent: false
        }
      ]));
      expect(list.length).toBe(3);

      expect(result).toEqual(list);
    });
  });

  describe('getItemByEmail()', () => {
    it('should find items by email', () => {
      const list = [
        {
          name: 'Tim',
          email: 'tim@test.com'
        }, {
          name: 'Jane',
          email: 'jane@test.com'
        }
      ];

      const result = app.getItemByEmail(list, 'jane@test.com');

      expect(result).toEqual({
        name: 'Jane',
        email: 'jane@test.com'
      });
    });

    it('should return null if item is not found', () => {
      const list = [
        {
          name: 'Tim',
          email: 'tim@test.com'
        }, {
          name: 'Jane',
          email: 'jane@test.com'
        }
      ];

      const result = app.getItemByEmail(list, 'daniel@test.com');

      expect(result).toBe(null);
    });
  });

  describe('composeEmails()', () => {
    it('should compose an email to each subscriber', () => {
      jest.spyOn(app, 'getStorage').mockReturnValue({
        subscribers: [
          {
            name: 'Alice S.',
            email: 'alice@test.com',
            colour: 'red',
            animal: 'dog',
            idea: 'Toys'
          }, {
            name: 'Bobby',
            email: 'bob@test.com',
            colour: 'green'
          }, {
            name: 'Charles',
            email: 'charlie@test.com'
          }
        ]
      });

      const ejsRender = jest.spyOn(ejs, 'render');
      const emailTemplate = fs.readFileSync('app/views/email.ejs').toString();
      const result = app.composeEmails([
        {
          person: 'alice@test.com',
          recipient: 'bob@test.com'
        }, {
          person: 'bob@test.com',
          recipient: 'charlie@test.com'
        }, {
          person: 'charlie@test.com',
          recipient: 'alice@test.com'
        }
      ]);

      expect(ejsRender).toHaveBeenCalledWith(emailTemplate, expect.anything());
      expect(ejsRender).toHaveBeenCalledTimes(3);
      expect(result.length).toBe(3);

      expect(result[0].to).toBe('alice@test.com');
      expect(result[0].subject).toBe('Your Secret Santa drawing');
      expect(result[0].html).toMatch(/Alice S., here is your Secret Santa drawing/);
      expect(result[0].html).toMatch(/You have been given Bobby/);
      expect(result[0].html).toMatch(/Their favourite colour is: green/);

      expect(result[1].to).toBe('bob@test.com');
      expect(result[1].subject).toBe('Your Secret Santa drawing');
      expect(result[1].html).toMatch(/Bobby, here is your Secret Santa drawing/);
      expect(result[1].html).toMatch(/You have been given Charles/);

      expect(result[2].to).toBe('charlie@test.com');
      expect(result[2].subject).toBe('Your Secret Santa drawing');
      expect(result[2].html).toMatch(/Charles, here is your Secret Santa drawing/);
      expect(result[2].html).toMatch(/You have been given Alice S./);
      expect(result[2].html).toMatch(/Their favourite colour is: red/);
      expect(result[2].html).toMatch(/Their favourite animal is: dog/);
      expect(result[2].html).toMatch(/They suggested: Toys as a potential gift./);
    });
  });

  describe('addSubscriber()', () => {
    const originalStorageLocation = app.storageLocation;
    const dummyStorageLocation = './data/test-storage.json';

    beforeAll(() => {
      app.storageLocation = dummyStorageLocation;
      fs.writeFileSync(dummyStorageLocation, '{"subscribers":[]}');
    });

    afterAll(() => {
      app.storageLocation = originalStorageLocation;
      fs.unlinkSync(dummyStorageLocation);
    });

    it('should add a user to storage', () => {
      app.addSubscriber({
        name: 'Leeroy Jenkins',
        email: 'leeroy@example.net',
        colour: 'red'
      });

      const storage = app.getStorage();
      expect(storage.subscribers.length).toBe(1);
      expect(storage.subscribers[0].name).toBe('Leeroy Jenkins');
      expect(storage.subscribers[0].email).toBe('leeroy@example.net');
      expect(storage.subscribers[0].colour).toBe('red');
    });
  });

  describe('sendEmails()', () => {
    it('should pass through messages to the adapter', async () => {
      const stub = jest.spyOn(SendGridAdapter.prototype, 'send').mockImplementation();

      await app.sendEmails([{
        to: 'test@example.com'
      }]);

      expect(stub).toHaveBeenCalledWith([{
        to: 'test@example.com'
      }]);
    });
  });

  describe('guards', () => {
    it('should refuse to create a draw when one already exists', async () => {
      jest.spyOn(app, 'haveEmailsAlreadySent').mockReturnValue(true);
      const assign = jest.spyOn(app, 'assignRecipients').mockImplementation();

      await expect(app.createAndSendEmails()).rejects.toThrow('already been made');
      expect(assign).not.toHaveBeenCalled();
    });

    it('should allow replacing the draw when regenerating', async () => {
      jest.spyOn(app, 'haveEmailsAlreadySent').mockReturnValue(true);
      jest.spyOn(app, 'assignRecipients').mockReturnValue([]);
      jest.spyOn(app, 'composeEmails').mockReturnValue([]);
      jest.spyOn(app, 'sendEmails').mockResolvedValue();

      await expect(app.createAndSendEmails({regenerate: true})).resolves.toEqual([]);
    });

    it('should refuse to resend when no draw exists', async () => {
      jest.spyOn(app, 'haveEmailsAlreadySent').mockReturnValue(false);

      await expect(app.resendRecipientList()).rejects.toThrow('No draw');
    });

    it('should refuse to draw with fewer than two people', () => {
      jest.spyOn(app, 'getStorage').mockReturnValue({subscribers: [{email: 'a@b.co'}]});

      expect(() => app.assignRecipients()).toThrow('At least two');
    });

    it('should reject an unsupported email type', async () => {
      app.config['email-server'].type = 'carrier-pigeon';

      await expect(app.sendEmails([])).rejects.toThrow('Unsupported EMAIL_TYPE');

      app.config['email-server'].type = 'sendgrid';
    });

    it('should skip messages whose sender is unknown', () => {
      jest.spyOn(app, 'getStorage').mockReturnValue({subscribers: [{name: 'Bob', email: 'bob@test.com'}]});

      const messages = app.composeEmails([{person: 'ghost@test.com', recipient: 'bob@test.com'}]);

      expect(messages).toEqual([]);
    });
  });

  describe('addSubscriber() validation', () => {
    beforeEach(() => {
      jest.spyOn(app, 'haveEmailsAlreadySent').mockReturnValue(false);
      jest.spyOn(app, 'getStorage').mockReturnValue({subscribers: [{name: 'A', email: 'Alice@Test.com'}]});
      jest.spyOn(app, 'writeJson').mockImplementation();
    });

    it('should reject a missing name', () => {
      expect(() => app.addSubscriber({name: ' ', email: 'x@test.com'})).toThrow('name');
    });

    it('should reject an invalid email', () => {
      expect(() => app.addSubscriber({name: 'X', email: 'nope'})).toThrow('valid email');
    });

    it('should reject over-long input', () => {
      expect(() => app.addSubscriber({name: 'X', email: 'x@test.com', idea: 'a'.repeat(501)})).toThrow('too long');
    });

    it('should reject duplicate emails case-insensitively', () => {
      expect(() => app.addSubscriber({name: 'X', email: 'alice@test.com'})).toThrow('already signed up');
    });

    it('should reject signups once the draw is made', () => {
      app.haveEmailsAlreadySent.mockReturnValue(true);

      expect(() => app.addSubscriber({name: 'X', email: 'x@test.com'})).toThrow('closed');
    });

    it('should ignore unknown fields and non-string values', () => {
      app.addSubscriber({name: 'X', email: 'x@test.com', admin: true, colour: ['a']});

      const saved = app.writeJson.mock.calls[0][1].subscribers[1];
      expect(saved).toEqual({name: 'X', email: 'x@test.com', colour: '', animal: '', idea: ''});
    });
  });
});
