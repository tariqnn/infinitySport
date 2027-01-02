import Link from 'next/link';
import type { ReactNode } from 'react';
import { ArrowRight, Building2, CalendarDays, ChevronRight, Dumbbell, Gift, Megaphone, MonitorPlay, Phone, Users, type LucideIcon } from 'lucide-react';
import { Chip } from '../_components/ui';
import { prisma } from '../../lib/db';
import { readyMessages } from '../../lib/messages';
import { listAcademyEvents } from '../../lib/academyEventsFirestore';

// Always today's numbers, never the ones from when the site was built.
export const dynamic = 'force-dynamic';

const AMMAN = 3 * 60 * 60 * 1000; // Jordan stays on UTC+3 all year.
const time = (date: Date) => date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Amman' });
const day = (date: Date) => date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Amman' });
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** One part failing must not take the page down, and must not look like a zero. */
async function safe<T>(work: () => Promise<T>): Promise<T | null> {
  try { return await work(); } catch (error) { console.error('[admin] home data failed:', error); return null; }
}

export default async function HomePage() {
  const now = new Date();
  const dayStart = new Date(Math.floor((now.getTime() + AMMAN) / 86_400_000) * 86_400_000 - AMMAN);
  const dayEnd = new Date(dayStart.getTime() + 86_400_000);
  const [pending, today, hero, programs, coaches, coachesLive, offers, news, facilities, events, unread] = await Promise.all([
    safe(() => prisma.booking.findMany({ where: { status: 'PENDING', endTime: { gte: now } }, orderBy: { startTime: 'asc' }, take: 6, select: { id: true, customerName: true, facilityArea: true, startTime: true, endTime: true } })),
    safe(() => prisma.booking.findMany({ where: { status: { not: 'CANCELLED' }, startTime: { gte: dayStart, lt: dayEnd } }, orderBy: { startTime: 'asc' }, select: { id: true, customerName: true, facilityArea: true, startTime: true, endTime: true, status: true } })),
    safe(() => prisma.heroSection.findFirst({ select: { title: true } })),
    safe(() => prisma.package.count({ where: { isActive: true } })),
    safe(() => prisma.landingCoach.findMany({ where: { isActive: true }, orderBy: { order: 'asc' }, take: 5, select: { id: true, imageUrl: true } })),
    safe(() => prisma.landingCoach.count({ where: { isActive: true } })),
    safe(() => prisma.offer.count()),
    safe(() => prisma.announcement.count()),
    safe(() => prisma.facilityHighlight.count()),
    safe(() => listAcademyEvents()),
    safe(async () => { await readyMessages(); return (await prisma.$queryRaw<{ n: number }[]>`SELECT COUNT(*)::int AS n FROM "WebsiteMessage" WHERE "answeredAt" IS NULL`)[0].n; }),
  ]);
  const pendingTotal = pending === null ? null : pending.length < 6 ? pending.length : await safe(() => prisma.booking.count({ where: { status: 'PENDING', endTime: { gte: now } } }));
  const coming = events?.filter((event) => event.published && event.startAt && (event.endAt ?? event.startAt) >= now).sort((a, b) => a.startAt!.getTime() - b.startAt!.getTime());
  // Entries of finished events need no answer.
  const entries = coming?.length ? await safe(() => prisma.competitionRegistration.count({ where: { status: 'NEW', eventId: { in: coming.map((event) => event.id) } } })) : 0;
  const drafts = events?.filter((event) => !event.published).length ?? 0;
  const hour = new Date(now.getTime() + AMMAN).getUTCHours();
  const show = (value: number | null | undefined, text: (n: number) => string) => value == null ? 'Could not load' : text(value);

  const tiles: { href: string; title: string; detail: string; icon: LucideIcon; extra?: ReactNode }[] = [
    { href: '/hero', title: 'Main banner', detail: hero === null ? 'Standard text and video' : hero.title, icon: MonitorPlay },
    { href: '/packages', title: 'Programs & prices', detail: show(programs, (n) => `${count(n, 'program')} open`), icon: Dumbbell },
    {
      href: '/coaches', title: 'Coaches', detail: show(coachesLive, (n) => `${count(n, 'coach', 'coaches')} on the website`), icon: Users,
      // eslint-disable-next-line @next/next/no-img-element
      extra: coaches?.length ? <span className="flex -space-x-2">{coaches.map((coach) => <img key={coach.id} src={coach.imageUrl} alt="" className="h-8 w-8 rounded-full border-2 border-white bg-slate-100 object-cover object-top" />)}</span> : undefined,
    },
    { href: '/events', title: 'Events', detail: show(coming?.length, (n) => `${count(n, 'upcoming event')}${drafts ? `, ${count(drafts, 'draft')}` : ''}`), icon: CalendarDays },
    { href: '/offers', title: 'Offers', detail: show(offers, (n) => count(n, 'plan')), icon: Gift },
    { href: '/announcements', title: 'Announcements', detail: show(news, (n) => count(n, 'announcement')), icon: Megaphone },
    { href: '/facilities', title: 'Facilities', detail: show(facilities, (n) => count(n, 'facility', 'facilities')), icon: Building2 },
    { href: '/footer', title: 'Contact details', detail: 'Phone, address and social links', icon: Phone },
  ];

  return (
    <>
      <header><h1 className="font-display text-[1.75rem] font-bold leading-tight tracking-tight">{hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'}</h1><p className="mt-1 text-[var(--text-muted)]">{now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Amman' })}</p></header>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="glass-card flex flex-col p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-bold">Waiting for your answer</h2>{!!pendingTotal && <Chip tone="amber">{count(pendingTotal, 'booking')}</Chip>}</div>
          {pending === null ? <p className="py-8 text-center text-sm text-[var(--text-muted)]">Bookings could not load. Refresh the page to try again.</p> : pending.length ? (
            <ul className="mt-3 divide-y divide-[var(--border-muted)]">
              {pending.slice(0, 5).map((booking) => <li key={booking.id}><Link href={`/bookings?date=${new Date(booking.startTime.getTime() + AMMAN).toISOString().slice(0, 10)}`} className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-3 hover:bg-slate-50"><span className="min-w-0 flex-1"><span dir="auto" className="block truncate font-semibold">{booking.customerName || 'No name'}</span><span className="block truncate text-sm text-[var(--text-muted)]">{booking.facilityArea || 'No court'} · {day(booking.startTime)}, {time(booking.startTime)}</span></span><ChevronRight className="h-4 w-4 shrink-0 text-slate-400" /></Link></li>)}
            </ul>
          ) : <p className="py-8 text-center text-sm text-[var(--text-muted)]">No booking is waiting.</p>}
          {(pendingTotal ?? 0) > 5 && <Link href="/bookings?waiting=1" className="btn-quiet -ml-3 mb-3 mt-1 self-start">See all {pendingTotal}</Link>}
          {!!unread && <Link href="/messages" className="mb-2 mt-auto flex items-center justify-between gap-3 rounded-xl bg-[var(--primary-light)] px-4 py-3 text-sm font-semibold text-[var(--primary)]">{count(unread, 'new message', 'new messages')} from the website<ArrowRight className="h-4 w-4" /></Link>}
          {!!entries && <Link href="/events" className={`${unread ? '' : 'mt-auto '}flex items-center justify-between gap-3 rounded-xl bg-[var(--primary-light)] px-4 py-3 text-sm font-semibold text-[var(--primary)]`}>{count(entries, 'new team entry', 'new team entries')} for your events<ArrowRight className="h-4 w-4" /></Link>}
        </section>

        <section className="glass-card flex flex-col p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-bold">On the courts today</h2><Link href="/bookings" className="btn-quiet -mr-2">All bookings</Link></div>
          {today === null ? <p className="py-8 text-center text-sm text-[var(--text-muted)]">Bookings could not load. Refresh the page to try again.</p> : today.length ? (
            <ul className="mt-3 max-h-80 divide-y divide-[var(--border-muted)] overflow-y-auto">
              {today.map((booking) => <li key={booking.id} className="flex items-center gap-4 py-3"><span className="w-[4.5rem] shrink-0 text-sm font-semibold tabular-nums">{time(booking.startTime)}</span><span className="min-w-0 flex-1"><span dir="auto" className="block truncate font-semibold">{booking.customerName || 'No name'}</span><span className="block truncate text-sm text-[var(--text-muted)]">{booking.facilityArea || 'No court'}, until {time(booking.endTime)}</span></span>{booking.status === 'PENDING' ? <Chip tone="amber">Pending</Chip> : <Chip tone="green">Confirmed</Chip>}</li>)}
            </ul>
          ) : <p className="py-8 text-center text-sm text-[var(--text-muted)]">No court bookings today.</p>}
        </section>
      </div>

      <section>
        <h2 className="text-lg font-bold">Your website</h2>
        <p className="text-sm text-[var(--text-muted)]">Choose what you want to change. Visitors see it about two minutes after you save.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {tiles.map(({ href, title, detail, icon: Icon, extra }) => (
            <Link key={href} href={href} className="glass-card group flex min-h-32 flex-col justify-between gap-5 p-5 transition-colors hover:border-[var(--primary)]">
              <span className="flex items-center justify-between"><Icon className="h-6 w-6 text-[var(--primary)]" strokeWidth={1.8} />{extra ?? <ArrowRight className="h-4 w-4 text-slate-300 group-hover:text-[var(--primary)]" />}</span>
              <span><span className="block font-bold">{title}</span><span dir="auto" className="block truncate text-sm text-[var(--text-muted)]">{detail}</span></span>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
