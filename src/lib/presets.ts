// Ready-made looks for Admin > Branding. A preset only fills in the existing branding fields; nothing changes for users until an admin saves.
import { type Branding, type ColorTokens } from './branding';

/** "Modern": indigo on a soft grey page, one clean sans-serif, sentence case, rounded controls. Light and dark both meet WCAG 2.1 AA (checked in tests). */
export const MODERN_LIGHT: ColorTokens = {
  primary: '#4F46E5', 'primary-fg': '#FFFFFF', accent: '#4F46E5', 'accent-fg': '#FFFFFF',
  bg: '#FFFFFF', surface: '#F6F6FA', 'surface-alt': '#EDEDF4', text: '#1A1A2E', muted: '#555870', border: '#E4E4EC',
  success: '#1B7F50', warning: '#B7791F', danger: '#C53030', info: '#2563EB',
  gold: '#D9A520', silver: '#9EA1A5', bronze: '#B0763C', 'game-1': '#4F46E5', 'game-2': '#8B7CF6',
};
export const MODERN_DARK: ColorTokens = {
  primary: '#8F88F7', 'primary-fg': '#12121C', accent: '#9A94F7', 'accent-fg': '#12121C',
  bg: '#12121C', surface: '#1B1B29', 'surface-alt': '#252536', text: '#F1F1F7', muted: '#A9ABBF', border: '#32324A',
  success: '#4FBF86', warning: '#E0A83A', danger: '#EE6B5E', info: '#7FA8FF',
  gold: '#D9A520', silver: '#9EA1A5', bronze: '#B0763C', 'game-1': '#6C63F0', 'game-2': '#A79CFA',
};
const INTER = "'Inter', system-ui, 'Segoe UI', Roboto, sans-serif";
export const MODERN_PRESET: Pick<Branding, 'colors' | 'dark_colors' | 'font_heading' | 'font_body' | 'font_css_url' | 'heading_case' | 'radius_px'> = {
  colors: MODERN_LIGHT, dark_colors: MODERN_DARK, font_heading: INTER, font_body: INTER,
  font_css_url: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap', heading_case: 'none', radius_px: 10,
};

/** "Clean": a white page with thin light-grey lines, small neutral type and one indigo accent. Pairs with the Clean mock-ups. Light and dark both meet WCAG 2.1 AA (checked in tests). */
export const CLEAN_LIGHT: ColorTokens = {
  primary: '#4F46E5', 'primary-fg': '#FFFFFF', accent: '#4F46E5', 'accent-fg': '#FFFFFF',
  bg: '#FFFFFF', surface: '#FAFAFA', 'surface-alt': '#F4F4F5', text: '#18181B', muted: '#52525B', border: '#E4E4E7',
  success: '#1B7F50', warning: '#B7791F', danger: '#C53030', info: '#2563EB',
  gold: '#D9A520', silver: '#9EA1A5', bronze: '#B0763C', 'game-1': '#4F46E5', 'game-2': '#8B7CF6',
};
export const CLEAN_PRESET: typeof MODERN_PRESET = {
  colors: CLEAN_LIGHT, dark_colors: MODERN_DARK, font_heading: INTER, font_body: INTER,
  font_css_url: MODERN_PRESET.font_css_url, heading_case: 'none', radius_px: 8,
};
