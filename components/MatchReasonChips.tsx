import { StyleSheet, Text, View } from "react-native";

export default function MatchReasonChips({
  reasons,
}: {
  reasons: string[];
}) {
  if (!reasons?.length) return null;

  return (
    <View style={styles.row}>
      {reasons.map((reason) => (
        <View key={reason} style={styles.chip}>
          <Text style={styles.chipText}>{reason}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 10,
  },
  chip: {
    backgroundColor: "#ECFDF5",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
  },
  chipText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#166534",
  },
});
