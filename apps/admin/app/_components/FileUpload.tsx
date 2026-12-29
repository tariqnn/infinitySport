'use client';

import { useState, useRef, useEffect } from 'react';
import { Loader2, Trash2, Upload } from 'lucide-react';

interface FileUploadProps {
  onUploadComplete: (url: string) => void;
  accept?: string;
  label?: string;
  currentUrl?: string;
  type?: 'image' | 'video' | 'media';
}

export function FileUpload({ 
  onUploadComplete, 
  accept, 
  label = 'Upload file',
  currentUrl,
  type = 'media'
}: FileUploadProps) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const getAppBaseUrl = () => {
    const envUrl = process.env.NEXT_PUBLIC_APP_BASE_URL;
    return envUrl ? envUrl.replace(/\/$/, '') : '';
  };
  const appBaseUrl = getAppBaseUrl();

  useEffect(() => {
    setMounted(true);
    setPreview(currentUrl || null);
  }, [currentUrl]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    setUploading(true);

    try {
      const formData = new FormData();
      formData.append('file', file);

      // Determine endpoint based on type
      const endpoint = type === 'image' ? '/api/upload/image' : 
                      type === 'video' ? '/api/upload/video' : 
                      '/api/upload/media';

      const response = await fetch(`${appBaseUrl}${endpoint}`, {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Upload failed' }));
        throw new Error(errorData.message || 'Upload failed');
      }

      const data = await response.json();
      const fullUrl = data.url?.startsWith('http') ? data.url : `${appBaseUrl}${data.url}`;
      
      setError(null);
      setPreview(fullUrl);
      onUploadComplete(fullUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
      console.error('Upload error:', err);
    } finally {
      setUploading(false);
      // Reset file input
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  // Saving in the middle of an upload would leave the file out without a word.
  useEffect(() => {
    const form = fileInputRef.current?.form;
    if (!uploading || !form) return;
    const wait = (event: Event) => {
      event.preventDefault(); event.stopPropagation();
      setError('The file is still uploading. Save again when it is ready.');
    };
    form.addEventListener('submit', wait, true);
    return () => form.removeEventListener('submit', wait, true);
  }, [uploading]);

  const handleRemove = () => {
    setPreview(null);
    onUploadComplete('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const getAcceptTypes = () => {
    if (accept) return accept;
    if (type === 'image') return 'image/*';
    if (type === 'video') return 'video/*';
    return 'image/*,video/*';
  };

  // Links from the photo service can carry extra text after the file name.
  const shown = !preview ? null : /\.(mp4|webm|ogg|mov)(?:[?#]|$)/i.test(preview) || type === 'video' ? 'video' : 'image';

  return (
    <div>
      <p className="text-sm font-semibold">{label}</p>
      <div className="mt-1.5 overflow-hidden rounded-xl border border-[var(--border-input)]">
        {mounted && preview && (
          <div className="relative bg-slate-100">
            {shown === 'video' ? <video src={preview} controls className="h-52 w-full bg-black object-contain" /> : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview} alt="Preview" className="h-52 w-full object-contain" />
            )}
            <button type="button" onClick={handleRemove} title="Remove" aria-label={`Remove ${label.toLowerCase()}`} className="absolute right-2 top-2 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-white/95 text-red-600 shadow-sm hover:bg-white"><Trash2 className="h-4 w-4" /></button>
          </div>
        )}
        <label className={`flex min-h-14 cursor-pointer items-center justify-center gap-2.5 px-4 text-sm font-semibold text-[var(--primary)] hover:bg-[var(--primary-light)] has-[:focus-visible]:bg-[var(--primary-light)] ${preview ? '' : 'min-h-28 flex-col bg-[var(--bg-card-muted)]'}`}>
          <input ref={fileInputRef} type="file" accept={getAcceptTypes()} onChange={handleFileChange} disabled={uploading} aria-label={label} className="sr-only" />
          {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Upload className="h-5 w-5" />}
          {uploading ? 'Uploading…' : preview ? 'Change file' : type === 'video' ? 'Choose a video' : type === 'image' ? 'Choose a picture' : 'Choose a file'}
        </label>
      </div>
      {error && <p role="alert" className="mt-1.5 text-sm font-medium text-red-600">{error}</p>}
    </div>
  );
}
