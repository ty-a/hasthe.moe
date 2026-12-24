import path from 'node:path';
import express from 'express';
import session from 'express-session';
import createError from 'http-errors';
import helmet from 'helmet';
import logger from 'morgan';
import passport from 'passport';

import configurePassport from './config/passport.js';
import { openUserDb } from './includes/db.js';
import flash from './includes/flash.js';
import createSessionStore from './includes/sessionstore.js';
import deleteRouter from './routes/delete.js';
import galleryRouter from './routes/gallery.js';
import indexRouter from './routes/index.js';
import loginRouter from './routes/login.js';
import signupRouter from './routes/signup.js';
import uploadRouter from './routes/upload.js';

const root = import.meta.dirname;
const ONE_WEEK = 1000 * 60 * 60 * 24 * 7;

const GA_HOSTS = [
  'https://*.google-analytics.com',
  'https://*.analytics.google.com',
  'https://*.googletagmanager.com',
];

function securityHeaders({ gacode, production }) {
  const gaHosts = gacode ? GA_HOSTS : [];
  return helmet({
    contentSecurityPolicy: {
      directives: {
        scriptSrc: ["'self'", ...gaHosts],
        connectSrc: ["'self'", ...gaHosts],
        imgSrc: ["'self'", 'data:', ...gaHosts],
        // the dev environment is http
        upgradeInsecureRequests: production ? [] : null,
      },
    },
    // images are meant to be embedded on other sites
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    // HTTPS is handled by nginx, so HSTS belongs there too
    strictTransportSecurity: false,
  });
}

// Uploaded files are untrusted. Even if one is opened directly, never let it
// run scripts as part of this site.
function setUploadHeaders(res) {
  res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
}

export default function createApp({
  config,
  dbDir = path.join(root, 'db'),
  imageDir = path.join(root, 'public/i'),
}) {
  const app = express();
  const production = app.get('env') === 'production';

  if (production) {
    // we proxy through nginx
    app.set('trust proxy', 1);
  }

  const users = openUserDb(path.join(dbDir, 'db.sqlite3'));
  const SessionStore = createSessionStore(session);
  configurePassport(passport, users);

  app.set('views', path.join(root, 'views'));
  app.set('view engine', 'pug');

  if (app.get('env') !== 'test') {
    app.use(logger('dev'));
  }
  app.use(securityHeaders({ gacode: config.gacode, production }));

  app.use('/i', express.static(imageDir, { index: false, setHeaders: setUploadHeaders }));
  app.use('/vendor/uikit', express.static(path.join(root, 'node_modules/uikit/dist')));
  app.use(express.static(path.join(root, 'public')));

  app.use(express.json());
  app.use(express.urlencoded({ extended: false }));
  app.use(session({
    store: new SessionStore(path.join(dbDir, 'sessions.db')),
    secret: config.cookiesecret,
    resave: false,
    saveUninitialized: false,
    cookie: {
      secure: production, // dev env is http
      sameSite: 'lax',
      maxAge: ONE_WEEK,
    },
  }));
  app.use(passport.session());
  app.use(flash);

  app.use((req, res, next) => {
    res.locals.isLoggedIn = req.isAuthenticated();
    res.locals.GACode = config.gacode;
    next();
  });

  app.use('/', indexRouter());
  app.use('/upload', uploadRouter({ config, imageDir }));
  app.use('/login', loginRouter({ passport }));
  app.use('/signup', signupRouter({ config, users }));
  app.use('/gallery', galleryRouter({ imageDir }));
  app.use('/delete', deleteRouter({ config, imageDir }));

  // catch 404 and forward to error handler
  app.use((req, res, next) => next(createError(404)));

  // error handler
  app.use((err, req, res, next) => {
    if (res.headersSent) {
      return next(err);
    }

    const status = err.status || 500;
    const development = app.get('env') === 'development';
    if (status >= 500) {
      console.error(err);
    }

    // only provide error details in development
    res.status(status).render('error', {
      title: 'Error',
      message: development || status < 500 ? err.message : 'Something went wrong',
      error: development ? err : {},
    });
  });

  return app;
}
