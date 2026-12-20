/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{ts,tsx}', './src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        primary: '#10B981',
        primaryDark: '#047857',
        primarySoft: '#DDF7EB',
        accent: '#C3F36B',
        canvas: '#F6F8F7',
        surface: '#FFFFFF',
        ink: '#102019',
        muted: '#607069',
        line: '#E1E8E4',
        midnight: '#080D0B',
        nightSurface: '#121A16',
        nightInk: '#F5F8F6',
        gold: '#D4AF67',
        protein: '#538BFF',
        carbs: '#F59E42',
        fat: '#A78BFA',
        water: '#38BDF8',
      },
      borderRadius: {
        card: '20px',
        feature: '24px',
      },
      fontFamily: {
        heading: ['Manrope_700Bold'],
        body: ['Inter_400Regular'],
      },
    },
  },
  plugins: [],
};
