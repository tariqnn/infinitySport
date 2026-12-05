'use client';

import { useState, useEffect } from 'react';
import { getEvents } from '@infinity/mock-api';
import type { EventItem } from '@infinity/types';
import { EventEditor } from './EventEditor';
import { CreateEventModal } from '../_components/CreateEventModal';
import { Button, Card, CardBody, CardHeader, DataTable, PageHeader } from '../_components/ui';

type CalendarRow = {
  id: string;
  title: string;
  date: string;
  location: string;
  event: EventItem;
};

export default function CalendarPage() {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  useEffect(() => {
    setEvents(getEvents());
  }, [isModalOpen]);

  const rows: CalendarRow[] = events.map((event) => ({
    id: event.id,
    title: event.title,
    date: new Date(event.date).toLocaleString(undefined, { dateStyle: 'long', timeStyle: 'short' }),
    location: event.location ?? 'Infinity Campus',
    event
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Calendar"
        subtitle="Manage team events and activities."
        actions={<Button onClick={() => setIsModalOpen(true)}>Create event</Button>}
      />

      <Card>
        <CardHeader className="px-5 py-4">
          <h2 className="text-lg font-semibold text-ui-textPrimary">Team calendar</h2>
          <p className="mt-1 text-sm text-ui-textMuted">Upcoming events and activities.</p>
        </CardHeader>
        <CardBody className="p-0">
        <DataTable
          rows={rows}
          columns={[
            { id: 'title', header: 'Event', render: (row: CalendarRow) => <span className="font-semibold">{row.title}</span> },
            { id: 'date', header: 'Date' },
            { id: 'location', header: 'Location' },
            {
              id: 'actions',
              header: 'Actions',
              render: (row: CalendarRow) => <EventEditor event={row.event} />
            }
          ]}
        />
        </CardBody>
      </Card>

      <CreateEventModal open={isModalOpen} onClose={() => setIsModalOpen(false)} />
    </div>
  );
}
