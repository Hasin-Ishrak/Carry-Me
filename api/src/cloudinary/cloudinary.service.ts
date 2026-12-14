import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { v2 as cloudinary, type UploadApiResponse } from 'cloudinary';

import { logErrorEvent, logEvent, reasonOf } from '../common/log';

export interface UploadFileInput {
  buffer: Buffer;
  mimetype: string;
  originalname: string;
  size: number;
}

export interface UploadedAsset {
  secureUrl: string;
  publicId: string;
  bytes: number;
}

let configured = false;

function configureOnce(): boolean {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) return false;
  if (!configured) {
    cloudinary.config({
      cloud_name: cloudName,
      api_key: apiKey,
      api_secret: apiSecret,
      secure: true,
    });
    configured = true;
  }
  return true;
}

@Injectable()
export class CloudinaryService {
  private readonly logger = new Logger(CloudinaryService.name);

  isConfigured(): boolean {
    return Boolean(
      process.env.CLOUDINARY_CLOUD_NAME &&
        process.env.CLOUDINARY_API_KEY &&
        process.env.CLOUDINARY_API_SECRET,
    );
  }

  /**
   * CONCEPT: uploads - the API is the only holder of the Cloudinary secret and
   * streams the bytes straight to Cloudinary. Redis never carries binaries.
   */
  async upload(file: UploadFileInput, folder: string): Promise<UploadedAsset> {
    if (!configureOnce()) {
      throw new ServiceUnavailableException(
        'Uploads are not configured. Add the Cloudinary keys to the server .env.',
      );
    }
    if (!file.buffer?.length) {
      throw new BadRequestException('The uploaded file is empty');
    }

    const preset = process.env.CLOUDINARY_UPLOAD_PRESET;
    const options = {
      folder,
      resource_type: 'auto' as const,
      ...(preset ? { upload_preset: preset } : {}),
    };

    try {
      const result = await new Promise<UploadApiResponse>((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(options, (error, uploaded) => {
          if (error || !uploaded) {
            reject(error ?? new Error('Cloudinary returned no result'));
            return;
          }
          resolve(uploaded);
        });
        stream.end(file.buffer);
      });

      logEvent(this.logger, 'Upload', 'cloudinary.uploaded', 'UPLOAD_CLOUDINARY_OK', {
        folder,
        bytes: result.bytes ?? file.size,
        format: result.format ?? null,
      });

      return {
        secureUrl: result.secure_url,
        publicId: result.public_id,
        bytes: result.bytes ?? file.size,
      };
    } catch (error) {
      logErrorEvent(this.logger, 'Upload', 'cloudinary.failed', 'UPLOAD_CLOUDINARY_FAILED', {
        folder,
        reason: reasonOf(error),
      });
      throw new ServiceUnavailableException('The upload service rejected this file. Try again.');
    }
  }

  /** Best-effort cleanup when the queue hand-off fails after a successful upload. */
  async destroy(publicId: string): Promise<void> {
    if (!configureOnce()) return;
    try {
      await cloudinary.uploader.destroy(publicId, { invalidate: true });
      logEvent(this.logger, 'Upload', 'cloudinary.deleted', 'UPLOAD_CLOUDINARY_DELETED', {
        publicId,
      });
    } catch (error) {
      logErrorEvent(this.logger, 'Upload', 'cloudinary.delete.failed', 'UPLOAD_CLOUDINARY_DELETE_FAILED', {
        publicId,
        reason: reasonOf(error),
      });
    }
  }
}
