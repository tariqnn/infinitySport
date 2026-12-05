export const brandColors = {
  black: '#000000',
  bluePrimary: '#387BFF',
  lightBlue: '#25C8C0',
  greenPrimary: '#34D399',
  greenDark: '#149977',
  gray900: '#F5F7FA',
  gray800: '#D9E1EC',
  gray700: '#B4BECC',
  gray500: '#8492A6',
  gray300: '#344256',
  gray200: '#263448',
  gray100: '#182538',
  white: '#FFFFFF'
};

export const gradients = {
  primary: `linear-gradient(110deg, ${brandColors.bluePrimary} 0%, ${brandColors.lightBlue} 50%, ${brandColors.greenPrimary} 100%)`,
  subtle: `linear-gradient(140deg, rgba(56,123,255,0.08), rgba(37,200,192,0.08))`,
  glow: `linear-gradient(120deg, rgba(56,123,255,0.18), rgba(37,200,192,0.18))`,
  cardBorder: `linear-gradient(145deg, rgba(56,123,255,0.22), rgba(37,200,192,0.24), rgba(52,211,153,0.18))`
};

export const shadows = {
  card: '0 12px 30px rgba(15, 23, 42, 0.08)',
  cardHover: '0 22px 55px rgba(15, 23, 42, 0.16)',
  nav: '0 10px 30px rgba(15, 23, 42, 0.08)',
  glow: '0 0 35px rgba(37, 200, 192, 0.2)'
};

export const radii = {
  card: '20px',
  panel: '24px',
  pill: '999px'
};

export const spacing = {
  base: 8,
  section: 32
};

export const typography = {
  heading: 'clamp(24px, 2vw, 38px)',
  subheading: 'clamp(16px, 1.3vw, 20px)'
};

