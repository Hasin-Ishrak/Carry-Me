import {
  assertAttachmentSet,
  assertSingleAttachment,
  isAttachmentKind,
} from './attachment-rules';

describe('attachment rules', () => {
  const file = (mimetype: string, size = 1024) => ({
    buffer: Buffer.alloc(1),
    mimetype,
    originalname: 'file',
    size,
  });

  it('accepts two images', () => {
    expect(() =>
      assertAttachmentSet([file('image/jpeg'), file('image/png')]),
    ).not.toThrow();
  });

  it('accepts one image and one PDF', () => {
    expect(() =>
      assertAttachmentSet([file('image/webp'), file('application/pdf')]),
    ).not.toThrow();
  });

  it('accepts a single file of either kind', () => {
    expect(() => assertAttachmentSet([file('application/pdf')])).not.toThrow();
    expect(() => assertAttachmentSet([file('image/png')])).not.toThrow();
    expect(() => assertSingleAttachment(file('image/png'))).not.toThrow();
  });

  it('rejects two PDFs', () => {
    expect(() =>
      assertAttachmentSet([file('application/pdf'), file('application/pdf')]),
    ).toThrow(/only one PDF/i);
  });

  it('rejects more than two files', () => {
    expect(() =>
      assertAttachmentSet([
        file('image/jpeg'),
        file('image/png'),
        file('image/webp'),
      ]),
    ).toThrow(/at most 2 files/i);
  });

  it('rejects an unsupported type', () => {
    expect(() => assertAttachmentSet([file('text/plain')])).toThrow(
      /only JPEG, PNG, WebP/i,
    );
  });

  it('rejects oversized images and PDFs', () => {
    expect(() =>
      assertAttachmentSet([file('image/jpeg', 6 * 1024 * 1024)]),
    ).toThrow(/5 MB/);
    expect(() =>
      assertAttachmentSet([file('application/pdf', 11 * 1024 * 1024)]),
    ).toThrow(/10 MB/);
  });

  it('accepts only the two known kinds', () => {
    expect(isAttachmentKind('INVOICE')).toBe(true);
    expect(isAttachmentKind('NOTE')).toBe(true);
    expect(isAttachmentKind('OTHER')).toBe(false);
  });
});
