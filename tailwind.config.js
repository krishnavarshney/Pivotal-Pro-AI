import animate from 'tailwindcss-animate';

// The themes in src/styles.css use hsl and oklch, so opacity (bg-primary/10) is mixed in instead of set as a channel
const color = name => `color-mix(in srgb, var(${name}) calc(<alpha-value> * 100%), transparent)`;

// text-primary, border-primary and the like must be seen on the page. bg-primary keeps the chosen color as it is.
const drawn = { primary: { DEFAULT: color('--primary-text') } };

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './index.tsx', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-sans)', 'sans-serif'],
        display: ['var(--font-display)', 'sans-serif'],
        mono: ['var(--font-mono)', 'monospace'],
      },
      colors: {
        border: color('--border'),
        input: color('--input'),
        ring: color('--ring'),
        background: color('--background'),
        foreground: color('--foreground'),
        primary: {
          DEFAULT: color('--primary'),
          foreground: color('--primary-foreground'),
        },
        secondary: {
          DEFAULT: color('--secondary'),
          foreground: color('--secondary-foreground'),
        },
        destructive: {
          DEFAULT: color('--destructive'),
          foreground: color('--destructive-foreground'),
        },
        muted: {
          DEFAULT: color('--muted'),
          foreground: color('--muted-foreground'),
        },
        accent: {
          DEFAULT: color('--accent'),
          foreground: color('--accent-foreground'),
        },
        popover: {
          DEFAULT: color('--popover'),
          foreground: color('--popover-foreground'),
        },
        card: {
          DEFAULT: color('--card'),
          foreground: color('--card-foreground'),
        },
      },
      // For a filled shape without words on it, such as a bar or a dot: bg-primary-mark
      backgroundColor: { 'primary-mark': color('--primary-text') },
      textColor: drawn,
      borderColor: drawn,
      ringColor: drawn,
      fill: drawn,
      stroke: drawn,
      borderRadius: {
        xl: `calc(var(--radius) + 4px)`,
        lg: `var(--radius)`,
        md: `calc(var(--radius) - 4px)`,
        sm: `calc(var(--radius) - 8px)`,
      },
      accentColor: {
        primary: color('--primary'),
      },
      boxShadow: {
        sm: 'var(--shadow-sm)',
        md: 'var(--shadow-md)',
        lg: 'var(--shadow-lg)',
        xl: 'var(--shadow-xl)',
      },
      keyframes: {
        "collapsible-down": { from: { height: '0' }, to: { height: 'var(--radix-collapsible-content-height)' } },
        "collapsible-up": { from: { height: 'var(--radix-collapsible-content-height)' }, to: { height: '0' } },
        "highlight-pulse": {
          '0%': { boxShadow: '0 0 0 0 color-mix(in srgb, var(--primary) 70%, transparent)' },
          '70%': { boxShadow: '0 0 0 10px color-mix(in srgb, var(--primary) 0%, transparent)' },
          '100%': { boxShadow: '0 0 0 0 color-mix(in srgb, var(--primary) 0%, transparent)' }
        },
      },
      animation: {
        "collapsible-down": "collapsible-down 0.2s ease-out",
        "collapsible-up": "collapsible-up 0.2s ease-out",
        "highlight-pulse": "highlight-pulse 2s infinite",
      },
    }
  },
  // Buttons that wait for a mouse must stay visible where there is none
  plugins: [animate, ({ addVariant }) => addVariant('no-hover', '@media (hover: none)')],
};
