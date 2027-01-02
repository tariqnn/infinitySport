import Link from 'next/link';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { NewsPicture } from '../../_components/HomeMedia';
import { fetchLandingContent } from '../../../lib/apiClient';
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
    <div className="ih ip">
      <article className="ip-news">
        {item.imageUrl ? <NewsPicture src={item.imageUrl} title={item.title} /> : null}
        <div>
          <h1 dir="auto" className="ih-title">{item.title}</h1>
          <p dir="auto" className="ip-lead" style={{ whiteSpace: 'pre-line' }}>{item.message}</p>
          <div className="ih-actions">
            <Link href="/contact" className="ih-button">{tr(language, 'news_contact')}</Link>
            <Link href="/" className="ih-button ih-button-line">{tr(language, 'news_back')}</Link>
          </div>
        </div>
      </article>
    </div>
  );
}
