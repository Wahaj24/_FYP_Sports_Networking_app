import { useTheme } from "@/constants/theme";
import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Switch, Text, TouchableOpacity, View } from "react-native";

interface SettingsRowProps {
  icon?: keyof typeof Ionicons.glyphMap;
  iconBg?: string;
  iconColor?: string;
  title: string;
  subtitle?: string;
  value?: string;
  isSwitch?: boolean;
  switchValue?: boolean;
  onSwitchChange?: (val: boolean) => void;
  onPress?: () => void;
  isLast?: boolean;
}

export default function SettingsRow({
  icon,
  iconBg,
  iconColor,
  title,
  subtitle,
  value,
  isSwitch,
  switchValue,
  onSwitchChange,
  onPress,
  isLast = false,
}: SettingsRowProps) {
  const { theme, isDark } = useTheme();
  const Container = onPress && !isSwitch ? TouchableOpacity : View;

  // Set standard default background & icon colors from theme if not specified
  const computedIconBg = iconBg || (isDark ? theme.softGreen : "#F1F5F9");
  const computedIconColor = iconColor || (isDark ? theme.primary : "#64748B");

  return (
    <Container
      style={[
        styles.container,
        { backgroundColor: theme.card },
        !isLast && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.border }
      ]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      {icon && (
        <View style={[styles.iconContainer, { backgroundColor: computedIconBg }]}>
          <Ionicons name={icon} size={18} color={computedIconColor} />
        </View>
      )}

      <View style={styles.textContainer}>
        <Text style={[styles.title, { color: theme.text }]}>{title}</Text>
        {subtitle && <Text style={[styles.subtitle, { color: theme.mutedText }]}>{subtitle}</Text>}
      </View>

      <View style={styles.rightContainer}>
        {value && <Text style={[styles.valueText, { color: theme.mutedText }]}>{value}</Text>}
        {isSwitch ? (
          <Switch
            value={switchValue}
            onValueChange={onSwitchChange}
            trackColor={{ false: theme.border, true: theme.primary }}
            thumbColor={isDark ? theme.softGreen : "#FFFFFF"}
          />
        ) : (
          onPress && <Ionicons name="chevron-forward" size={20} color={theme.mutedText} />
        )}
      </View>
    </Container>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  iconContainer: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  textContainer: {
    flex: 1,
    justifyContent: "center",
  },
  title: {
    fontSize: 16,
    fontWeight: "500",
  },
  subtitle: {
    fontSize: 13,
    marginTop: 2,
  },
  rightContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginLeft: 8,
  },
  valueText: {
    fontSize: 15,
    marginRight: 8,
  },
});
