'use client';

import { useState, useEffect } from 'react';
import type { LandingFooter } from '@infinity/types';
import { useActionToast } from '../../_components/useActionToast';
import { Field, LoadFailed, Loading } from '../../_components/ui';
import { apiClient } from '../../../lib/apiClient';
import { useRouter } from 'next/navigation';

interface FooterState {
  status: 'idle' | 'success' | 'error';
  message?: string;
}

const initialState: FooterState = { status: 'idle' };

export function FooterForm() {
  const [footer, setFooter] = useState<LandingFooter>({
    address: '',
    phone: '',
    email: '',
    socialLinks: [],
  });
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [state, setState] = useState<FooterState>(initialState);
  const [pending, setPending] = useState(false);
  const router = useRouter();

  useActionToast(state);

  useEffect(() => {
    async function loadFooter() {
      try {
        const existing = await apiClient.getFooterSettings();
        const fallback: LandingFooter = {
          address: 'Shemisani, Princess Alia College',
          phone: '07 9624 4059',
          email: 'infinitysportsacademyjo@gmail.com',
          contactRecipientEmail: 'infinitysportsacademyjo@gmail.com',
          socialLinks: [{ id: 'instagram', label: 'Instagram', href: 'https://instagram.com/infinity.sports.academy' }],
        };

        if (!existing) {
          setFooter(fallback);
          return;
        }

        const socialLinks = Array.isArray(existing.socialLinks) ? existing.socialLinks : fallback.socialLinks;
        setFooter({
          address: existing.address || fallback.address,
          phone: existing.phone || fallback.phone,
          email: existing.email || fallback.email,
          contactRecipientEmail: existing.contactRecipientEmail || existing.email || fallback.contactRecipientEmail,
          socialLinks,
        });
      } catch (error) {
        console.error('Failed to load footer:', error);
        // Never show the standard details as if they were the saved ones: saving would replace them.
        setFailed(true);
      } finally {
        setLoading(false);
      }
    }
    loadFooter();
  }, []);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setState({ status: 'idle' });

    try {
      const formData = new FormData(e.currentTarget);
      
      // Extract social links
      const socialLinks = [0, 1, 2]
        .map((index) => {
          const label = formData.get(`social-${index}-label`)?.toString();
          const href = formData.get(`social-${index}-url`)?.toString();
          const id = formData.get(`social-${index}-id`)?.toString() || `social-${index}`;
          if (!label || !href) return null;
          return { id, label, href };
        })
        .filter(Boolean) as Array<{ id: string; label: string; href: string }>;

      const updatedFooter: LandingFooter = {
        address: formData.get('address')?.toString() || '',
        phone: formData.get('phone')?.toString() || '',
        email: formData.get('email')?.toString() || '',
        contactRecipientEmail: formData.get('contactRecipientEmail')?.toString() || formData.get('email')?.toString() || '',
        socialLinks,
      };

      await apiClient.updateFooterSettings({
        address: updatedFooter.address,
        phone: updatedFooter.phone,
        email: updatedFooter.email,
        contactRecipientEmail: updatedFooter.contactRecipientEmail,
        socialLinks: updatedFooter.socialLinks,
      });

      setFooter(updatedFooter);
      setState({ status: 'success', message: 'Contact details saved. The website shows them within two minutes.' });
      
      router.refresh();
    } catch (error) {
      console.error('Failed to save footer:', error);
      setState({ 
        status: 'error', 
        message: error instanceof Error ? error.message : 'Failed to save footer' 
      });
    } finally {
      setPending(false);
    }
  }

  if (loading) return <Loading />;
  if (failed) return <LoadFailed onRetry={() => window.location.reload()} />;

  return (
    <form onSubmit={handleSubmit} className="max-w-3xl space-y-6">
      <section className="glass-card space-y-5 p-5 sm:p-6">
        <h2 className="text-lg font-bold">How to reach you</h2>
        <Field label="Address"><textarea name="address" dir="auto" defaultValue={footer.address} rows={2} className="surface-input" required /></Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Phone"><input name="phone" type="tel" defaultValue={footer.phone} className="surface-input" required /></Field>
          <Field label="Email shown on the website"><input name="email" type="email" defaultValue={footer.email} className="surface-input" required /></Field>
        </div>
        <Field label="Send a copy of website messages to" hint="Visitors do not see this email. Every message is also under Messages."><input name="contactRecipientEmail" type="email" defaultValue={footer.contactRecipientEmail ?? footer.email} className="surface-input" required /></Field>
      </section>
      <section className="glass-card space-y-4 p-5 sm:p-6">
        <h2 className="text-lg font-bold">Social links</h2>
        {[0, 1, 2].map((index) => {
          const social = footer.socialLinks[index];
          return <div key={index} className="grid gap-3 sm:grid-cols-[12rem_minmax(0,1fr)]"><input type="hidden" name={`social-${index}-id`} value={social?.id ?? `social-${index}`} /><input aria-label={`Name of link ${index + 1}`} placeholder="Instagram" name={`social-${index}-label`} defaultValue={social?.label ?? ''} className="surface-input" /><input aria-label={`Address of link ${index + 1}`} placeholder="https://" name={`social-${index}-url`} defaultValue={social?.href ?? ''} className="surface-input" /></div>;
        })}
      </section>
      <div className="flex justify-end"><button type="submit" disabled={pending} className="btn-primary max-sm:w-full">{pending ? 'Saving…' : 'Save contact details'}</button></div>
    </form>
  );
}
