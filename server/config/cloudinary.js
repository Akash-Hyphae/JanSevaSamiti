import { v2 as cloudinary } from 'cloudinary';
import { env } from './env.js';

let configured = false;

export function ensureCloudinaryConfig() {
  if (!env.cloudinaryConfigured) return false;
  if (!configured) {
    cloudinary.config({
      cloud_name: env.cloudinary.cloudName,
      api_key: env.cloudinary.apiKey,
      api_secret: env.cloudinary.apiSecret,
      secure: true,
    });
    configured = true;
  }
  return true;
}

ensureCloudinaryConfig();

export { cloudinary };
export function isCloudinaryReady() {
  return ensureCloudinaryConfig();
}
