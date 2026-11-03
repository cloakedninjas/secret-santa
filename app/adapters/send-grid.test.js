const sgMail = require('@sendgrid/mail');
const SendGridAdapter = require('../adapters/send-grid');

describe('SendGridAdapter', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('constructor()', () => {
    it('should set the API key', () => {
      const stub = jest.spyOn(sgMail, 'setApiKey').mockImplementation();

      new SendGridAdapter({
        'api-key': 'test-123'
      }, '');

      expect(stub).toHaveBeenCalledWith('test-123');
    });
  });

  describe('send()', () => {
    it('should send messages', () => {
      const stub = jest.spyOn(sgMail, 'sendMultiple').mockImplementation();

      const adapter = new SendGridAdapter({
        'api-key': 'test-123'
      }, 'sender@test.com');

      adapter.send([
        {
          to: 'test@example.com'
        }
      ]);

      expect(stub).toHaveBeenCalledWith([
        {
          to: 'test@example.com',
          from: 'sender@test.com'
        }
      ]);
    });
  });
});
