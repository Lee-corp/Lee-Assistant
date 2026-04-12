/** @type {import('tailwindcss').Config} */
module.exports = {
  mode: "jit",
  darkMode: "class",
  content: [
    "./src/**/*.{js,jsx,ts,tsx}",
    "./public/index.html",
  ],
  theme: {
    extend: {
      colors: {
        "purple-primary": "#A855F6",
        "purple-secondary": "#8B5CF6",
        "purple-dark": "#6B21A8",
        "purple-light": "#D8B4FE",
        "purple-subtle": "#EDE9FE",
        
        "indigo-primary": "#6366F1",
        "indigo-secondary": "#4F46E5",
        "indigo-dark": "#312E81",
        "indigo-light": "#A5B4FC",
        "indigo-subtle": "#E0E7FF",
        
        "pink-primary": "#EC4899",
        "pink-accent": "#DB2777",
        
        "dark-bg": "#0F0F23",
        "dark-bg-secondary": "#1A1A2E",
        "card-bg": "rgba(26, 26, 46, 0.8)",
        "card-bg-hover": "rgba(30, 30, 50, 0.9)",
        "glass-bg": "rgba(255, 255, 255, 0.05)",
        "glass-border": "rgba(255, 255, 255, 0.1)",
        
        "text-primary": "#FFFFFF",
        "text-secondary": "#E5E7EB",
        "text-muted": "#9CA3AF",
        "text-subtle": "#6B7280",
        
        "border-color": "rgba(255, 255, 255, 0.1)",
        "border-hover": "rgba(255, 255, 255, 0.2)",
        
        black: "#12121F",
        white: "#ffffff",
        
        "brand-indigo": "#4F46E5",
        "brand-emerald": "#059669",
        "brand-rose": "#F43F5E",
        "brand-gray": "#9CA3AF",
        "brand-gray-light": "#F9FAFB",
        
        // Semantic Aliases
        "danger": "#F43F5E", // brand-rose
        "success": "#059669", // brand-emerald
        "info": "#4F46E5", // brand-indigo
      },
      fontFamily: {
        sans: ['Outfit', 'Inter', 'sans-serif'],
      },
      fontSize: {
        'micro': '10px',
      },
      animation: {
        'pulse-purple': 'pulse-purple 2s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'fade-in': 'fade-in 0.5s ease-out',
        'slide-up': 'slide-up 0.3s ease-out',
        'glow': 'glow 2s ease-in-out infinite',
        'float': 'float 6s ease-in-out infinite',
        'bounce': 'bounce 1s infinite',
        'spin-slow': 'spin 3s linear infinite',
        'vocal-wave': 'vocal-wave 1s ease-in-out infinite',
      },
      keyframes: {
        'pulse-purple': {
          '0%, 100%': { backgroundColor: 'rgba(168, 85, 246, 0.1)' },
          '50%': { backgroundColor: 'rgba(168, 85, 246, 0.3)' },
        },
        'vocal-wave': {
          '0%, 100%': { transform: 'scaleY(0.4)', opacity: '0.5' },
          '50%': { transform: 'scaleY(1)', opacity: '1' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'slide-up': {
          '0%': { transform: 'translateY(10px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
        'glow': {
          '0%, 100%': { boxShadow: '0 0 20px rgba(168, 85, 247, 0.3)' },
          '50%': { boxShadow: '0 0 30px rgba(168, 85, 247, 0.5)' },
        },
        'float': {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-20px)' },
        },
      },
      boxShadow: {
        'card': '0 4px 6px -1px rgba(0, 0, 0, 0.3), 0 2px 4px -1px rgba(0, 0, 0, 0.2)',
        'card-hover': '0 10px 25px -3px rgba(0, 0, 0, 0.4), 0 4px 6px -2px rgba(0, 0, 0, 0.2)',
        'modern': '0 20px 50px rgba(0, 0, 0, 0.5)',
        'glass': '0 8px 32px 0 rgba(31, 38, 135, 0.37)',
        'glow-purple': '0 0 30px rgba(168, 85, 247, 0.4)',
        'glow-indigo': '0 0 30px rgba(99, 102, 241, 0.4)',
        'glow-subtle': '0 0 15px rgba(168, 85, 247, 0.2)',
        'inner-glow': 'inset 0 0 20px rgba(168, 85, 247, 0.1)',
        'message': '0 4px 12px rgba(0, 0, 0, 0.3)',
        'button': '0 2px 8px rgba(0, 0, 0, 0.2)',
        'button-hover': '0 4px 12px rgba(0, 0, 0, 0.3)',
        'brand-glow': '0 0 15px rgba(79, 70, 229, 0.4)',
        'brand-rose-glow': '0 0 15px rgba(244, 63, 94, 0.4)',
      },
      backgroundImage: {
        'gradient-radial': 'radial-gradient(var(--tw-gradient-stops))',
        'gradient-purple': 'linear-gradient(135deg, #a855f7 0%, #7c3aed 100%)',
        'gradient-purple-subtle': 'linear-gradient(135deg, rgba(168, 85, 247, 0.15) 0%, rgba(124, 58, 237, 0.15) 100%)',
        'gradient-indigo': 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)',
        'gradient-indigo-subtle': 'linear-gradient(135deg, rgba(99, 102, 241, 0.15) 0%, rgba(79, 70, 229, 0.15) 100%)',
        'gradient-dark': 'linear-gradient(180deg, #0F0F23 0%, #1A1A2E 100%)',
        'gradient-message': 'linear-gradient(135deg, rgba(168, 85, 247, 0.08) 0%, rgba(124, 58, 237, 0.08) 100%)',
        'gradient-glass': 'linear-gradient(135deg, rgba(255, 255, 255, 0.05) 0%, rgba(255, 255, 255, 0.02) 100%)',
        'gradient-mesh': 'conic-gradient(from 180deg at 50% 50%, #2a2a4a 0deg, #3a3a5a 120deg, #2a2a4a 240deg)',
      },
      borderRadius: {
        'xl': '1rem',
        '2xl': '1.25rem',
        '3xl': '1.5rem',
        'message': '1.25rem',
        'button': '0.75rem',
        'input': '1.5rem',
      },
      backdropBlur: {
        xs: '2px',
        sm: '4px',
        md: '8px',
        lg: '16px',
        xl: '32px',
      },
      screens: {
        'big': '801px',
      },
      typography: (theme) => ({
        DEFAULT: {
          css: {
            color: theme('colors.gray.800'),
            a: {
              color: theme('colors.indigo.600'),
              '&:hover': {
                color: theme('colors.indigo.500'),
              },
            },
            h1: {
              color: theme('colors.gray.900'),
              marginTop: '1.5em',
              marginBottom: '0.5em',
            },
            h2: {
              color: theme('colors.gray.900'),
              marginTop: '1.5em',
              marginBottom: '0.5em',
            },
            h3: {
              color: theme('colors.gray.900'),
              marginTop: '1.5em',
              marginBottom: '0.5em',
            },
            h4: {
              color: theme('colors.gray.900'),
              marginTop: '1.5em',
              marginBottom: '0.5em',
            },
            p: {
              color: theme('colors.gray.700'),
              marginTop: '1em',
              marginBottom: '1em',
            },
            li: {
              color: theme('colors.gray.700'),
            },
            strong: {
              color: theme('colors.gray.900'),
            },
            blockquote: {
              color: theme('colors.gray.400'),
              borderLeftColor: theme('colors.purple.600'),
            },
            code: {
              color: theme('colors.purple.300'),
              backgroundColor: theme('colors.indigo.950'),
              padding: '0.25rem',
              borderRadius: '0.25rem',
            },
            pre: {
              backgroundColor: theme('colors.indigo.950'),
              color: theme('colors.gray.300'),
              overflowX: 'auto',
              maxWidth: '100%',
              borderRadius: '0.75rem',
            },
            hr: {
              borderColor: theme('colors.indigo.700'),
            },
            table: {
              fontSize: '0.875rem',
              tbody: {
                tr: {
                  borderBottomColor: theme('colors.indigo.800'),
                },
              },
              thead: {
                color: theme('colors.white'),
                borderBottomColor: theme('colors.indigo.700'),
              },
            },
          },
        },
      }),
    },
  },
  plugins: [require("@tailwindcss/typography")],
};
