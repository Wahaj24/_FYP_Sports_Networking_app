import { useTheme } from "@/constants/theme";
import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

interface DangerZoneProps {
  onLogout: () => void;
  onDelete: () => void;
}

export default function DangerZone({ onLogout, onDelete }: DangerZoneProps) {
  const { theme, isDark } = useTheme();
  
  const computedCardBorder = isDark ? "rgba(239, 68, 68, 0.2)" : "#FECACA";
  const computedRowBg = isDark ? "rgba(239, 68, 68, 0.05)" : "#FEF2F2";

  return (
    <View style={styles.container}>
      <Text style={styles.title}>DANGER ZONE</Text>
      <View style={[styles.card, { borderColor: computedCardBorder, backgroundColor: theme.card }]}>
        <TouchableOpacity 
          style={[styles.row, { backgroundColor: computedRowBg, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: computedCardBorder }]} 
          onPress={onLogout} 
          activeOpacity={0.7}
        >
          <Ionicons name="log-out-outline" size={20} color={theme.danger} />
          <Text style={[styles.logoutText, { color: theme.danger }]}>Log Out</Text>
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={[styles.row, { backgroundColor: computedRowBg }]} 
          onPress={onDelete} 
          activeOpacity={0.7}
        >
          <Ionicons name="trash-outline" size={20} color={theme.danger} />
          <Text style={[styles.deleteText, { color: theme.danger }]}>Delete Account</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginHorizontal: 16,
    marginBottom: 40,
  },
  title: {
    fontSize: 13,
    fontWeight: "700",
    color: "#DC2626",
    marginLeft: 8,
    marginBottom: 8,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 16,
    paddingHorizontal: 16,
  },
  logoutText: {
    fontSize: 16,
    fontWeight: "600",
    marginLeft: 12,
  },
  deleteText: {
    fontSize: 16,
    fontWeight: "600",
    marginLeft: 12,
  },
});
