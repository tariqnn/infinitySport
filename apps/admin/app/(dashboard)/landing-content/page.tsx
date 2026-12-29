import { redirect } from 'next/navigation';

// The home page now shows every part of the website.
export default function LandingContentPage() {
  redirect('/');
}
