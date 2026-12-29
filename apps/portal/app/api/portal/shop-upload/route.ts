import { NextRequest, NextResponse } from 'next/server';
import { storePublicMedia } from '../../../../../../lib/mediaStorage';
import { PORTAL_SESSION_COOKIE, verifyPortalSession } from '../../../../lib/authSession';

export const runtime = 'nodejs';

const ALLOWED_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

export async function POST(request: NextRequest) {
  if (!(await verifyPortalSession(request.cookies.get(PORTAL_SESSION_COOKIE)?.value))) return NextResponse.json({ error: 'Authentication required', message: 'Please sign in again.' }, { status: 401 });
  try {
    const formData = await request.formData();
    const file = formData.get('file');

    if (!(file instanceof File)) {
      return NextResponse.json({ message: 'Image file is required.' }, { status: 400 });
    }

    if (!ALLOWED_TYPES.has(file.type)) {
      return NextResponse.json(
        { message: 'Only JPG, PNG, WEBP, and GIF images are allowed.' },
        { status: 400 },
      );
    }

    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json(
        { message: 'Image must be 10MB or smaller.' },
        { status: 400 },
      );
    }

    const url = await storePublicMedia(new Uint8Array(await file.arrayBuffer()), file.type, file.name, 'shop-images');
    return NextResponse.json({ url, fileName: file.name, size: file.size, type: file.type });
  } catch (error) {
    console.error('[portal-shop-upload] Failed:', error);
    return NextResponse.json(
      { message: 'Failed to upload image.' },
      { status: 500 },
    );
  }
}
