import {
  Building2, CalendarCheck2, CalendarDays, CalendarOff, Dumbbell, ExternalLink, Gift, Home, KeyRound, Mail, Megaphone, Images, MonitorPlay, Phone, Users,
  type LucideIcon,
} from 'lucide-react';

export type NavItem = { href: string; label: string; hint: string; icon: LucideIcon; add?: string };

export const NAV: { label?: string; items: NavItem[] }[] = [
  { items: [{ href: '/', label: 'Home', hint: 'What needs you today', icon: Home }] },
  {
    label: 'Bookings',
    items: [
      { href: '/bookings', label: 'Court bookings', hint: 'Confirm, move and check payment', icon: CalendarCheck2 },
      { href: '/booking-availability', label: 'Blocked times', hint: 'Hours the public cannot book', icon: CalendarOff, add: 'Block a time' },
    ],
  },
  {
    label: 'Website',
    items: [
      { href: '/messages', label: 'Messages', hint: 'Sent from the contact form', icon: Mail },
      { href: '/hero', label: 'Main banner', hint: 'First text and video visitors see', icon: MonitorPlay },
      { href: '/home-media', label: 'Home photos & videos', hint: 'The row of photos on the home page', icon: Images },
      { href: '/packages', label: 'Programs & prices', hint: 'Sports, schedules and prices', icon: Dumbbell, add: 'Add a program' },
      { href: '/coaches', label: 'Coaches', hint: 'Photos and profiles', icon: Users, add: 'Add a coach' },
      { href: '/events', label: 'Events', hint: 'Event pages and team entries', icon: CalendarDays, add: 'Add an event' },
      { href: '/offers', label: 'Offers', hint: 'Membership plans', icon: Gift, add: 'Add an offer' },
      { href: '/announcements', label: 'Announcements', hint: 'News on the home page', icon: Megaphone, add: 'Add an announcement' },
      { href: '/facilities', label: 'Facilities', hint: 'Courts and halls', icon: Building2, add: 'Add a facility' },
      { href: '/footer', label: 'Contact details', hint: 'Phone, address and social links', icon: Phone },
    ],
  },
  {
    label: 'Team',
    items: [
      { href: '/users', label: 'Users & access', hint: 'Who can sign in', icon: KeyRound, add: 'Add a user' },
      { href: '/portal-link', label: 'Staff portal', hint: 'Members, invoices and finance', icon: ExternalLink },
    ],
  },
];

export const WEBSITE = process.env.NEXT_PUBLIC_MARKETING_ORIGIN ?? 'https://infinitysportsjo.com';
export const PORTAL = 'https://portal.infinitysportsjo.com';
export const isActive = (pathname: string, href: string) => pathname === href || (href !== '/' && pathname.startsWith(`${href}/`));
