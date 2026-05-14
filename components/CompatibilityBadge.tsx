import { StyleSheet, Text, View } from "react-native";

function getBadgeColor(score: number) {
  if (score >= 75) return "#16A34A";
  if (score >= 50) return "#F59E0B";
  return "#64748B";
}

export default function CompatibilityBadge({
  score,
  label,
}: {
  score: number;
  label?: string;
}) {
  const color = getBadgeColor(score);
  return (
    <View style={[styles.badge, { borderColor: color, backgroundColor: `${color}1A` }]}>
      <Text style={[styles.badgeText, { color }]}>{score}%</Text>
      {label ? <Text style={styles.label}>{label}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 16,
    borderWidth: 1,
  },
  badgeText: {
    fontSize: 14,
    fontWeight: "800",
  },
  label: {
    fontSize: 11,
    color: "#475569",
  },
});
