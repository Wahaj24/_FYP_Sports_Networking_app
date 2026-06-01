import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useState } from 'react';
import { Platform, useColorScheme } from 'react-native';
import { Spacing } from './spacing';
import { Shadows } from './shadows';
import { Typography } from './typography';

export const Colors = {
  light: {
    background: '#F8FAFC',
    surface: '#FFFFFF',
    card: '#FFFFFF',
    primary: '#16A34A',
    primaryDark: '#15803D',
    secondary: '#0EA5E9',
    accentPurple: '#9333EA',
    accentOrange: '#F97316',
    text: '#0F172A',
    mutedText: '#64748B',
    border: '#E2E8F0',
    softGreen: '#F0FDF4',
    success: '#16A34A',
    warning: '#EAB308',
    danger: '#EF4444',
    input: '#F1F5F9',
    placeholder: '#94A3B8',
    overlay: 'rgba(15, 23, 42, 0.4)',
    chip: '#F1F5F9',
    shadow: 'rgba(15, 23, 42, 0.05)',
  },
  dark: {
    background: '#0F172A',
    surface: '#1E293B',
    card: '#1E293B',
    primary: '#16A34A',
    primaryDark: '#22C55E',
    secondary: '#0EA5E9',
    accentPurple: '#9333EA',
    accentOrange: '#F97316',
    text: '#F8FAFC',
    mutedText: '#94A3B8',
    border: '#334155',
    softGreen: '#14532D',
    success: '#22C55E',
    warning: '#FACC15',
    danger: '#EF4444',
    input: '#1E293B',
    placeholder: '#64748B',
    overlay: 'rgba(0, 0, 0, 0.7)',
    chip: '#334155',
    shadow: 'rgba(0, 0, 0, 0.3)',
  },
};

export const Gradients = {
  light: {
    primary: ['#16A34A', '#15803D'],
    secondary: ['#0EA5E9', '#0284C7'],
    accent: ['#9333EA', '#7E22CE'],
    orange: ['#F97316', '#EA580C'],
    glass: ['rgba(255, 255, 255, 0.8)', 'rgba(255, 255, 255, 0.4)'],
    background: ['#F8FAFC', '#F1F5F9'],
  },
  dark: {
    primary: ['#16A34A', '#14532D'],
    secondary: ['#0EA5E9', '#0369A1'],
    accent: ['#9333EA', '#6B21A8'],
    orange: ['#F97316', '#C2410C'],
    glass: ['rgba(30, 41, 59, 0.8)', 'rgba(30, 41, 59, 0.4)'],
    background: ['#0F172A', '#020617'],
  },
} as const;

export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    serif: 'ui-serif',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    rounded: "'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Meiryo, 'MS PGothic', sans-serif",
    mono: "SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
  },
});

type ThemeMode = 'light' | 'dark' | 'system';

interface ThemeContextType {
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  isDark: boolean;
  theme: typeof Colors.light;
  spacing: typeof Spacing;
  shadows: typeof Shadows;
  typography: typeof Typography;
  gradients: typeof Gradients.light;
}

export const ThemeContext = createContext<ThemeContextType>({
  themeMode: 'system',
  setThemeMode: () => {},
  isDark: false,
  theme: Colors.light,
  spacing: Spacing,
  shadows: Shadows,
  typography: Typography,
  gradients: Gradients.light,
});

export const useTheme = () => useContext(ThemeContext);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [themeMode, setThemeModeState] = useState<ThemeMode>('system');

  useEffect(() => {
    const loadTheme = async () => {
      try {
        const savedTheme = await AsyncStorage.getItem('PLAYPAL_THEME_MODE');
        if (savedTheme === 'light' || savedTheme === 'dark' || savedTheme === 'system') {
          setThemeModeState(savedTheme);
        }
      } catch (error) {
        console.error('Error loading theme mode:', error);
      }
    };
    loadTheme();
  }, []);

  const setThemeMode = async (mode: ThemeMode) => {
    try {
      setThemeModeState(mode);
      await AsyncStorage.setItem('PLAYPAL_THEME_MODE', mode);
    } catch (error) {
      console.error('Error saving theme mode:', error);
    }
  };

  const isDark = themeMode === 'system' ? systemScheme === 'dark' : themeMode === 'dark';
  const theme = isDark ? Colors.dark : Colors.light;
  const gradients = (isDark ? Gradients.dark : Gradients.light) as any;

  return (
    <ThemeContext.Provider
      value={{
        themeMode,
        setThemeMode,
        isDark,
        theme,
        spacing: Spacing,
        shadows: Shadows,
        typography: Typography,
        gradients,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}
