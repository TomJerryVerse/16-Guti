export interface UiTemplateConfig {
  id: 'carved-teak';
  name: string;
  tagline: string;
  mode: 'dark';
  displayFont: string;
  bodyFont: string;
  layoutVariant: 'framed';
  rootBg: string;
  headerBg: string;
  headerBorder: string;
  cardBg: string;
  cardBorder: string;
  cardShadow: string;
  cardRadius: string;
  surfaceSubtle: string;
  divider: string;
  textMain: string;
  textMuted: string;
  textByName: string;
  accentBg: string;
  accentHover: string;
  accentInk: string;
  secondaryBg: string;
  secondaryBorder: string;
  secondaryText: string;
  secondaryHover: string;
  tabTrackBg: string;
  tabActiveBg: string;
  tabActiveInk: string;
  tabInactiveText: string;
  diffActiveBg: string;
  diffActiveInk: string;
  topAccentBar: string | null;
  cssVars: {
    '--bg-deep': string;
    '--bg-table': string;
    '--surface': string;
    '--surface-alt': string;
    '--border': string;
    '--text-main': string;
    '--text-muted': string;
    '--accent-gold': string;
    '--accent-gold-ink': string;
    '--accent-emerald': string;
  };
}

export const CARVED_TEAK_THEME: UiTemplateConfig = {
  id: 'carved-teak',
  name: 'Carved Teak',
  tagline: 'Walnut wood & brass crest',
  mode: 'dark',
  displayFont: "'Cinzel', Georgia, serif",
  bodyFont: "'DM Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
  layoutVariant: 'framed',
  rootBg: 'radial-gradient(circle at 50% 15%, #3d281f 0%, #231611 56%, #140c09 100%)',
  headerBg: 'rgba(26, 16, 12, 0.94)',
  headerBorder: '#4f3529',
  cardBg: '#261812',
  cardBorder: '#6e4c34',
  cardShadow: '0 22px 54px rgba(0, 0, 0, 0.5)',
  cardRadius: '14px',
  surfaceSubtle: '#1c110d',
  divider: 'rgba(217, 166, 92, 0.18)',
  textMain: '#f8efe2',
  textMuted: '#ccb59c',
  textByName: '#e3ad54',
  accentBg: '#d99b38',
  accentHover: '#e6ae52',
  accentInk: '#1b1109',
  secondaryBg: '#322018',
  secondaryBorder: '#6b4a33',
  secondaryText: '#f4e8d6',
  secondaryHover: '#3f281f',
  tabTrackBg: '#170f0b',
  tabActiveBg: '#d99b38',
  tabActiveInk: '#1b1109',
  tabInactiveText: '#ccb59c',
  diffActiveBg: '#c9563c',
  diffActiveInk: '#fff7f2',
  topAccentBar:
    'linear-gradient(90deg, transparent, #d99b38 30%, #f1ca7a 50%, #d99b38 70%, transparent)',
  cssVars: {
    '--bg-deep': '#140c09',
    '--bg-table': '#231611',
    '--surface': '#261812',
    '--surface-alt': '#1c110d',
    '--border': '#6e4c34',
    '--text-main': '#f8efe2',
    '--text-muted': '#ccb59c',
    '--accent-gold': '#d99b38',
    '--accent-gold-ink': '#1b1109',
    '--accent-emerald': '#c9563c',
  },
};
