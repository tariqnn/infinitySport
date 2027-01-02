import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cookies } from 'next/headers';
import { Page, PageHero } from '../../_components/site/PageHero';
import { normalizeLanguage } from '../../../lib/translations';
import { fetchEventBySlug } from '../../../lib/apiClient';
import { Photo } from '../../_components/Photo';
import { getYouTubeEmbedUrl } from '../../../lib/youtube';
import { EventGallery } from './EventGallery';
import { EventRegistrationForm } from './EventRegistrationForm';

export const dynamic = 'force-dynamic';

type EventPageProps = {
  params: Promise<{ slug: string }>;
};

function formatEventDate(startValue: string, endValue: string | undefined, locale: string) {
  const start = new Date(startValue);
  const startText = start.toLocaleDateString(locale, {
    timeZone: 'Asia/Amman',
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
  const startTime = start.toLocaleTimeString(locale, { timeZone: 'Asia/Amman', hour: 'numeric', minute: '2-digit' });
  if (!endValue) return `${startText} · ${startTime}`;

  const end = new Date(endValue);
  const day = (value: Date) => value.toLocaleDateString(locale, { timeZone: 'Asia/Amman' });
  const sameDay = day(start) === day(end);
  if (sameDay) {
    return `${startText} · ${startTime}–${end.toLocaleTimeString(locale, {
      timeZone: 'Asia/Amman',
      hour: 'numeric',
      minute: '2-digit',
    })}`;
  }
  return `${startText} · ${startTime} — ${end.toLocaleDateString(locale, {
    timeZone: 'Asia/Amman',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })}`;
}

export async function generateMetadata({ params }: EventPageProps): Promise<Metadata> {
  const { slug } = await params;
  const event = await fetchEventBySlug(decodeURIComponent(slug));
  if (!event) return { title: 'Event not found' };
  return {
    title: event.title,
    description: event.description || `Event details for ${event.title} at Infinity Sports.`,
    openGraph: event.imageUrl ? { images: [event.imageUrl] } : undefined,
  };
}

export default async function EventPage({ params }: EventPageProps) {
  const { slug } = await params;
  const event = await fetchEventBySlug(decodeURIComponent(slug));
  if (!event) notFound();

  const imageUrl = event.imageUrl || '/events.jpeg';
  const galleryImages = (event.galleryUrls || []).filter(Boolean);
  const isVideo = event.contentType === 'VIDEO' && Boolean(event.videoUrl);
  const liveEmbedUrl = event.contentType === 'LIVE' ? getYouTubeEmbedUrl(event.videoUrl) : null;
  const isLive = Boolean(liveEmbedUrl);
  const tournamentOptions = (event.tournamentOptions || []).filter(Boolean);
  const jerseySizes = (event.jerseySizes || []).filter(Boolean);
  const usesBuiltInRegistration = Boolean(
    event.registrationEnabled && tournamentOptions.length > 0 && jerseySizes.length > 0,
  );
  const isPast = new Date(event.endAt || event.date).getTime() < Date.now();

  const arabic = normalizeLanguage((await cookies()).get('infinity-language')?.value) === 'ar';
  const t = (en: string, ar: string) => (arabic ? ar : en);

  return (
    <Page>
      <PageHero
        small
        title={event.title}
        lead={event.description}
        picture={isLive || isVideo ? undefined : <Photo src={imageUrl} alt={event.title} fallback="/events.jpeg" priority sizes="(max-width: 860px) 100vw, 45vw" className="object-cover" />}
      >
        <dl className="ip-facts">
          <div><dt>{t('Date', 'التاريخ')}</dt><dd>{formatEventDate(event.date, event.endAt, arabic ? 'ar-JO' : 'en-GB')}</dd></div>
          <div><dt>{t('Place', 'المكان')}</dt><dd dir="auto">{event.location || 'Infinity Sports'}</dd></div>
        </dl>
        {!isPast && usesBuiltInRegistration ? <a href="#register" className="ih-button">{t('Register', 'سجّل')}</a> : null}
        <Link href="/events" className="ih-button ih-button-line">{t('All events', 'كل الفعاليات')}</Link>
      </PageHero>

      {isLive ? (
        <div className="ip-media">
          <iframe
            src={liveEmbedUrl!}
            title={`${event.title} live stream`}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            loading="lazy"
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </div>
      ) : isVideo ? (
        <div className="ip-media"><video src={event.videoUrl} poster={imageUrl} controls playsInline preload="metadata" /></div>
      ) : null}

      {!isPast && usesBuiltInRegistration ? (
        <section id="register" className="ip-paper">
          <div className="ip-form ip-form-wide">
            <EventRegistrationForm eventId={event.id} eventTitle={event.title} tournamentOptions={tournamentOptions} jerseySizes={jerseySizes} />
          </div>
        </section>
      ) : null}

      {!isVideo && !isLive && galleryImages.length > 0 ? (
        <section className="ip-paper">
          <h2 className="ih-title" style={{ marginBottom: '5vh' }}>{t('Inside the event', 'من داخل الفعالية')}</h2>
          <EventGallery images={galleryImages} title={event.title} />
        </section>
      ) : null}
    </Page>
  );
}
