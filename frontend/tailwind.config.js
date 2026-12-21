/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        foret:      '#14532D',
        vert:       '#1E7A3C',
        'vert-clair': '#E8F3EA',
        om:         '#FF7900',
        soleil:     '#F5A623',
        fond:       '#F4F7F4',
        ligne:      '#E1E8E1',
        ink:        '#1F2937',
        muted:      '#5B6672',
      },
      fontFamily: {
        sans: ['"Segoe UI"', 'system-ui', '-apple-system', 'sans-serif'],
      },
      maxWidth: { wrap: '1080px' },
    },
  },
  plugins: [],
};
