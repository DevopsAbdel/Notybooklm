/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './entrypoints/**/*.{html,ts,tsx}',
    './components/**/*.{ts,tsx}',
    './lib/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        primary: '#7C3AED',
        'primary-hover': '#6D28D9',
        secondary: '#8B5CF6',
        fond: '#0F172A',
        surface: '#1E293B',
        bordure: '#334155',
        texte: '#F1F5F9',
        'texte-muted': '#94A3B8',
        succes: '#22C55E',
        erreur: '#EF4444',
        avertissement: '#F59E0B',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
      boxShadow: {
        violet: '0 0 0 1px rgba(139, 92, 246, 0.35), 0 12px 32px rgba(124, 58, 237, 0.18)',
      },
    },
  },
  plugins: [],
};
