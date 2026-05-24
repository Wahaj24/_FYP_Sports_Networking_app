import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useState } from 'react';
import { Platform, useColorScheme } from 'react-native';

export const Colors = {
  light: {
    background: '#F4F7F5',
    surface: '#FFFFFF',
    card: '#FFFFFF',
    primary: '#00A86B',
    primaryDark: '#064E3B',
    text: '#111827',
    mutedText: '#6B7280',
    border: '#E5E7EB',
    softGreen: '#E8F8EF',
    success: '#16A34A',
    warning: '#FACC15',
    danger: '#EF4444',
    input: '#FFFFFF',
    placeholder: '#9CA3AF',
    overlay: 'rgba(0, 0, 0, 0.4)',
    chip: '#EBF2EE',
    shadow: 'rgba(0, 0, 0, 0.05)',
  },
  dark: {
    background: '#07130F',
    surface: '#0D1F18',
    card: '#10231B',
    primary: '#22C55E',
    primaryDark: '#86EFAC',
    text: '#F9FAFB',
    mutedText: '#9CA3AF',
    border: '#1F3A2E',
    softGreen: '#123D2A',
    success: '#22C55E',
    warning: '#FACC15',
    danger: '#F87171',
    input: '#10231B',
    placeholder: '#6B7280',
    overlay: 'rgba(0, 0, 0, 0.7)',
    chip: '#1F3A2E',
    shadow: 'rgba(0, 0, 0, 0.3)',
  },
};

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
}

export const ThemeContext = createContext<ThemeContextType>({
  themeMode: 'system',
  setThemeMode: () => {},
  isDark: false,
  theme: Colors.light,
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

  return (
    <ThemeContext.Provider value={{ themeMode, setThemeMode, isDark, theme }}>
      {children}
    </ThemeContext.Provider>
  );
}
