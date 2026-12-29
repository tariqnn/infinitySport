import { NextRequest, NextResponse } from 'next/server';
import { mkdir, readFile, writeFile } from 'fs/promises';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import { PORTAL_SESSION_COOKIE, verifyPortalSession } from '../../../../lib/authSession';

export const runtime = 'nodejs';

const ALLOWED_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
]);

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'application/pdf': '.pdf',
};

// Receipts are private, so they are kept outside the public folder and outside
// the build, where a new deployment does not remove them.
const uploadDir = () => process.env.PORTAL_PRIVATE_UPLOADS_DIR?.trim() || path.join(os.homedir(), '.infinity-portal', 'cash-book');

export async function GET(request: NextRequest) {
  if (!(await verifyPortalSession(request.cookies.get(PORTAL_SESSION_COOKIE)?.value))) return NextResponse.json({ message: 'Please sign in again.' }, { status: 401 });
  const name = request.nextUrl.searchParams.get('file') || '';
  const match = /^[0-9a-f-]{36}(\.[a-z]+)$/.exec(name);
  const type = match && Object.keys(EXTENSIONS).find((key) => EXTENSIONS[key] === match[1]);
  if (!type) return NextResponse.json({ message: 'Attachment not found.' }, { status: 404 });
  try {
    const bytes = new Uint8Array(await readFile(path.join(uploadDir(), name)));
    return new NextResponse(bytes, { headers: { 'Content-Type': type, 'Content-Disposition': 'inline', 'Cache-Control': 'private, no-store' } });
  } catch {
    return NextResponse.json({ message: 'Attachment not found.' }, { status: 404 });
  }
}

export async function POST(request: NextRequest) {
  if (!(await verifyPortalSession(request.cookies.get(PORTAL_SESSION_COOKIE)?.value))) return NextResponse.json({ error: 'Authentication required', message: 'Please sign in again.' }, { status: 401 });
  try {
    const formData = await request.formData();
    const file = formData.get('file');

    if (!(file instanceof File)) {
      return NextResponse.json({ message: 'Attachment file is required.' }, { status: 400 });
    }

    if (!ALLOWED_TYPES.has(file.type)) {
      return NextResponse.json(
        { message: 'Only JPG, PNG, WEBP, GIF, and PDF files are allowed.' },
        { status: 400 },
      );
    }

    if (file.size > 8 * 1024 * 1024) {
      return NextResponse.json(
        { message: 'Attachment must be 8MB or smaller.' },
        { status: 400 },
      );
    }

    const directory = uploadDir();
    await mkdir(directory, { recursive: true, mode: 0o700 });

    const fileName = `${crypto.randomUUID()}${EXTENSIONS[file.type]}`;
    const filePath = path.join(directory, fileName);
    const arrayBuffer = await file.arrayBuffer();
    await writeFile(filePath, Buffer.from(arrayBuffer));

    return NextResponse.json({
      url: `/api/portal/cash-book-upload?file=${fileName}`,
      fileName: file.name || fileName,
      storedFileName: fileName,
      size: file.size,
      type: file.type,
    });
  } catch (error) {
    console.error('[portal-cash-book-upload] Failed:', error);
    return NextResponse.json(
      { message: 'Failed to upload attachment.' },
      { status: 500 },
    );
  }
}
