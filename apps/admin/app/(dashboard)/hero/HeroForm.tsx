'use client';

import { useState } from 'react';
import type { LandingContent } from '@infinity/types';
import { useActionToast } from '../../_components/useActionToast';
import { apiClient } from '../../../lib/apiClient';
import { useRouter } from 'next/navigation';
import { FileUpload } from '../../_components/FileUpload';

function SubmitButton({ pending }: { pending: boolean }) {
  return (
    <button
      type="submit"
      className="glow-button inline-flex items-center justify-center gap-2 rounded-full px-5 py-2 text-sm font-semibold disabled:opacity-70"
      disabled={pending}
    >
      {pending ? 'Saving...' : 'Save hero content'}
    </button>
  );
}

export function HeroForm({
  content,
}: {
  content: LandingContent;
}) {
  const router = useRouter();
  const hero = content.hero;
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [backgroundImageUrl, setBackgroundImageUrl] = useState<string>(hero.backgroundImageUrl || '');
  const [backgroundVideoUrl, setBackgroundVideoUrl] = useState<string>(hero.backgroundVideoUrl || '');

  useActionToast({ status, message: message || undefined });

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setMessage(null);
    setStatus('idle');

    try {
      const formData = new FormData(e.currentTarget);
      await apiClient.updateHero({
        title: formData.get('title')?.toString() || '',
        subtitle: formData.get('subtitle')?.toString() || '',
        primaryCta: formData.get('primaryCtaLabel')?.toString() || '',
        primaryUrl: formData.get('primaryCtaLink')?.toString() || '',
        secondaryCta: formData.get('secondaryCtaLabel')?.toString() || undefined,
        secondaryUrl: formData.get('secondaryCtaLink')?.toString() || undefined,
        // null, because leaving it out would keep the old file.
        backgroundImageUrl: backgroundImageUrl || null,
        backgroundVideoUrl: backgroundVideoUrl || null,
      });

      setStatus('success');
      setMessage('Hero updated successfully');
      router.refresh();
    } catch (error) {
      console.error('Failed to update hero:', error);
      setStatus('error');
      setMessage('Failed to update hero');
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="glass-card space-y-4 p-6">
        <h3 className="font-display text-xl font-semibold text-slate-900">Hero content</h3>
        <p className="text-sm text-slate-500">Add a picture or a video for the background, then press Save. Large videos are made smaller for visitors automatically. With neither, the website shows its standard video. A change appears on the website within two minutes.</p>
        <div className="grid gap-4 md:grid-cols-2">
          <label className="text-sm font-semibold text-slate-600">
            Title
            <input name="title" defaultValue={hero.title} className="mt-1 w-full rounded-2xl border border-slate-200 px-3 py-2" required />
          </label>
          <label className="text-sm font-semibold text-slate-600">
            Subtitle
            <input name="subtitle" defaultValue={hero.subtitle} className="mt-1 w-full rounded-2xl border border-slate-200 px-3 py-2" required />
          </label>
          <div className="md:col-span-2">
            <FileUpload
              label="Background picture (shown instead of a video)"
              type="image"
              currentUrl={backgroundImageUrl}
              onUploadComplete={(url) => {
                setBackgroundImageUrl(url);
                // Clear video if image is set
                if (url) setBackgroundVideoUrl('');
              }}
            />
            <input type="hidden" name="backgroundImageUrl" value={backgroundImageUrl} />
          </div>
          <div className="md:col-span-2">
            <FileUpload
              label="Background video"
              type="video"
              currentUrl={backgroundVideoUrl}
              onUploadComplete={(url) => {
                setBackgroundVideoUrl(url);
                // Clear image if video is set
                if (url) setBackgroundImageUrl('');
              }}
            />
            <input type="hidden" name="backgroundVideoUrl" value={backgroundVideoUrl} />
          </div>
        </div>
      </div>

      <div className="glass-card space-y-4 p-6">
        <h3 className="font-display text-xl font-semibold text-slate-900">Call-to-actions</h3>
        <div className="grid gap-4 md:grid-cols-2">
          <label className="text-sm font-semibold text-slate-600">
            Primary label
            <input name="primaryCtaLabel" defaultValue={hero.primaryCtaLabel} className="mt-1 w-full rounded-2xl border border-slate-200 px-3 py-2" required />
          </label>
          <label className="text-sm font-semibold text-slate-600">
            Primary link
            <input name="primaryCtaLink" defaultValue={hero.primaryCtaLink} className="mt-1 w-full rounded-2xl border border-slate-200 px-3 py-2" required />
          </label>
          <label className="text-sm font-semibold text-slate-600">
            Secondary label
            <input name="secondaryCtaLabel" defaultValue={hero.secondaryCtaLabel ?? ''} className="mt-1 w-full rounded-2xl border border-slate-200 px-3 py-2" />
          </label>
          <label className="text-sm font-semibold text-slate-600">
            Secondary link
            <input name="secondaryCtaLink" defaultValue={hero.secondaryCtaLink ?? ''} className="mt-1 w-full rounded-2xl border border-slate-200 px-3 py-2" />
          </label>
        </div>
      </div>

      {message ? (
        <p className={`text-sm ${status === 'success' ? 'text-brand-green-dark' : 'text-red-500'}`}>{message}</p>
      ) : null}

      <div className="flex justify-end">
        <SubmitButton pending={pending} />
      </div>
    </form>
  );
}