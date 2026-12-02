/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./index.html", "./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        white: '#faf8f3',
        gray: {
          50: '#f7f4ee',
          100: '#f3efe6',
          200: '#e6e0d4',
          300: '#d4ccbe',
          400: '#8a8074',
          500: '#6e655b',
          600: '#5e564c',
          700: '#3f3830',
          800: '#2a241e',
          900: '#1f1a14',
          950: '#14110e',
        },
        blue: {
          50: '#e9e3d6',
          100: '#e3dccb',
          200: '#d4ccbe',
          500: '#1f1a14',
          600: '#3a332b',
          700: '#1f1a14',
          800: '#1f1a14',
          950: '#14110e',
        },
        green: {
          100: '#e4eee6',
          500: '#245c34',
          600: '#1c4a29',
          900: '#1c4a29',
        },
        red: {
          500: '#8c3a2f',
          600: '#8c3a2f',
          700: '#6e2c24',
          800: '#6e2c24',
        },
        yellow: {
          100: '#f7f4ee',
          500: '#8a5a12',
          700: '#6e4810',
        },
        purple: {
          500: '#5c5348',
        },
      },
      fontFamily: {
        sans: ['"Source Sans 3"', '"Segoe UI"', 'sans-serif'],
        serif: ['"Source Serif 4"', '"Palatino Linotype"', 'Palatino', 'Georgia', 'serif'],
      },
      borderRadius: {
        none: '0',
        sm: '2px',
        DEFAULT: '2px',
        md: '2px',
        lg: '2px',
        xl: '2px',
        '2xl': '2px',
        '3xl': '2px',
        full: '9999px',
      },
      boxShadow: {
        sm: 'none',
        DEFAULT: 'none',
        md: 'none',
        lg: 'none',
        xl: 'none',
        '2xl': 'none',
        inner: 'none',
      },
    },
  },
  plugins: [],
};
