import multer from 'multer';
import { ALLOWED_MIME_TYPES, verifyFileMagicBytes } from '../utils/validators.js';
import { sendError } from '../utils/response.js';

const storage = multer.memoryStorage();

export const uploadSingle = (fieldName = 'file', maxMb = 25) =>
  multer({
    storage,
    limits: { fileSize: maxMb * 1024 * 1024, files: 1 },
    fileFilter: (_req, file, cb) => {
      if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
        return cb(new Error(`Unsupported file type: ${file.mimetype}`));
      }
      cb(null, true);
    },
  }).single(fieldName);

export const uploadMultiple = (fieldName = 'files', maxCount = 15, maxMb = 25) =>
  multer({
    storage,
    limits: { fileSize: maxMb * 1024 * 1024, files: maxCount },
    fileFilter: (_req, file, cb) => {
      if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
        return cb(new Error(`Unsupported file type: ${file.mimetype}`));
      }
      cb(null, true);
    },
  }).array(fieldName, maxCount);

export function validateUploadedFileContents(req, res, next) {
  const files = req.file ? [req.file] : Array.isArray(req.files) ? req.files : [];
  for (const file of files) {
    if (!verifyFileMagicBytes(file.buffer, file.mimetype)) {
      return sendError(
        res,
        `File "${file.originalname}" failed content signature validation.`,
        400,
        'INVALID_FILE_CONTENT'
      );
    }
  }
  next();
}
