import { createHash, timingSafeEqual } from 'node:crypto';

const digest = (value) => createHash('sha256').update(value).digest();

/** Middleware that sends visitors to the login page with a message. */
export function requireLogin(message) {
  return (req, res, next) => {
    if (req.isAuthenticated()) {
      return next();
    }
    req.flash('error', message);
    res.redirect('/login');
  };
}

/** Checks the secretkey body field. Never matches if no key is configured. */
export function hasSecretKey(req, config) {
  const expected = String(config.secretkey ?? '');
  const given = req.body?.secretkey;
  if (expected === '' || typeof given !== 'string') {
    return false;
  }
  return timingSafeEqual(digest(given), digest(expected));
}
