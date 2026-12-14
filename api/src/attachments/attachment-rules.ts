import { BadRequestException } from '@nestjs/common';

import type { AttachmentKind } from '../common/domain';
import type { UploadFileInput } from '../cloudinary/cloudinary.service';

export const MAX_ATTACHMENTS = 2;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_PDF_BYTES = 10 * 1024 * 1024;

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
const PDF_TYPE = 'application/pdf';

export const ATTACHMENT_ACCEPT =
  'image/jpeg,image/png,image/webp,application/pdf';

export function isImageType(mimeType: string): boolean {
  return (IMAGE_TYPES as readonly string[]).includes(mimeType);
}

export function isPdfType(mimeType: string): boolean {
  return mimeType === PDF_TYPE;
}

/**
 * Merchants may attach two images, or one image and one PDF note/invoice.
 * Two PDFs are rejected, as is anything beyond two files.
 */
export function assertAttachmentSet(files: UploadFileInput[]): void {
  if (files.length > MAX_ATTACHMENTS) {
    throw new BadRequestException(
      'Attach at most 2 files: two images, or one image and one PDF.',
    );
  }

  let images = 0;
  let pdfs = 0;
  for (const file of files) {
    if (isImageType(file.mimetype)) {
      images += 1;
      if (file.size > MAX_IMAGE_BYTES) {
        throw new BadRequestException('Each image must be 5 MB or smaller.');
      }
      continue;
    }
    if (isPdfType(file.mimetype)) {
      pdfs += 1;
      if (file.size > MAX_PDF_BYTES) {
        throw new BadRequestException('A PDF must be 10 MB or smaller.');
      }
      continue;
    }
    throw new BadRequestException('Only JPEG, PNG, WebP images or PDF files are allowed.');
  }

  if (pdfs > 1) {
    throw new BadRequestException(
      'You can attach only one PDF. Use two images instead, or one image and one PDF.',
    );
  }
  if (images === 0 && pdfs === 0) {
    throw new BadRequestException('Attach an invoice or a note first.');
  }
}

export function assertSingleAttachment(file: UploadFileInput): void {
  assertAttachmentSet([file]);
}

export function isAttachmentKind(value: unknown): value is AttachmentKind {
  return value === 'INVOICE' || value === 'NOTE';
}
