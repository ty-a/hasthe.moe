import { randomInt } from 'node:crypto';
import { constants } from 'node:fs';
import { copyFile, open } from 'node:fs/promises';
import path from 'node:path';

const LETTERS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';

const SIGNATURES = [
  { ext: 'png', bytes: Buffer.from('\x89PNG\r\n\x1a\n', 'latin1') },
  { ext: 'jpg', bytes: Buffer.from('\xff\xd8\xff', 'latin1') },
  { ext: 'gif', bytes: Buffer.from('GIF87a', 'latin1') },
  { ext: 'gif', bytes: Buffer.from('GIF89a', 'latin1') },
];

function generateFileName() {
  return Array.from({ length: 8 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
}

/** Returns the extension matching the file's contents, or null if it isn't a png, jpeg or gif. */
export async function detectImageType(file) {
  const handle = await open(file);
  try {
    const { buffer, bytesRead } = await handle.read(Buffer.alloc(8), 0, 8, 0);
    const start = buffer.subarray(0, bytesRead);
    return SIGNATURES.find(({ bytes }) => start.subarray(0, bytes.length).equals(bytes))?.ext ?? null;
  } finally {
    await handle.close();
  }
}

/** Copies a file into the image directory under a random, unused name. Returns that name. */
export async function saveImage(file, ext, imageDir) {
  while (true) {
    const name = `${generateFileName()}.${ext}`;
    try {
      await copyFile(file, path.join(imageDir, name), constants.COPYFILE_EXCL);
      return name;
    } catch (err) {
      if (err.code !== 'EEXIST') {
        throw err;
      }
    }
  }
}

/** True for plain names of uploaded files, so not for paths, dotfiles or the README. */
export function isImageName(name) {
  return name === path.basename(name) && !name.startsWith('.') && name !== 'README';
}
