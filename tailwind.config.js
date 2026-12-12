/** Tailwind theme is a thin map onto the CSS variables in src/styles/tokens.css. */
const v = (n) => `var(--${n})`
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: ['selector', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        bg: v('bg'), surface: v('surface'), surface2: v('surface-2'), line: v('border'), 'line-strong': v('border-strong'),
        ink: v('text'), muted: v('text-muted'), accent: v('accent'), 'accent-soft': v('accent-soft'), 'on-accent': v('on-accent'),
        success: v('success'), 'success-soft': v('success-soft'), warning: v('warning'), 'warning-soft': v('warning-soft'),
        danger: v('danger'), 'danger-soft': v('danger-soft'), info: v('info'), 'info-soft': v('info-soft'),
        sim: v('simulated'), 'sim-soft': v('simulated-soft'), shade: v('shutdown-shade'),
      },
      fontFamily: { sans: v('font-sans') },
      fontSize: { xs: v('text-xs'), sm: v('text-sm'), base: v('text-md'), lg: v('text-lg'), xl: v('text-xl'), '2xl': v('text-2xl') },
      spacing: { 1: v('space-1'), 2: v('space-2'), 3: v('space-3'), 4: v('space-4'), 6: v('space-6'), 8: v('space-8'), 12: v('space-12'),
        'ctl-sm': v('control-sm'), 'ctl-md': v('control-md'), 'ctl-lg': v('control-lg'), side: v('sidebar-w') },
      maxWidth: { content: v('content-max') },
      borderRadius: { sm: v('radius-sm'), md: v('radius-md') },
      boxShadow: { 1: v('elev-1'), 2: v('elev-2'), 3: v('elev-3') },
      transitionDuration: { DEFAULT: v('motion') },
      transitionTimingFunction: { DEFAULT: v('ease') },
    },
  },
}
