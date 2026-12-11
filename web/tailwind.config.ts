import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: ['class'],
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './lib/**/*.{ts,tsx}',
    './hooks/**/*.{ts,tsx}',
  ],
  theme: {
    container: {
      center: true,
      padding: '1.25rem',
      screens: {
        '2xl': '1400px',
      },
    },
    extend: {
      colors: {
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))',
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))',
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))',
        },
        muted: {
          DEFAULT: 'hsl(var(--muted))',
          foreground: 'hsl(var(--muted-foreground))',
        },
        accent: {
          DEFAULT: 'hsl(var(--accent))',
          foreground: 'hsl(var(--accent-foreground))',
        },
        popover: {
          DEFAULT: 'hsl(var(--popover))',
          foreground: 'hsl(var(--popover-foreground))',
        },
        card: {
          DEFAULT: 'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))',
        },
        ink: {
          DEFAULT: '#0C1B2A',
          soft: '#18324A',
          muted: '#54687A',
        },
        route: {
          DEFAULT: '#1457FF',
          dark: '#0B3BB5',
          soft: '#E6ECFF',
        },
        signal: {
          DEFAULT: '#F0642D',
          dark: '#B8421A',
          soft: '#FEEDE6',
        },
        fog: {
          DEFAULT: '#F4F7F5',
          deep: '#E7EDE9',
        },
        delivery: {
          DEFAULT: '#17855B',
          dark: '#0E6443',
          soft: '#E4F4EC',
        },
      },
      fontFamily: {
        sans: [
          'var(--font-barlow)',
          'Barlow',
          '"Helvetica Neue"',
          'Arial',
          'sans-serif',
        ],
        display: [
          'var(--font-barlow)',
          'Barlow',
          '"Helvetica Neue"',
          'Arial',
          'sans-serif',
        ],
        mono: [
          'var(--font-plex-mono)',
          '"IBM Plex Mono"',
          'Consolas',
          '"Courier New"',
          'monospace',
        ],
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 1px)',
        sm: 'calc(var(--radius) - 2px)',
      },
      boxShadow: {
        desk: '0 1px 0 hsl(var(--foreground) / 0.03), 0 18px 40px -32px hsl(var(--foreground) / 0.45)',
        lift: '0 2px 0 hsl(var(--foreground) / 0.04), 0 24px 60px -36px hsl(var(--foreground) / 0.5)',
        stamp: 'inset 0 0 0 1px hsl(var(--foreground) / 0.06)',
      },
      backgroundImage: {
        'route-grid':
          'linear-gradient(to right, rgba(12,27,42,0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(12,27,42,0.05) 1px, transparent 1px)',
        'ink-grid':
          'linear-gradient(to right, rgba(244,247,245,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(244,247,245,0.06) 1px, transparent 1px)',
      },
      backgroundSize: {
        grid: '32px 32px',
      },
      keyframes: {
        'route-draw': {
          from: { strokeDashoffset: '1200' },
          to: { strokeDashoffset: '0' },
        },
        'road-dash': {
          from: { strokeDashoffset: '0' },
          to: { strokeDashoffset: '-80' },
        },
        'wheel-spin': {
          to: { transform: 'rotate(360deg)' },
        },
        'parcel-settle': {
          '0%': { transform: 'translateY(-48px)', opacity: '0' },
          '55%': { transform: 'translateY(5px)', opacity: '1' },
          '78%': { transform: 'translateY(-2px)' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
        'stamp-in': {
          '0%': { transform: 'scale(1.8) rotate(-18deg)', opacity: '0' },
          '55%': { opacity: '1' },
          '100%': { transform: 'scale(1) rotate(-8deg)', opacity: '1' },
        },
        'fade-up': {
          from: { opacity: '0', transform: 'translateY(10px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        'signal-pulse': {
          '0%, 100%': { opacity: '1', transform: 'scale(1)' },
          '50%': { opacity: '0.35', transform: 'scale(0.75)' },
        },
        'scan-slide': {
          from: { transform: 'translateX(-10%)' },
          to: { transform: 'translateX(110%)' },
        },
      },
      animation: {
        'route-draw': 'route-draw 1.8s ease-out forwards',
        'road-dash': 'road-dash 2.4s linear infinite',
        'wheel-spin': 'wheel-spin 1.1s linear infinite',
        'parcel-settle': 'parcel-settle 900ms cubic-bezier(0.22, 1, 0.36, 1) both',
        'stamp-in': 'stamp-in 700ms cubic-bezier(0.22, 1, 0.36, 1) 650ms both',
        'fade-up': 'fade-up 500ms ease-out both',
        'signal-pulse': 'signal-pulse 2.4s ease-in-out infinite',
        'scan-slide': 'scan-slide 3.2s linear infinite',
      },
    },
  },
  plugins: [],
};

export default config;
