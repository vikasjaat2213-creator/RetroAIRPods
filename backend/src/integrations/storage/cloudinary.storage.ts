import { v2 as cloudinary } from 'cloudinary';
import { env } from '../../config/env.js';
import { BadRequestError, ServiceUnavailableError } from '../../utils/errors.js';

export interface UploadedImageAsset {
  url: string;
  publicId: string;
  width?: number;
  height?: number;
}

export interface MediaStorageProvider {
  isConfigured(): boolean;
  uploadImage(buffer: Buffer, originalName: string): Promise<UploadedImageAsset>;
  deleteImage(publicId: string): Promise<void>;
}

const IMAGE_SIGNATURES: Array<{ mime: string; check: (buf: Buffer) => boolean }> = [
  {
    mime: 'image/jpeg',
    check: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  },
  {
    mime: 'image/png',
    check: (b) =>
      b.length >= 8 &&
      b[0] === 0x89 &&
      b[1] === 0x50 &&
      b[2] === 0x4e &&
      b[3] === 0x47 &&
      b[4] === 0x0d &&
      b[5] === 0x0a &&
      b[6] === 0x1a &&
      b[7] === 0x0a,
  },
  {
    mime: 'image/webp',
    check: (b) =>
      b.length >= 12 &&
      b.toString('ascii', 0, 4) === 'RIFF' &&
      b.toString('ascii', 8, 12) === 'WEBP',
  },
  {
    mime: 'image/avif',
    check: (b) =>
      b.length >= 12 &&
      b.toString('ascii', 4, 8) === 'ftyp' &&
      ['avif', 'avis'].includes(b.toString('ascii', 8, 12)),
  },
];

export function validateImageBuffer(buffer: Buffer): string {
  for (const sig of IMAGE_SIGNATURES) {
    if (sig.check(buffer)) return sig.mime;
  }
  throw new BadRequestError(
    'Invalid or unsupported image file. Only verified JPEG, PNG, WebP, or AVIF images are allowed.',
    'INVALID_IMAGE_FILE'
  );
}

export class CloudinaryStorageProvider implements MediaStorageProvider {
  private configured = false;

  constructor() {
    if (env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET) {
      cloudinary.config({
        cloud_name: env.CLOUDINARY_CLOUD_NAME,
        api_key: env.CLOUDINARY_API_KEY,
        api_secret: env.CLOUDINARY_API_SECRET,
        secure: true,
      });
      this.configured = true;
    }
  }

  public isConfigured(): boolean {
    return this.configured;
  }

  public async uploadImage(buffer: Buffer, originalName: string): Promise<UploadedImageAsset> {
    validateImageBuffer(buffer);
    if (!this.configured) {
      throw new ServiceUnavailableError(
        'Cloudinary image storage is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in environment variables, or attach a permanent HTTPS image URL.',
        'CLOUDINARY_NOT_CONFIGURED'
      );
    }

    const sanitizedName = originalName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 60);

    return new Promise((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        {
          folder: env.CLOUDINARY_FOLDER,
          resource_type: 'image',
          use_filename: true,
          unique_filename: true,
          filename_override: sanitizedName,
        },
        (error, result) => {
          if (error || !result?.secure_url || !result.public_id) {
            return reject(
              new ServiceUnavailableError(
                `Cloudinary upload failed: ${error?.message ?? 'Unknown upload error'}`,
                'CLOUDINARY_UPLOAD_FAILED'
              )
            );
          }
          resolve({
            url: result.secure_url,
            publicId: result.public_id,
            width: result.width,
            height: result.height,
          });
        }
      );

      uploadStream.end(buffer);
    });
  }

  public async deleteImage(publicId: string): Promise<void> {
    if (!this.configured || !publicId) return;
    await cloudinary.uploader.destroy(publicId, { resource_type: 'image' });
  }
}

let storageOverride: MediaStorageProvider | null = null;
export function setMediaStorageOverride(provider: MediaStorageProvider | null) {
  storageOverride = provider;
}
export function getMediaStorage(): MediaStorageProvider {
  return storageOverride ?? new CloudinaryStorageProvider();
}
