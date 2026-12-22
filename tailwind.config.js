// The themes in src/styles.css use hsl and oklch, so opacity (bg-primary/10) is mixed in instead of set as a channel
const color = name => `color-mix(in srgb, var(${name}) calc(<alpha-value> * 100%), transparent)`;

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
        "accordion-down": { from: { height: 0 }, to: { height: "var(--radix-accordion-content-height)" } },
        "accordion-up": { from: { height: "var(--radix-accordion-content-height)" }, to: { height: 0 } },
        "sheet-in-right": { from: { transform: "translateX(100%)" }, to: { transform: "translateX(0)" } },
        "sheet-out-right": { from: { transform: "translateX(100%)" }, to: { transform: "translateX(100%)" } },
        "dialog-in": {
          from: { opacity: 0, transform: "translate(-50%, -48%) scale(0.96)" }, to: {
            opacity: 1, transform:
              "translate(-50%, -50%) scale(1)"
          }
        },
        "dialog-out": {
          from: { opacity: 1, transform: "translate(-50%, -50%) scale(1)" }, to: {
            opacity: 0, transform:
              "translate(-50%, -48%) scale(0.96)"
          }
        },
        "overlay-in": { from: { opacity: 0 }, to: { opacity: 0.8 } },
        "overlay-out": { from: { opacity: 0.8 }, to: { opacity: 0 } },
        "highlight-pulse": {
          '0%': { boxShadow: '0 0 0 0 color-mix(in srgb, var(--primary) 70%, transparent)' },
          '70%': { boxShadow: '0 0 0 10px color-mix(in srgb, var(--primary) 0%, transparent)' },
          '100%': { boxShadow: '0 0 0 0 color-mix(in srgb, var(--primary) 0%, transparent)' }
        },
        "glow": {
          "0%, 100%": { textShadow: "0 0 2px var(--primary), 0 0 5px color-mix(in srgb, var(--primary) 50%, transparent)" },
          "50%": { textShadow: "0 0 5px var(--primary), 0 0 10px color-mix(in srgb, var(--primary) 50%, transparent)" }
        },
        "border-glow": {
          "0%, 100%": { boxShadow: '0 0 3px var(--glow-color), inset 0 0 2px var(--glow-color)' },
          "50%": { boxShadow: '0 0 7px var(--glow-color), inset 0 0 3px var(--glow-color)' }
        },
        "info-pulse": {
          "50%": {
            transform: "scale(1.1)",
            opacity: 0.8
          }
        },
        "ripple-effect": {
          to: {
            transform: 'scale(4)',
            opacity: 0
          }
        },
        "aurora": {
          from: { backgroundPosition: "50% 50%, 50% 50%" },
          to: { backgroundPosition: "350% 50%, 350% 50%" },
        },
        "text-aurora": {
          from: { backgroundPosition: "0% 50%" },
          to: { backgroundPosition: "200% 50%" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "sheet-in-right": "sheet-in-right 0.3s cubic-bezier(0.82, 0.085, 0.395, 0.895)",
        "sheet-out-right": "sheet-out-right 0.3s cubic-bezier(0.82, 0.085, 0.395, 0.895)",
        "dialog-in": "dialog-in 0.2s ease-out",
        "dialog-out": "dialog-out 0.2s ease-out",
        "overlay-in": "overlay-in 0.2s ease-out",
        "overlay-out": "overlay-out 0.2s ease-out",
        "highlight-pulse": "highlight-pulse 2s infinite",
        "glow": "glow 3s ease-in-out infinite",
        "border-glow": "border-glow 3s ease-in-out infinite",
        "info-pulse": "info-pulse 2.5s cubic-bezier(0.4, 0, 0.6, 1) infinite",
        "ripple-effect": "ripple-effect 0.6s linear",
        "aurora": "aurora 60s linear infinite",
        "text-aurora": "text-aurora 5s linear infinite",
      },
    }
  }
};
