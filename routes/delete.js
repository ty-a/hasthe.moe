import { unlink } from 'node:fs/promises';
import path from 'node:path';
import { Router } from 'express';
import { hasSecretKey } from '../includes/auth.js';
import { isImageName } from '../includes/images.js';

export default function deleteRouter({ config, imageDir }) {
  const router = Router();

  router.post('/file/:file', async (req, res) => {
    if (!req.isAuthenticated() && !hasSecretKey(req, config)) {
      return res.json({ status: false, reason: 'Not logged in' });
    }

    const { file } = req.params;
    if (!isImageName(file)) {
      return res.json({ status: false, reason: "File doesn't exist" });
    }

    try {
      await unlink(path.join(imageDir, file));
    } catch (err) {
      if (err.code !== 'ENOENT') {
        console.error(err);
      }
      const reason = err.code === 'ENOENT' ? "File doesn't exist" : 'Unable to delete file';
      return res.json({ status: false, reason });
    }
    res.json({ status: true, reason: '' });
  });

  return router;
}
