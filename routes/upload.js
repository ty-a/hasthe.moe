import { rm } from 'node:fs/promises';
import os from 'node:os';
import { Router } from 'express';
import multer from 'multer';
import { hasSecretKey } from '../includes/auth.js';
import { detectImageType, saveImage } from '../includes/images.js';

const DEFAULT_MAX_UPLOAD_MB = 100;

export default function uploadRouter({ config, imageDir }) {
  const router = Router();

  // Files are only moved to the public image directory once they are checked.
  const receiveFile = multer({
    dest: os.tmpdir(),
    limits: {
      files: 1,
      fileSize: Math.round((config.maxuploadmb ?? DEFAULT_MAX_UPLOAD_MB) * 1024 * 1024),
    },
  }).single('file');

  const fail = (res, reason) => res.json({ status: false, reason });

  // Runs the handler with the received file, then removes the temporary copy.
  const withFile = (handler) => (req, res, next) => {
    receiveFile(req, res, async (err) => {
      try {
        if (err instanceof multer.MulterError) {
          fail(res, err.message);
        } else if (err) {
          next(err);
        } else {
          await handler(req, res);
        }
      } catch (handlerError) {
        next(handlerError);
      } finally {
        if (req.file) {
          await rm(req.file.path, { force: true }).catch(console.error);
        }
      }
    });
  };

  // Publishes the received file. Returns its URL, or null after sending an error.
  async function publish(req, res) {
    if (!req.file) {
      fail(res, 'No file');
      return null;
    }
    const ext = await detectImageType(req.file.path);
    if (!ext) {
      fail(res, 'Invalid file type');
      return null;
    }
    return `${config.site}/i/${await saveImage(req.file.path, ext, imageDir)}`;
  }

  router.get('/', (req, res) => {
    res.render('upload', { title: 'Upload', enabled: config.enableuploadform });
  });

  // For scripts and screenshot tools. Responds with only the link.
  router.post('/2', withFile(async (req, res) => {
    // The key is part of the form, so it is only known once the form is read.
    if (!hasSecretKey(req, config)) {
      return fail(res, 'Invalid secret key');
    }
    const link = await publish(req, res);
    if (link) {
      res.send(link);
    }
  }));

  router.post('/', (req, res, next) => {
    if (!config.enableuploadform) {
      return fail(res, 'The upload form is disabled.');
    }
    if (!req.isAuthenticated()) {
      return fail(res, 'Please login first or use a secret key');
    }
    next();
  }, withFile(async (req, res) => {
    const link = await publish(req, res);
    if (link) {
      res.json({ reason: '', status: true, link });
    }
  }));

  return router;
}
