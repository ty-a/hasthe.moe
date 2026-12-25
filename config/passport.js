import { Strategy as LocalStrategy } from 'passport-local';

export default function configurePassport(passport, users) {
  passport.use('local-login', new LocalStrategy(async (username, password, done) => {
    try {
      const user = await users.login(username, password);
      if (!user) {
        return done(null, false, { message: 'Invalid username or password' });
      }
      return done(null, user);
    } catch (err) {
      return done(err);
    }
  }));

  passport.serializeUser((user, done) => done(null, user.userId));

  passport.deserializeUser((userId, done) => {
    try {
      done(null, users.getById(userId) ?? false);
    } catch (err) {
      done(err);
    }
  });
}
