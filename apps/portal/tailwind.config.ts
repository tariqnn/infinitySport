import type { Config } from 'tailwindcss';
import sharedPreset from '../../packages/config/tailwind.preset.cjs';

const config: Config = {
  presets: [sharedPreset as Config],
  content: ['./pages/**/*.{js,ts,jsx,tsx,mdx}', './components/**/*.{js,ts,jsx,tsx,mdx}', './app/**/*.{js,ts,jsx,tsx,mdx}', '../../packages/ui/src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        // Infinity Sport Brand Colors
        brand: {
          primaryBlue: 'var(--brand-primary-blue)',
          primaryGreen: 'var(--brand-primary-green)',
          tealAccent: 'var(--brand-teal-accent)',
          darkNavy: 'var(--brand-dark-navy)',
        },
        ui: {
          softBg: 'var(--ui-soft-bg)',
          cardBg: 'var(--ui-card-bg)',
          surface: 'var(--glass-surface)',
          elevated: 'var(--glass-elevated)',
          subtle: 'var(--glass-subtle)',
          border: 'var(--ui-border)',
          textPrimary: 'var(--ui-text-primary)',
          textMuted: 'var(--ui-text-muted)',
          danger: 'var(--ui-danger)',
          warning: 'var(--ui-warning)',
          success: 'var(--ui-success)',
        },
        // Brand and print compatibility colors.
        portal: {
          black: '#000000',
          blue: '#1D48FF',
          lightblue: '#69FFDB',
          green: '#29C461',
          greenDark: '#1C934E',
          gray100: '#F4F6FA',
          gray200: '#E8EEF6',
          gray300: '#D6E0EE',
          gray900: '#0F172A'
        }
      },
      backgroundImage: {
        'brand-gradient': 'linear-gradient(105deg, var(--brand-primary-blue), var(--brand-teal-accent))',
        'alt-gradient': 'linear-gradient(135deg, #25c8c0, #387bff)',
      },
      boxShadow: {
        'portal-card': '0 16px 42px rgba(0, 0, 0, .18)',
        'portal-card-hover': '0 24px 58px rgba(0, 0, 0, .3)',
        'brand-glow': '0 8px 32px rgba(37, 200, 192, .2)',
      },
      borderRadius: {
        'portal-card': '16px',
        'portal-button': '12px',
      }
    }
  }
};

export default config;
