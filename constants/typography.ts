import { TextStyle } from 'react-native';

export const Typography = {
  headingXL: {
    fontSize: 32,
    fontWeight: '700',
    lineHeight: 40,
    letterSpacing: -0.5,
  } as TextStyle,
  headingLG: {
    fontSize: 24,
    fontWeight: '700',
    lineHeight: 30,
    letterSpacing: -0.3,
  } as TextStyle,
  headingMD: {
    fontSize: 20,
    fontWeight: '600',
    lineHeight: 26,
    letterSpacing: -0.2,
  } as TextStyle,
  bodyLG: {
    fontSize: 16,
    fontWeight: '500',
    lineHeight: 22,
  } as TextStyle,
  bodyMD: {
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 20,
  } as TextStyle,
  caption: {
    fontSize: 12,
    fontWeight: '400',
    lineHeight: 16,
  } as TextStyle,
  chip: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 14,
  } as TextStyle,
  button: {
    fontSize: 16,
    fontWeight: '600',
    lineHeight: 20,
  } as TextStyle,
} as const;

export type TypographyType = typeof Typography;
export default Typography;
