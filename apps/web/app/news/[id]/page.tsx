import Link from 'next/link';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { Clip } from '../../_components/HomeMedia';
import { Photo } from '../../_components/Photo';
import { fetchLandingContent } from '../../../lib/apiClient';
import { isVideo } from '../../../lib/media';
import { normalizeLanguage, tr } from '../../../lib/translations';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ id: string }> };

async function find(params: Props['params']) {
  const { id } = await params;
  const wanted = decodeURIComponent(id);
  return (await fetchLandingContent()).announcements.find((item) => item.id === wanted);
}

export async function generateMetadata({ params }: Props) {
  const item = await find(params);
  return item ? { title: item.title, description: item.message.slice(0, 160) } : { title: 'News' };
}

export default async function NewsPage({ params }: Props) {
  const item = await find(params);
  if (!item) notFound();
  const language = normalizeLanguage((await cookies()).get('infinity-language')?.value);
  return (
    <article className="bg-white pb-20 pt-28 sm:pt-32">
      <div className={`mx-auto grid max-w-6xl gap-8 px-4 sm:px-6 lg:items-center lg:gap-14 lg:px-8 ${item.imageUrl ? 'lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]' : ''}`}>
        {item.imageUrl ? (
          <div className="relative mx-auto aspect-[4/5] w-full max-w-[520px] overflow-hidden rounded-2xl bg-slate-900">
            {isVideo(item.imageUrl) ? <Clip src={item.imageUrl} label={item.title} className="object-contain" /> : <Photo src={item.imageUrl} alt={item.title} priority sizes="(max-width: 1024px) 100vw, 520px" className="object-contain" />}
          </div>
        ) : null}
        <div>
          <h1 dir="auto" className="text-4xl font-black leading-tight text-brand-black sm:text-5xl">{item.title}</h1>
          <p dir="auto" className="mt-6 max-w-2xl whitespace-pre-line text-lg leading-relaxed text-gray-700">{item.message}</p>
          <div className="mt-10 flex flex-col gap-3 sm:flex-row">
            <Link href="/contact" className="inline-flex min-h-12 items-center justify-center rounded-full bg-[#003DA5] px-8 font-bold text-white hover:bg-[#002f80]">{tr(language, 'news_contact')}</Link>
            <Link href="/" className="inline-flex min-h-12 items-center justify-center rounded-full border-2 border-[#003DA5] px-8 font-bold text-[#003DA5] hover:bg-[#003DA5]/5">{tr(language, 'news_back')}</Link>
          </div>
        </div>
      </div>
    </article>
  );
}
