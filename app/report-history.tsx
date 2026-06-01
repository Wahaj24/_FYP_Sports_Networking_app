import { useTheme } from "@/constants/theme";
import { getMyReports } from "@/services/safety";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, FlatList, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function ReportHistoryScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  
  const [reports, setReports] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const { data } = await getMyReports();
      if (data) setReports(data);
      setLoading(false);
    }
    load();
  }, []);

  const renderStatusBadge = (status: string) => {
    let bg = theme.chip;
    let color = theme.mutedText;
    let label = "Pending";

    if (status === "reviewed") {
      bg = isDark ? "rgba(245, 158, 11, 0.15)" : "#FEF9C3";
      color = isDark ? theme.warning : "#CA8A04";
      label = "Reviewed";
    } else if (status === "resolved") {
      bg = isDark ? "rgba(16, 185, 129, 0.15)" : "#DCFCE7";
      color = isDark ? theme.success : "#16A34A";
      label = "Resolved";
    } else if (status === "dismissed") {
      bg = isDark ? "rgba(239, 68, 68, 0.15)" : "#FEE2E2";
      color = isDark ? theme.danger : "#DC2626";
      label = "Dismissed";
    }

    return (
      <View style={[styles.badge, { backgroundColor: bg }]}>
        <Text style={[styles.badgeText, { color }]}>{label}</Text>
      </View>
    );
  };

  const renderItem = ({ item }: { item: any }) => {
    let targetText = "";
    if (item.report_type === "user") {
      targetText = `User: ${item.reported_user?.full_name || "Unknown User"}`;
    } else if (item.report_type === "match") {
      targetText = `Match: ${item.reported_match?.title || "Unknown Match"}`;
    } else {
      targetText = `Message ID: ${item.reported_message_id?.slice(0, 8) || "Unknown"}`;
    }

    const date = new Date(item.created_at).toLocaleDateString();

    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardType}>Reported {item.report_type}</Text>
          {renderStatusBadge(item.status)}
        </View>
        <Text style={styles.cardTarget}>{targetText}</Text>
        <Text style={styles.cardReason}><Text style={{fontWeight: "700"}}>Reason: </Text>{item.reason}</Text>
        {item.description ? (
          <Text style={styles.cardDesc} numberOfLines={2}>{`"${item.description}"`}</Text>
        ) : null}
        <Text style={styles.cardDate}>{date}</Text>
      </View>
    );
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Report History</Text>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.primary} />
        </View>
      ) : reports.length === 0 ? (
        <View style={styles.center}>
          <Ionicons name="shield-checkmark-outline" size={64} color={theme.border} />
          <Text style={styles.emptyTitle}>No Reports</Text>
          <Text style={styles.emptyDesc}>{"You haven't submitted any reports yet."}</Text>
        </View>
      ) : (
        <FlatList
          data={reports}
          keyExtractor={(i) => i.id}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        />
      )}
    </View>
  );
}

const getStyles = (theme: any, isDark: boolean) => StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: theme.card,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },
  backBtn: { padding: 4, marginRight: 8 },
  headerTitle: { fontSize: 20, fontWeight: "800", color: theme.text },
  listContent: { padding: 16, gap: 12, paddingBottom: 40 },
  card: {
    backgroundColor: theme.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.border,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 8,
  },
  cardType: {
    fontSize: 13,
    fontWeight: "700",
    color: theme.mutedText,
    textTransform: "uppercase",
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: "800",
    textTransform: "uppercase",
  },
  cardTarget: {
    fontSize: 16,
    fontWeight: "700",
    color: theme.text,
    marginBottom: 4,
  },
  cardReason: {
    fontSize: 14,
    color: theme.text,
    marginBottom: 4,
  },
  cardDesc: {
    fontSize: 13,
    color: theme.mutedText,
    fontStyle: "italic",
    marginBottom: 8,
  },
  cardDate: {
    fontSize: 12,
    color: theme.mutedText,
    marginTop: 8,
    textAlign: "right",
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: theme.text,
    marginTop: 16,
  },
  emptyDesc: {
    fontSize: 14,
    color: theme.mutedText,
    marginTop: 8,
  },
});
