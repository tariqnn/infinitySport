'use client';

import Link from 'next/link';
import { type EventResponse } from '../../lib/apiClient';
import { useLanguage } from '../_components/LanguageProvider';
import { Photo } from '../_components/Photo';
import { ArrowRightIcon } from '@heroicons/react/24/solid';
import { Page, PageHero } from '../_components/site/PageHero';

function registrationLinkFor(event: EventResponse): string | undefined {
  if (event.registrationEnabled) {
    return `/events/${encodeURIComponent(event.slug || event.id)}#register`;
  }
  const title = event.title.trim().toLowerCase();
  if (title.includes('basketball') && title.includes('summer camp')) {
    return '/events/basketball-summer-camp/register';
  }
  if (title.includes('volleyball') && title.includes('summer camp')) {
    return '/events/volleyball-summer-camp/register';
  }
  if ((title.includes('warriors') || title.includes('nba')) && title.includes('coach') && title.includes('camp')) {
    return '/events/warriors-assistant-coach-camp/register';
  }
  if (title.includes('weekend') && title.includes('basketball') && title.includes('competition')) {
    return '/events/weekend-competitions/register';
  }
  return event.registrationUrl || event.link;
}

const pageOf = (event: EventResponse) => `/events/${encodeURIComponent(event.slug || event.id)}`;

function EventCard({ event, past = false }: { event: EventResponse; past?: boolean }) {
  const { language, t } = useLanguage();
  const register = past ? undefined : registrationLinkFor(event);
  return (
    <article className="ip-event ih-up">
      <Link href={pageOf(event)} className="ip-event-photo" tabIndex={-1} aria-hidden="true">
        <Photo src={event.imageUrl || '/events.jpeg'} alt="" fallback="/events.jpeg" sizes="(max-width: 860px) 100vw, 640px" className="object-cover" />
        {event.contentType === 'LIVE' ? <span className="ip-live">{t('Live now', 'مباشر الآن')}</span> : null}
      </Link>
      <div className="ip-event-words">
        <time dateTime={new Date(event.date).toISOString()}>{new Date(event.date).toLocaleDateString(language === 'ar' ? 'ar-JO' : 'en-GB', { timeZone: 'Asia/Amman', day: 'numeric', month: 'long', year: 'numeric' })}</time>
        <h3 dir="auto"><Link href={pageOf(event)}>{event.title}</Link></h3>
        <p dir="auto">{event.description || event.location || 'Infinity Sports'}</p>
        <div className="ih-actions">
          {register ? <Link href={register} className="ih-button">{t('Register', 'سجّل')}<ArrowRightIcon /></Link> : null}
          <Link href={pageOf(event)} className="ih-button ih-button-line">{past ? t('Look back', 'شاهد ما حدث') : t('View event', 'عرض الفعالية')}</Link>
        </div>
      </div>
    </article>
  );
}

export function EventsContent({ eventsData }: { eventsData: EventResponse[] }) {
  const { t, tr } = useLanguage();
  const now = Date.now();
  const isComing = (event: EventResponse) => event.contentType === 'LIVE' || new Date(event.endAt || event.date).getTime() >= now;
  const upcoming = eventsData.filter(isComing);
  const past = eventsData.filter((event) => !isComing(event)).reverse();
  const first = upcoming[0];
  const register = first ? registrationLinkFor(first) : undefined;

  return (
    <Page again={eventsData.length}>
      {first ? (
        <PageHero
          title={first.title}
          lead={first.description || tr('events_subtitle')}
          picture={<Photo src={first.imageUrl || '/events.jpeg'} alt="" fallback="/events.jpeg" priority sizes="(max-width: 860px) 100vw, 45vw" className="object-cover" />}
        >
          {register ? <Link href={register} className="ih-button">{t('Register now', 'سجّل الآن')}<ArrowRightIcon /></Link> : null}
          <Link href={pageOf(first)} className={`ih-button ${register ? 'ih-button-line' : ''}`}>{first.contentType === 'LIVE' ? t('Watch live', 'شاهد البث') : t('View event', 'عرض الفعالية')}</Link>
        </PageHero>
      ) : (
        <PageHero title={tr('events_kicker')} lead={t('We are preparing the next Infinity Sports event calendar. Leave us a message and we will tell you first.', 'نجهّز جدول الفعاليات القادم. اترك لنا رسالة ونخبرك أولًا.')}>
          <Link href="/contact" className="ih-button">{t('Tell me first', 'أخبروني أولًا')}<ArrowRightIcon /></Link>
        </PageHero>
      )}
      {upcoming.length ? (
        <section className="ip-paper">
          <h2 className="ih-title ih-up">{tr('events_upcoming_title')}</h2>
          <div className="ip-events">{upcoming.map((event) => <EventCard key={event.id} event={event} />)}</div>
        </section>
      ) : null}
      {past.length ? (
        <section className={upcoming.length ? 'ip-night' : 'ip-paper'}>
          <h2 className="ih-title ih-up">{t('Past events', 'فعاليات سابقة')}</h2>
          <div className="ip-events">{past.map((event) => <EventCard key={event.id} event={event} past />)}</div>
        </section>
      ) : null}
    </Page>
  );
}
