const mockConfig = {};

jest.mock('./app', () => ({getConfig: () => mockConfig}));

jest.mock('express', () => {
  const instance = {
    engine: jest.fn(),
    set: jest.fn(),
    disable: jest.fn(),
    use: jest.fn(),
    listen: jest.fn(() => ({address: () => ({port: 3000})}))
  };
  const express = jest.fn(() => instance);
  express.static = jest.fn();
  express.urlencoded = jest.fn();
  express.instance = instance;
  return express;
});

jest.mock('ejs-locals', () => jest.fn());
jest.mock('cookie-parser', () => jest.fn(() => jest.fn()));
jest.mock('express-session', () => jest.fn(() => jest.fn()));
jest.mock('../controllers/index', () => jest.fn());
jest.mock('../controllers/admin', () => jest.fn());

describe('router startup validation', () => {
  const validConfig = {
    'cookie-secret': 'cookie',
    'session-secret': 'session',
    'admin-password': 'password'
  };

  const load = () => jest.isolateModules(() => require('./router'));

  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(process, 'exit').mockImplementation(() => {
      throw new Error('process.exit');
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    Object.keys(mockConfig).forEach((key) => delete mockConfig[key]);
  });

  it('should start when all required settings are defined', () => {
    Object.assign(mockConfig, validConfig);

    expect(load).not.toThrow();
    expect(process.exit).not.toHaveBeenCalled();
  });

  it.each([
    ['cookie-secret', 'COOKIE_SECRET'],
    ['session-secret', 'SESSION_SECRET'],
    ['admin-password', 'ADMIN_PASSWORD']
  ])('should abort and name %s when it is blank', (key, envName) => {
    Object.assign(mockConfig, validConfig, {[key]: ''});

    expect(load).toThrow('process.exit');
    expect(process.exit).toHaveBeenCalledWith(1);
    expect(console.error.mock.calls[0][0]).toContain(envName);
  });

  it('should treat whitespace-only values as blank', () => {
    Object.assign(mockConfig, validConfig, {'session-secret': '   '});

    expect(load).toThrow('process.exit');
    expect(console.error.mock.calls[0][0]).toContain('SESSION_SECRET');
  });

  it('should list every blank setting', () => {
    Object.assign(mockConfig, {'cookie-secret': '', 'session-secret': '', 'admin-password': ''});

    expect(load).toThrow('process.exit');
    const message = console.error.mock.calls[0][0];
    expect(message).toContain('COOKIE_SECRET');
    expect(message).toContain('SESSION_SECRET');
    expect(message).toContain('ADMIN_PASSWORD');
  });
});
