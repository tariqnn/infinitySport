import Link from 'next/link';
import { cookies } from 'next/headers';
import { ArrowRightIcon, CheckIcon, ClockIcon } from '@heroicons/react/24/solid';
import { Page, PageHero } from '../_components/site/PageHero';
import { normalizeLanguage } from '../../lib/translations';
import { fetchPackages, fetchVolleyballPartner } from '../../lib/apiClient';

export const metadata = {
  title: 'Sports & Programs',
};
export const dynamic = 'force-dynamic';
export const revalidate = 0;

type PackageItem = Awaited<ReturnType<typeof fetchPackages>>[number];

const SPORT_ORDER = ['VOLLEYBALL', 'BOXING', 'BASKETBALL'];

const SPORT_AR: Record<string, string> = { VOLLEYBALL: 'كرة الطائرة', BASKETBALL: 'كرة السلة', BOXING: 'الملاكمة' };

function normalizeSport(value: string): string {
  return (value || 'OTHER').trim().toUpperCase();
}

function displaySport(value: string): string {
  const normalized = normalizeSport(value);
  if (normalized === 'BASKETBALL') return 'Basketball';
  if (normalized === 'BOXING') return 'Boxing';
  if (normalized === 'VOLLEYBALL') return 'Volleyball';
  return value || 'Other';
}

function cleanProgramTitle(name: string, sportType: string): string {
  const sport = displaySport(sportType);
  const withDash = `${sport} - `;
  if (name.startsWith(withDash)) return name.slice(withDash.length).trim();
  if (name.toLowerCase().startsWith(`${sport.toLowerCase()} `)) return name.slice(sport.length).trim();
  return name;
}

function isContactPricing(program: PackageItem): boolean {
  return program.pricingType === 'MANUAL' || program.currentPriceJod == null;
}

function getBullets(program: PackageItem): string[] {
  return Array.isArray(program.descriptionBullets) ? program.descriptionBullets.filter((item) => typeof item === 'string' && item.trim().length > 0) : [];
}

function getTimeSlots(program: PackageItem): string[] {
  if (!program.timeSlots) return [];
  if (Array.isArray(program.timeSlots)) {
    return program.timeSlots
      .map((entry) => {
        if (typeof entry === 'string') return entry.trim();
        if (entry && typeof entry === 'object' && 'label' in entry && typeof (entry as { label?: unknown }).label === 'string') {
          return String((entry as { label: string }).label).trim();
        }
        return '';
      })
      .filter(Boolean);
  }
  return [];
}

export default async function SportsPage() {
  const [programsData, partner] = await Promise.all([fetchPackages(), fetchVolleyballPartner()]);
  const arabic = normalizeLanguage((await cookies()).get('infinity-language')?.value) === 'ar';
  const t = (en: string, ar: string) => (arabic ? ar : en);
  const sportName = (sport: string) => (arabic && SPORT_AR[sport]) || displaySport(sport);
  const count = (n: number) => (arabic ? (n === 1 ? 'برنامج واحد' : n === 2 ? 'برنامجان' : n < 11 ? `${n} برامج` : `${n} برنامجًا`) : `${n} program${n === 1 ? '' : 's'}`);

  const groups = new Map<string, PackageItem[]>();
  for (const program of programsData) {
    const key = normalizeSport(program.sportType);
    if (key.includes('GYMNAST') || program.name.toUpperCase().includes('GYMNAST')) continue;
    const list = groups.get(key) || [];
    list.push(program);
    groups.set(key, list);
  }

  const orderedSports = [
    ...SPORT_ORDER.filter((sport) => groups.has(sport)),
    ...Array.from(groups.keys()).filter((sport) => !SPORT_ORDER.includes(sport)),
  ];

  return (
    <Page>
      <PageHero title={t('Find your team', 'اعثر على فريقك')} lead={t('Training programs designed by certified coaches. Pick your sport, choose your level, and start your journey.', 'برامج تدريب يصممها مدربون معتمدون. اختر رياضتك ومستواك وابدأ رحلتك.')}>
        {orderedSports.length > 1 ? (
          <nav className="ip-chips" aria-label={t('Sports', 'الرياضات')}>
            {orderedSports.map((sport) => <a key={sport} href={`#${sport.toLowerCase()}`}>{sportName(sport)}<i>{groups.get(sport)?.length}</i></a>)}
          </nav>
        ) : null}
      </PageHero>

      {orderedSports.length ? (
        <div>
          {orderedSports.map((sport) => {
            const programs = groups.get(sport) || [];
            const line = sport === 'BASKETBALL' ? 'Infinity Sports Basketball Academy' : sport === 'VOLLEYBALL' && partner ? `${t('Powered by', 'بالتعاون مع')} ${partner}` : '';
            return (
              <section key={sport} id={sport.toLowerCase()} className="ip-sport">
                <header>
                  <h2 className="ih-title">{sportName(sport)}</h2>
                  {line ? <p>{line}</p> : null}
                  <p>{count(programs.length)}</p>
                </header>
                <div>
                  {programs.map((program) => {
                    const bullets = getBullets(program).slice(0, 4), slots = getTimeSlots(program).filter((slot) => slot !== program.description?.trim());
                    return (
                      <article key={program.id} className="ip-program ih-up">
                        <div>
                          <h3 dir="auto">{cleanProgramTitle(program.name, program.sportType)}</h3>
                          {program.description ? <p dir="auto">{program.description}</p> : null}
                          {bullets.length ? <ul>{bullets.map((bullet, i) => <li key={i} dir="auto"><CheckIcon aria-hidden="true" /><span>{bullet}</span></li>)}</ul> : null}
                          {slots.length ? <div className="ip-times" aria-label={t('Schedule', 'المواعيد')}>{slots.map((slot, i) => <span key={i} dir="auto"><ClockIcon aria-hidden="true" />{slot}</span>)}</div> : null}
                        </div>
                        <aside>
                          {isContactPricing(program)
                            ? <span>{t('Contact for pricing', 'تواصل معنا لمعرفة السعر')}</span>
                            : <div><strong className="ip-price">{program.currentPriceJod} <small>{t('JOD', 'د.أ')}</small></strong>{program.sessionsCount > 0 ? <span>{arabic ? `${program.sessionsCount} حصة` : `${program.sessionsCount} sessions included`}</span> : null}</div>}
                          <Link href={`/packages/register?package=${encodeURIComponent(program.name)}`} className="ih-button">{t('Register', 'سجّل')}<ArrowRightIcon /></Link>
                        </aside>
                      </article>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="ip-paper"><div className="ip-empty"><h2 className="ih-title">{t('No programs yet', 'لا توجد برامج بعد')}</h2><p className="ip-note">{t('Programs are being set up. Check back soon for our full lineup.', 'نجهّز البرامج الآن. عد قريبًا لترى القائمة كاملة.')}</p></div></div>
      )}

      <section className="ip-ask">
        <h2 className="ih-title">{t('Not sure which program fits?', 'لست متأكدًا أي برنامج يناسبك؟')}</h2>
        <p>{t('Our team will help you find the right level and schedule. Book a free assessment today.', 'يساعدك فريقنا على اختيار المستوى والموعد المناسبين. احجز تقييمًا مجانيًا اليوم.')}</p>
        <div className="ih-actions"><Link href="/contact" className="ih-button">{t('Book a free assessment', 'احجز تقييمًا مجانيًا')}<ArrowRightIcon /></Link></div>
      </section>
    </Page>
  );
}
