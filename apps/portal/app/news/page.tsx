'use client';

import { useState, useEffect } from 'react';
import { getNews } from '@infinity/mock-api';
import type { NewsItem } from '@infinity/types';
import { updatePinAction } from './actions';
import { NewsEditor } from './NewsEditor';
import { CreateNewsModal } from '../_components/CreateNewsModal';
import { Button, Card, CardBody, CardHeader, DataTable, PageHeader } from '../_components/ui';


type NewsRow = {
  id: string;
  title: string;
  author: string;
  createdAt: string;
  pinned: string;
  actions: NewsItem;
};

export default function NewsPage() {
  const [news, setNews] = useState<NewsItem[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  useEffect(() => {
    setNews(getNews());
  }, [isModalOpen]);

  const rows: NewsRow[] = news.map((item) => ({
    id: item.id,
    title: item.title,
    author: item.author,
    createdAt: new Date(item.createdAt).toLocaleString(),
    pinned: item.pinned ? 'Yes' : 'No',
    actions: item
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="News"
        subtitle="Publish and manage announcements for staff and coaches."
        actions={<Button onClick={() => setIsModalOpen(true)}>Publish news</Button>}
      />

      <Card>
        <CardHeader className="px-5 py-4">
          <h2 className="text-lg font-semibold text-ui-textPrimary">News feed</h2>
          <p className="mt-1 text-sm text-ui-textMuted">Manage current announcements.</p>
        </CardHeader>
        <CardBody className="p-0">
        <DataTable
          rows={rows}
          columns={[
            { id: 'title', header: 'Title' },
            { id: 'author', header: 'Author' },
            { id: 'createdAt', header: 'Created' },
            {
              id: 'pinned',
              header: 'Pinned',
              render: (row: NewsRow) => (
                <form action={updatePinAction} className="flex items-center gap-2">
                  <input type="hidden" name="id" value={row.id} />
                  <input type="checkbox" name="pinned" defaultChecked={row.pinned === 'Yes'} />
                  <Button size="sm" type="submit" variant="secondary">
                    Save
                  </Button>
                </form>
              )
            },
            {
              id: 'actions',
              header: 'Actions',
              render: (row: NewsRow) => <NewsEditor news={row.actions} />
            }
          ]}
        />
        </CardBody>
      </Card>

      <CreateNewsModal open={isModalOpen} onClose={() => setIsModalOpen(false)} />
    </div>
  );
}


