import { NextRequest, NextResponse } from 'next/server';
import { storePublicMedia } from '../../../../../../lib/mediaStorage';
import { ADMIN_SESSION_COOKIE, verifyAdminSession } from '../../../../lib/authSession';

export const runtime = 'nodejs';

type UploadKind = 'image' | 'video' | 'media';

type RouteContext = {
  params: Promise<{ kind: string }>;
};

const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024;
const MAX_VIDEO_SIZE_BYTES = 80 * 1024 * 1024;

const IMAGE_MIME_PREFIX = 'image/';
const VIDEO_MIME_PREFIX = 'video/';

function isUploadKind(value: string): value is UploadKind {
  return value === 'image' || value === 'video' || value === 'media';
}

function validateMimeType(kind: UploadKind, mimeType: string): boolean {
  if (kind === 'image') return mimeType.startsWith(IMAGE_MIME_PREFIX);
  if (kind === 'video') return mimeType.startsWith(VIDEO_MIME_PREFIX);
  return mimeType.startsWith(IMAGE_MIME_PREFIX) || mimeType.startsWith(VIDEO_MIME_PREFIX);
}

function getMaxSize(kind: UploadKind, mimeType: string): number {
  if (kind === 'image') return MAX_IMAGE_SIZE_BYTES;
  if (kind === 'video') return MAX_VIDEO_SIZE_BYTES;
  return mimeType.startsWith(VIDEO_MIME_PREFIX) ? MAX_VIDEO_SIZE_BYTES : MAX_IMAGE_SIZE_BYTES;
}

export async function POST(request: NextRequest, context: RouteContext) {
  if (!(await verifyAdminSession(request.cookies.get(ADMIN_SESSION_COOKIE)?.value))) return NextResponse.json({ error: 'Authentication required', message: 'Please sign in again.' }, { status: 401 });
  try {
    const { kind: rawKind } = await context.params;
    if (!isUploadKind(rawKind)) {
      return NextResponse.json({ message: 'Unsupported upload type' }, { status: 404 });
    }

    const formData = await request.formData();
    const file = formData.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json({ message: 'File is required' }, { status: 400 });
    }

    if (!validateMimeType(rawKind, file.type || '')) {
      return NextResponse.json({ message: 'Invalid file type' }, { status: 400 });
    }

    const maxSize = getMaxSize(rawKind, file.type || '');
    if (file.size > maxSize) {
      return NextResponse.json({ message: `File is too large. Max size is ${Math.round(maxSize / (1024 * 1024))} MB.` }, { status: 400 });
    }

    const url = await storePublicMedia(new Uint8Array(await file.arrayBuffer()), file.type, file.name, 'website');

    return NextResponse.json({
      url,
      size: file.size,
      mimeType: file.type,
    });
  } catch (error) {
    console.error('[upload] failed:', error);
    const message = error instanceof Error ? error.message : 'Upload failed';
    return NextResponse.json({ message }, { status: 500 });
  }
}
