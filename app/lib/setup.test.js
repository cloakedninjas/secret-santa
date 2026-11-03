const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {generateSecrets} = require('./setup');

describe('setup', () => {
  let tmpDir;
  let envFile;

  const read = () => fs.readFileSync(envFile).toString();
  const valueOf = (key) => read().match(new RegExp(`^${key}=(.*)$`, 'm'))[1];

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'secret-santa-'));
    envFile = path.join(tmpDir, '.env');
  });

  afterEach(() => {
    fs.rmSync(tmpDir, {recursive: true, force: true});
  });

  describe('generateSecrets()', () => {
    it('should fill in blank cookie and session secrets', () => {
      fs.writeFileSync(envFile, 'COOKIE_SECRET=\nSESSION_SECRET=\n');

      const generated = generateSecrets(envFile);

      expect(generated).toEqual(['COOKIE_SECRET', 'SESSION_SECRET']);
      expect(valueOf('COOKIE_SECRET')).toMatch(/^[0-9a-f]{64}$/);
      expect(valueOf('SESSION_SECRET')).toMatch(/^[0-9a-f]{64}$/);
    });

    it('should generate a different value for each secret', () => {
      fs.writeFileSync(envFile, 'COOKIE_SECRET=\nSESSION_SECRET=\n');

      generateSecrets(envFile);

      expect(valueOf('COOKIE_SECRET')).not.toBe(valueOf('SESSION_SECRET'));
    });

    it('should not overwrite secrets that already have a value', () => {
      fs.writeFileSync(envFile, 'COOKIE_SECRET=keep-me\nSESSION_SECRET=\n');

      const generated = generateSecrets(envFile);

      expect(generated).toEqual(['SESSION_SECRET']);
      expect(valueOf('COOKIE_SECRET')).toBe('keep-me');
      expect(valueOf('SESSION_SECRET')).toMatch(/^[0-9a-f]{64}$/);
    });

    it('should leave other settings untouched', () => {
      const original = 'TITLE=x\nADMIN_PASSWORD=\nSPEND_LIMIT="$50"\nCOOKIE_SECRET=\nSESSION_SECRET=\n';
      fs.writeFileSync(envFile, original);

      generateSecrets(envFile);

      expect(read()).toContain('TITLE=x\nADMIN_PASSWORD=\nSPEND_LIMIT="$50"\n');
    });

    it('should generate nothing when no secrets are blank or present', () => {
      fs.writeFileSync(envFile, 'COOKIE_SECRET=a\nSESSION_SECRET=b\n');

      expect(generateSecrets(envFile)).toEqual([]);
      expect(read()).toBe('COOKIE_SECRET=a\nSESSION_SECRET=b\n');
    });

    it('should work on the real .example.env', () => {
      fs.copyFileSync(path.join(__dirname, '../../.example.env'), envFile);

      expect(generateSecrets(envFile)).toEqual(['COOKIE_SECRET', 'SESSION_SECRET']);
      expect(valueOf('ADMIN_PASSWORD')).toBe('');
    });
  });
});
