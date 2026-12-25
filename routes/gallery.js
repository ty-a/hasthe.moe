import { readdir } from 'node:fs/promises';
import { Router } from 'express';
import { requireLogin } from '../includes/auth.js';
import { isImageName } from '../includes/images.js';

export default function galleryRouter({ imageDir }) {
  const router = Router();

  router.get('/', requireLogin('Please login to view the gallery'), async (req, res) => {
    let files = [];
    const errors = [];
    try {
      files = (await readdir(imageDir)).filter(isImageName);
    } catch (err) {
      console.error(err);
      errors.push('Unable to load gallery :(');
    }
    res.render('gallery', { title: 'Gallery', files, errors });
  });

  return router;
}
