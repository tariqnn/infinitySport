import { redirect } from 'next/navigation';

// Programs are managed with their prices.
export default function ProgramsPage() {
  redirect('/packages');
}
