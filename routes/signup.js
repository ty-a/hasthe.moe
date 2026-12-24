import { Router } from 'express';
import { requireLogin } from '../includes/auth.js';

export default function signupRouter({ config, users }) {
  const router = Router();

  if (config.requireLoginToCreateAccounts) {
    router.use(requireLogin('You must be signed in to create user accounts'));
  }

  router.get('/', (req, res) => {
    res.render('signup', {
      title: 'Sign up',
      errors: req.flash('error'),
      successes: req.flash('success'),
    });
  });

  router.post('/', async (req, res) => {
    const { username, password, password2 } = req.body ?? {};

    if (typeof username !== 'string' || username === '') {
      req.flash('error', 'No username provided');
    } else if (typeof password !== 'string' || password === '') {
      req.flash('error', 'No password provided');
    } else if (password !== password2) {
      req.flash('error', 'Passwords do not match');
    } else if (await users.create(username, password)) {
      req.flash('success', 'Account created successfully! Please login.');
    } else {
      req.flash('error', 'User account already exists');
    }

    res.redirect('/signup');
  });

  return router;
}
