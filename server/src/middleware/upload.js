/**
 * Secure File Upload Middleware (Multer)
 * Validates file types, sizes, and stores files in private server storage.
 */
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';
import config from '../config/index.js';
import { BadRequestError } from '../utils/errors.js';

const DOCUMENTS_DIR = path.resolve(config.uploadDir, 'documents');
const IMAGES_DIR = path.resolve(config.uploadDir, 'images');

// Ensure upload directories exist
[DOCUMENTS_DIR, IMAGES_DIR].forEach((dir) => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
];

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, IMAGES_DIR);
    } else {
      cb(null, DOCUMENTS_DIR);
    }
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${uuidv4()}${ext}`);
  },
});

const fileFilter = (req, file, cb) => {
  if (ALLOWED_MIME_TYPES.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(
      new BadRequestError(
        'Invalid file type. Only PDF, JPG, JPEG, PNG, and WEBP files are allowed.'
      ),
      false
    );
  }
};

export const uploadMedicalFile = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: config.maxFileSize, // 10MB default
  },
});
