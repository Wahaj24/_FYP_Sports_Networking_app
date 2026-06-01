import { Platform } from 'react-native';

export const Shadows = {
  soft: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    ...Platform.select({
      android: {
        elevation: 2,
      },
    }),
  },
  elevated: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    ...Platform.select({
      android: {
        elevation: 4,
      },
    }),
  },
  floating: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 20,
    ...Platform.select({
      android: {
        elevation: 8,
      },
    }),
  },
  modal: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.16,
    shadowRadius: 24,
    ...Platform.select({
      android: {
        elevation: 16,
      },
    }),
  },
} as const;

export type ShadowsType = typeof Shadows;
export default Shadows;
