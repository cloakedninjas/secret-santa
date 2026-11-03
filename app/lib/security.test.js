const {safeEqual, securityHeaders, createRateLimiter, csrfToken, verifyCsrf} = require('./security');

const mockRes = () => {
  const res = {locals: {}};
  res.status = jest.fn(() => res);
  res.send = jest.fn(() => res);
  res.set = jest.fn(() => res);
  return res;
};

describe('security', () => {
  describe('safeEqual()', () => {
    it('should compare strings', () => {
      expect(safeEqual('secret', 'secret')).toBe(true);
      expect(safeEqual('secret', 'secreT')).toBe(false);
      expect(safeEqual('a', 'longer value')).toBe(false);
    });
  });

  describe('securityHeaders()', () => {
    it('should set headers and continue', () => {
      const res = mockRes();
      const next = jest.fn();

      securityHeaders({}, res, next);

      const headers = res.set.mock.calls[0][0];
      expect(headers['X-Frame-Options']).toBe('DENY');
      expect(headers['X-Content-Type-Options']).toBe('nosniff');
      expect(headers['Content-Security-Policy']).toContain('frame-ancestors \'none\'');
      expect(next).toHaveBeenCalled();
    });
  });

  describe('createRateLimiter()', () => {
    it('should block after max hits and unblock on reset', () => {
      const limiter = createRateLimiter({windowMs: 1000, max: 2});

      expect(limiter.blocked('ip')).toBe(false);
      expect(limiter.hit('ip')).toBe(true);
      expect(limiter.hit('ip')).toBe(true);
      expect(limiter.hit('ip')).toBe(false);
      expect(limiter.blocked('ip')).toBe(true);
      expect(limiter.blocked('other')).toBe(false);

      limiter.reset('ip');
      expect(limiter.blocked('ip')).toBe(false);
    });

    it('should start a new window once the old one expires', () => {
      jest.useFakeTimers();
      const limiter = createRateLimiter({windowMs: 1000, max: 1});

      limiter.hit('ip');
      expect(limiter.blocked('ip')).toBe(true);

      jest.advanceTimersByTime(1001);
      expect(limiter.blocked('ip')).toBe(false);
      jest.useRealTimers();
    });
  });

  describe('csrf', () => {
    it('should create a token once and expose it to views', () => {
      const req = {session: {}};
      const res = mockRes();

      csrfToken(req, res, jest.fn());
      const token = req.session.csrfToken;
      csrfToken(req, res, jest.fn());

      expect(token).toMatch(/^[0-9a-f]{64}$/);
      expect(req.session.csrfToken).toBe(token);
      expect(res.locals.csrfToken).toBe(token);
    });

    it('should allow a matching token', () => {
      const next = jest.fn();

      verifyCsrf({session: {csrfToken: 'abc'}, body: {_csrf: 'abc'}}, mockRes(), next);

      expect(next).toHaveBeenCalled();
    });

    it.each([
      ['missing', {}],
      ['wrong', {_csrf: 'nope'}],
      ['non-string', {_csrf: ['abc']}]
    ])('should reject a %s token', (name, body) => {
      const res = mockRes();
      const next = jest.fn();

      verifyCsrf({session: {csrfToken: 'abc'}, body}, res, next);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(next).not.toHaveBeenCalled();
    });

    it('should reject when the session has no token', () => {
      const res = mockRes();

      verifyCsrf({session: {}, body: {_csrf: 'undefined'}}, res, jest.fn());

      expect(res.status).toHaveBeenCalledWith(403);
    });
  });
});
