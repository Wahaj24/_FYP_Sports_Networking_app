import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

interface DangerZoneProps {
  onLogout: () => void;
  onDelete: () => void;
}

export default function DangerZone({ onLogout, onDelete }: DangerZoneProps) {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>DANGER ZONE</Text>
      <View style={styles.card}>
        <TouchableOpacity style={[styles.row, styles.borderBottom]} onPress={onLogout} activeOpacity={0.7}>
          <Ionicons name="log-out-outline" size={20} color="#DC2626" />
          <Text style={styles.logoutText}>Log Out</Text>
        </TouchableOpacity>
        
        <TouchableOpacity style={styles.row} onPress={onDelete} activeOpacity={0.7}>
          <Ionicons name="trash-outline" size={20} color="#DC2626" />
          <Text style={styles.deleteText}>Delete Account</Text>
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
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#FECACA",
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 16,
    paddingHorizontal: 16,
    backgroundColor: "#FEF2F2",
  },
  borderBottom: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#FECACA",
  },
  logoutText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#DC2626",
    marginLeft: 12,
  },
  deleteText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#DC2626",
    marginLeft: 12,
  },
});
