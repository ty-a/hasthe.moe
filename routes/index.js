import { Router } from 'express';

export default function indexRouter() {
  const router = Router();

  router.get('/', (req, res) => {
    res.render('index', { title: 'Home' });
  });

  return router;
}
