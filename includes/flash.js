/**
 * One-time messages kept in the session until they are next read.
 *
 * req.flash(type, message) stores a message, req.flash(type) returns the
 * stored messages and clears them. Passport uses this for failureFlash.
 */
export default function flash(req, res, next) {
  req.flash = (type, message) => {
    if (message !== undefined) {
      const messages = (req.session.flash ??= {});
      (messages[type] ??= []).push(message);
      return messages[type].length;
    }

    const stored = req.session.flash?.[type] ?? [];
    if (stored.length > 0) {
      delete req.session.flash[type];
    }
    return stored;
  };
  next();
}
