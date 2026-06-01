import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  Pressable,
  ViewStyle,
  TextStyle,
  TextInputProps,
  Platform,
} from 'react-native';
import { useTheme } from '@/constants/theme';
import { Ionicons } from '@expo/vector-icons';

export interface CustomInputProps extends TextInputProps {
  error?: string;
  leftIcon?: keyof typeof Ionicons.glyphMap;
  rightIcon?: keyof typeof Ionicons.glyphMap;
  onRightIconPress?: () => void;
  containerStyle?: ViewStyle;
  inputStyle?: TextStyle;
  label?: string;
}

export const CustomInput = React.forwardRef<TextInput, CustomInputProps>(
  (
    {
      error,
      leftIcon,
      rightIcon,
      onRightIconPress,
      containerStyle,
      inputStyle,
      label,
      secureTextEntry,
      editable = true,
      placeholderTextColor,
      ...rest
    },
    ref
  ) => {
    const { theme, spacing, typography } = useTheme();
    const [isFocused, setIsFocused] = useState(false);
    const [isPasswordVisible, setIsPasswordVisible] = useState(false);

    const inputRef = React.useRef<TextInput>(null);

    React.useImperativeHandle(ref, () => inputRef.current as TextInput);

    const showPasswordToggle = secureTextEntry !== undefined;
    const isSecure = secureTextEntry && !isPasswordVisible;

    const getBorderColor = () => {
      if (error) return theme.danger;
      if (isFocused) return theme.primary;
      return theme.border;
    };

    const getBackgroundColor = () => {
      if (!editable) return theme.border;
      return theme.card;
    };

    return (
      <View style={[styles.outerContainer, { marginBottom: spacing.md }, containerStyle]}>
        {label && (
          <Text
            style={[
              typography.caption,
              styles.label,
              { color: error ? theme.danger : theme.text, marginBottom: spacing.xs },
            ]}
          >
            {label}
          </Text>
        )}

        <Pressable
          onPress={() => {
            if (editable) {
              inputRef.current?.focus();
            }
          }}
          style={[
            styles.inputContainer,
            {
              borderColor: getBorderColor(),
              backgroundColor: getBackgroundColor(),
              borderRadius: 14,
              paddingHorizontal: spacing.sm + 4,
            },
            isFocused && {
              shadowColor: theme.primary,
              shadowOffset: { width: 0, height: 2 },
              shadowOpacity: 0.08,
              shadowRadius: 6,
              elevation: 1,
            },
          ]}
        >
          {leftIcon && (
            <Ionicons
              name={leftIcon}
              size={20}
              color={isFocused ? theme.primary : theme.mutedText}
              style={{ marginRight: spacing.sm }}
            />
          )}

          <TextInput
            ref={inputRef}
            secureTextEntry={isSecure}
            editable={editable}
            onFocus={(e) => {
              setIsFocused(true);
              if (rest.onFocus) rest.onFocus(e);
            }}
            onBlur={(e) => {
              setIsFocused(false);
              if (rest.onBlur) rest.onBlur(e);
            }}
            placeholderTextColor={placeholderTextColor || theme.placeholder}
            style={[
              typography.bodyMD,
              styles.textInput,
              { color: theme.text },
              inputStyle,
            ]}
            {...rest}
          />

          {showPasswordToggle ? (
            <Pressable
              onPress={() => setIsPasswordVisible(!isPasswordVisible)}
              style={styles.rightIconPressable}
            >
              <Ionicons
                name={isPasswordVisible ? 'eye-off-outline' : 'eye-outline'}
                size={20}
                color={theme.mutedText}
              />
            </Pressable>
          ) : rightIcon ? (
            <Pressable
              disabled={!onRightIconPress}
              onPress={onRightIconPress}
              style={styles.rightIconPressable}
            >
              <Ionicons name={rightIcon} size={20} color={theme.mutedText} />
            </Pressable>
          ) : null}
        </Pressable>

        {error ? (
          <Text style={[typography.caption, styles.errorText, { color: theme.danger, marginTop: spacing.xs }]}>
            {error}
          </Text>
        ) : null}
      </View>
    );
  }
);

CustomInput.displayName = 'CustomInput';

export interface SearchBarProps {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  onClear?: () => void;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  keyboardType?: 'default' | 'email-address' | 'numeric' | 'phone-pad';
  containerStyle?: ViewStyle;
}

export function SearchBar({
  value,
  onChangeText,
  placeholder = 'Search...',
  onClear,
  autoCapitalize = 'none',
  keyboardType = 'default',
  containerStyle,
}: SearchBarProps) {
  const { theme, spacing, typography } = useTheme();
  const [isFocused, setIsFocused] = useState(false);

  const handleClear = () => {
    onChangeText('');
    if (onClear) onClear();
  };

  return (
    <View
      style={[
        styles.searchContainer,
        {
          borderColor: isFocused ? theme.primary : theme.border,
          backgroundColor: theme.card,
          borderRadius: 16,
          paddingHorizontal: spacing.sm + 4,
        },
        containerStyle,
      ]}
    >
      <Ionicons name="search-outline" size={18} color={isFocused ? theme.primary : theme.mutedText} style={{ marginRight: spacing.xs }} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={theme.placeholder}
        autoCapitalize={autoCapitalize}
        keyboardType={keyboardType}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        style={[
          typography.bodyMD,
          styles.textInput,
          { color: theme.text },
        ]}
      />
      {value.length > 0 && (
        <Pressable onPress={handleClear} style={styles.clearPressable}>
          <Ionicons name="close-circle" size={18} color={theme.placeholder} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  outerContainer: {
    width: '100%',
  },
  label: {
    fontWeight: '600',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 52,
    borderWidth: 1.5,
  },
  textInput: {
    flex: 1,
    height: '100%',
    paddingVertical: Platform.OS === 'ios' ? 12 : 8,
  },
  rightIconPressable: {
    padding: 8,
    marginRight: -4,
  },
  errorText: {
    fontWeight: '500',
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 48,
    borderWidth: 1.5,
    width: '100%',
  },
  clearPressable: {
    padding: 6,
    marginRight: -2,
  },
});
