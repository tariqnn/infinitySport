'use client';

import { useEffect, useState } from 'react';
import { PageHero } from '../../_components/PageHero';
import { LoadFailed, Loading } from '../../_components/ui';
import { HeroForm } from './HeroForm';
import { apiClient } from '../../../lib/apiClient';
import type { LandingContent } from '@infinity/types';

// The website shows this text until a hero is saved, so the form starts from it too.
const WEBSITE_DEFAULT: LandingContent['hero'] = {
  title: 'Elevating Jordanian Athletes',
  subtitle: 'Infinity Sports delivers elite training programs, professional coaching, and world-class facilities for teams and individuals across the region.',
  primaryCtaLabel: 'Explore Programs',
  primaryCtaLink: '/contact',
  secondaryCtaLabel: 'Book a Tour',
  secondaryCtaLink: '/contact',
};

export function HeroPageClient() {
  const [content, setContent] = useState<LandingContent | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      try {
        const hero = await apiClient.getHero();
        // Transform to match LandingContent structure
        const transformed: LandingContent = {
          hero: hero ? {
            title: hero.title,
            subtitle: hero.subtitle,
            primaryCtaLabel: hero.primaryCta,
            primaryCtaLink: hero.primaryUrl,
            secondaryCtaLabel: hero.secondaryCta || undefined,
            secondaryCtaLink: hero.secondaryUrl || undefined,
            backgroundImageUrl: hero.backgroundImageUrl || undefined,
            backgroundVideoUrl: hero.backgroundVideoUrl || undefined,
          } : WEBSITE_DEFAULT,
          highlights: [],
          programs: [],
          offers: [],
          events: [],
          announcements: [],
          facilityHighlights: [],
          footer: {
            address: '',
            phone: '',
            email: '',
            socialLinks: [],
          },
          updatedAt: hero?.updatedAt || '',
          updatedBy: hero?.updatedBy || 'System',
        };
        setContent(transformed);
      } catch (error) {
        console.error('Failed to load hero:', error);
        // Never show a form that did not load: saving it would replace the live text.
        setContent(null);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  return (
    <>
      <PageHero title="Main banner" description="The first text and video people see on the website." />
      {loading ? <Loading /> : content ? <HeroForm content={content} /> : <LoadFailed onRetry={() => window.location.reload()} />}
    </>
  );
}
