import type { Config } from 'tailwindcss';
import animate from 'tailwindcss-animate';

// Every colour comes from a CSS variable in src/index.css, so the whole
// liquid-glass theme can be retuned in one place.
const token = (name: string) => `hsl(var(--${name}) / <alpha-value>)`;

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        border: token('border'),
        ring: token('ring'),
        background: token('background'),
        foreground: token('foreground'),
        muted: { DEFAULT: token('muted'), foreground: token('muted-foreground') },
        primary: { DEFAULT: token('primary'), foreground: token('primary-foreground'), glow: token('primary-glow') },
        accent: { DEFAULT: token('accent'), glow: token('accent-glow') },
        glass: { DEFAULT: token('glass-primary'), secondary: token('glass-secondary'), border: token('glass-border') },
        success: token('success'),
        warning: token('warning'),
        danger: token('danger'),
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 4px)',
        sm: 'calc(var(--radius) - 8px)',
      },
      boxShadow: {
        glass: 'var(--shadow-glass)',
        glow: 'var(--shadow-glow)',
        soft: 'var(--shadow-soft)',
      },
      backgroundImage: {
        'gradient-primary': 'linear-gradient(135deg, hsl(var(--primary)), hsl(var(--accent)))',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [animate],
} satisfies Config;
