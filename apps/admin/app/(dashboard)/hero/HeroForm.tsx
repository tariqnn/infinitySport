'use client';

import { useState } from 'react';
import type { LandingContent } from '@infinity/types';
import { useToast } from '../../_components/ToastProvider';
import { WEBSITE } from '../../_components/nav';
import { Field } from '../../_components/ui';
import { apiClient } from '../../../lib/apiClient';
import { useRouter } from 'next/navigation';
import { FileUpload } from '../../_components/FileUpload';

// The website uses its own film until a picture or a video is saved.
const STANDARD_VIDEO = `${WEBSITE}/hero-video.mp4`;

export function HeroForm({
  content,
}: {
  content: LandingContent;
}) {
  const router = useRouter();
  const hero = content.hero;
  const [pending, setPending] = useState(false);
  const { push } = useToast();
  const [title, setTitle] = useState(hero.title);
  const [subtitle, setSubtitle] = useState(hero.subtitle);
  const [backgroundImageUrl, setBackgroundImageUrl] = useState<string>(hero.backgroundImageUrl || '');
  const [backgroundVideoUrl, setBackgroundVideoUrl] = useState<string>(hero.backgroundVideoUrl || '');

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);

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

      push({ type: 'success', message: 'Main banner saved. The website shows it within two minutes.' });
      router.refresh();
    } catch (error) {
      console.error('Failed to update hero:', error);
      push({ type: 'error', message: 'The banner was not saved. Please press Save again.' });
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="xl:sticky xl:top-20 xl:order-2">
        <p className="mb-2 text-sm font-semibold">Preview</p>
        <div className="relative isolate flex aspect-video flex-col justify-end overflow-hidden rounded-2xl bg-slate-900 p-5 text-white sm:p-7">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {backgroundImageUrl ? <img src={backgroundImageUrl} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover" /> : <video key={backgroundVideoUrl || 'standard'} src={backgroundVideoUrl || STANDARD_VIDEO} autoPlay muted loop playsInline aria-hidden className="absolute inset-0 -z-10 h-full w-full object-cover" />}
          <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/85 to-black/20" />
          <p dir="auto" className="font-display text-xl font-bold leading-tight sm:text-2xl">{title}</p><p dir="auto" className="mt-2 line-clamp-3 text-sm text-white/85">{subtitle}</p>
        </div>
      </div>
      <div className="space-y-6">
        <section className="glass-card space-y-5 p-5 sm:p-6">
          <h2 className="text-lg font-bold">Text</h2>
          <Field label="Headline"><input name="title" dir="auto" value={title} onChange={(event) => setTitle(event.target.value)} className="surface-input" required /></Field>
          <Field label="Text under it"><textarea name="subtitle" dir="auto" rows={3} value={subtitle} onChange={(event) => setSubtitle(event.target.value)} className="surface-input" required /></Field>
        </section>
        <section className="glass-card space-y-5 p-5 sm:p-6">
          <div><h2 className="text-lg font-bold">Background</h2><p className="text-sm text-[var(--text-muted)]">Use a picture or a video. With neither, the website shows its standard video.</p></div>
          <FileUpload label="Picture" type="image" currentUrl={backgroundImageUrl} onUploadComplete={(url) => { setBackgroundImageUrl(url); if (url) setBackgroundVideoUrl(''); }} />
          <FileUpload label="Video" type="video" currentUrl={backgroundVideoUrl} onUploadComplete={(url) => { setBackgroundVideoUrl(url); if (url) setBackgroundImageUrl(''); }} />
        </section>
        <section className="glass-card space-y-5 p-5 sm:p-6">
          <h2 className="text-lg font-bold">Buttons</h2>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="First button"><input name="primaryCtaLabel" dir="auto" defaultValue={hero.primaryCtaLabel} className="surface-input" required /></Field>
            <Field label="Opens"><input name="primaryCtaLink" defaultValue={hero.primaryCtaLink} className="surface-input" required /></Field>
            <Field label="Second button (optional)"><input name="secondaryCtaLabel" dir="auto" defaultValue={hero.secondaryCtaLabel ?? ''} className="surface-input" /></Field>
            <Field label="Opens"><input name="secondaryCtaLink" defaultValue={hero.secondaryCtaLink ?? ''} className="surface-input" /></Field>
          </div>
        </section>
        <div className="flex justify-end"><button type="submit" disabled={pending} className="btn-primary max-sm:w-full">{pending ? 'Saving…' : 'Save banner'}</button></div>
      </div>
    </form>
  );
}
