import plugin from 'tailwindcss/plugin';

/**
 * "Ghibli Meadow & Mint Breeze" design tokens for Lớp Nhân Sinh (v6).
 *
 * Inspired by Studio Ghibli watercolor landscapes:
 * - Sunlit celadon-meadow air & crisp cloud-ivory cards in Light Mode
 * - Serene starry pine-river night in Dark Mode (gentle for 5:00 AM Zoom sessions)
 * - Lush Meadow Leaf Green (`emerald`) for Ban Học Tập
 * - Refreshing Sky-Mint Aquamarine (`teal` & `sky`) for Ban Thể Chất
 * - Radiant Phoenix Sunlight (`amber`) echoing the class's Golden Phoenix emblem
 */

const SHADES = ['50', '100', '200', '300', '400', '500', '600', '700', '800', '900', '950'];

const PALETTES = {
  // Neutral scale -> celadon mist & deep botanical pine ink in light mode; starry forest-mint in dark mode
  slate: {
    light: ['#F3F9F6', '#E6F2EC', '#CFE3D9', '#B0CEC0', '#82A697', '#5B7E70', '#436457', '#2F4D42', '#203830', '#142720', '#0B1713'],
    dark: ['#172B27', '#1E3631', '#2B4B44', '#3D645B', '#658E84', '#92B7AE', '#C0DBD4', '#DDF0EB', '#EFF9F6', '#F8FDFB', '#FFFFFF'],
  },
  // Ban Học Tập accent -> Ghibli Sunlit Leaf Green (Totoro Meadow)
  emerald: {
    light: ['#EAF8F0', '#CEEFE0', '#A1DEC1', '#6EC89F', '#45AE81', '#2E9469', '#237A56', '#1B6144', '#154D36', '#103C2A', '#082318'],
    dark: ['#132B21', '#18382B', '#214E3C', '#2D6A51', '#429B77', '#37B07F', '#2B8F66', '#7CE5B5', '#A5F0CD', '#CCF8E3', '#E9FCF3'],
  },
  // Ban Thể Chất accent -> Ghibli Mint-Blue / Aquamarine River Breeze
  teal: {
    light: ['#E8F8F8', '#C9F0F0', '#97E1E2', '#5ECACA', '#34B0B3', '#1F959B', '#177B82', '#126268', '#0F4E53', '#0D3E42', '#062629'],
    dark: ['#12292B', '#163538', '#1E4B4F', '#29666C', '#3F9CA3', '#328B92', '#25747A', '#7FDBE0', '#A6E8EC', '#CBF3F5', '#E8FAFB'],
  },
  // Phoenix Sunlight Gold -> Warm Ghibli Golden Hour
  amber: {
    light: ['#FFF9EB', '#FDEFC8', '#F9DC97', '#F5C45E', '#EEA832', '#DF8E14', '#C9750B', '#A65B08', '#87480B', '#6F3B0E', '#401E04'],
    dark: ['#2A2113', '#342917', '#4B3A1D', '#6C5223', '#C28B2C', '#AA741C', '#9A6717', '#EAC067', '#F2D089', '#F7E1B0', '#FCF1D6'],
  },
  // Ghibli Summer Sky Cerulean
  sky: {
    light: ['#EBF6FD', '#D1ECFA', '#A4D9F5', '#6CBEEC', '#3FA0DC', '#2585C4', '#1C6CA4', '#175785', '#15476C', '#143B59', '#0C2539'],
    dark: ['#132431', '#172E3F', '#1F425A', '#2A5C7D', '#4B93C2', '#3A80AE', '#2E6E98', '#8BCAEF', '#B0DCF6', '#D1ECFA', '#EAF6FD'],
  },
  // Soft Camellia Rose (gentle alerts)
  rose: {
    light: ['#FDF2F4', '#FCE3E8', '#F7C6D0', '#EE9DAD', '#E16C83', '#CE4762', '#B5344E', '#96293F', '#7C2336', '#682130', '#3C0E19'],
    dark: ['#2A161C', '#341A21', '#4B232E', '#6C2F3E', '#C3556D', '#A9435A', '#99384F', '#F1A3B4', '#F6BECB', '#FAD6DE', '#FDEBEE'],
  },
  // Warm Persimmon Orange
  orange: {
    light: ['#FEF5EE', '#FCE7D5', '#F8CDA8', '#F2AC72', '#EA8841', '#DC6C20', '#C15516', '#A04314', '#813717', '#692F16', '#39150A'],
    dark: ['#2A1C14', '#332218', '#4A301F', '#6B4327', '#C77538', '#B0602A', '#A05524', '#F2B183', '#F6C7A4', '#F9DCC6', '#FCEEE3'],
  },
  // Twilight Wisteria Indigo (Group 4 accent)
  indigo: {
    light: ['#F2F4FC', '#E3E7F9', '#C7CFF2', '#A0ACE6', '#7785D5', '#5B68C1', '#4753AA', '#3A448B', '#313971', '#2B325D', '#1A1E39'],
    dark: ['#1A1D30', '#20233A', '#2B3154', '#3A4273', '#6D77CA', '#5963B3', '#4D56A3', '#ADB5F2', '#C4CAF6', '#DBdffA', '#ECEEFC'],
  },
};

// Semantic surfaces
const SEMANTIC = {
  canvas: { light: '#EEF7F3', dark: '#0C1816' }, // sunlit mint-meadow morning / starry pine night
  surface: { light: '#FCFEFD', dark: '#132421' }, // cloud-white paper cards / moonlit forest cards
  ink: { light: '#244239', dark: '#355B51' }, // botanical deep pine neutral (white text on top)
};

function hexToChannels(hex) {
  const value = parseInt(hex.replace('#', ''), 16);
  return `${(value >> 16) & 255} ${(value >> 8) & 255} ${value & 255}`;
}

function buildColorTokens() {
  const colors = {};
  for (const name of Object.keys(PALETTES)) {
    colors[name] = {};
    for (const shade of SHADES) {
      colors[name][shade] = `rgb(var(--c-${name}-${shade}) / <alpha-value>)`;
    }
  }
  for (const name of Object.keys(SEMANTIC)) {
    colors[name] = `rgb(var(--c-${name}) / <alpha-value>)`;
  }
  return colors;
}

function buildCssVariables(mode) {
  const vars = {};
  for (const [name, palette] of Object.entries(PALETTES)) {
    palette[mode].forEach((hex, index) => {
      vars[`--c-${name}-${SHADES[index]}`] = hexToChannels(hex);
    });
  }
  for (const [name, values] of Object.entries(SEMANTIC)) {
    vars[`--c-${name}`] = hexToChannels(values[mode]);
  }
  return vars;
}

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: buildColorTokens(),
      fontFamily: {
        sans: ['"Be Vietnam Pro"', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
      },
      // Botanical soft depth for cards & modals
      boxShadow: {
        soft: '0 6px 22px -6px rgb(20 60 45 / 0.07), 0 1px 3px 0 rgb(20 60 45 / 0.04)',
        elevated: '0 24px 52px -14px rgb(12 36 28 / 0.22), 0 0 0 1px rgb(20 60 45 / 0.06)',
      },
      // Organic, friendly Ghibli corner radii
      borderRadius: {
        lg: '0.575rem',
        xl: '0.775rem',
        '2xl': '1.05rem',
        '3xl': '1.35rem',
      },
      // Balanced weight hierarchy for Vietnamese diacritics
      fontWeight: {
        bold: '600',
        extrabold: '700',
      },
    },
  },
  plugins: [
    plugin(({ addBase }) => {
      addBase({
        ':root': buildCssVariables('light'),
        '.dark': buildCssVariables('dark'),
      });
    }),
  ],
};
