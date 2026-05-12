import { getCurrentUser } from "@/services/auth";
import { getMatchById, getMatchParticipants, joinMatch, leaveMatch, updateMatchStatus, type MatchRow } from "@/services/matches";
import { createReview } from "@/services/reviews";
import { supabase } from "@/utils/supabase";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert, FlatList, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";

type Participant = {
  user_id: string;
  role: string;
  profiles?: { full_name?: string; rating?: number; skill_level?: string } | { full_name?: string; rating?: number; skill_level?: string }[];
};

export default function MatchDetail() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [match, setMatch] = useState<MatchRow | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [myUserId, setMyUserId] = useState("");
  const [rating, setRating] = useState("5");
  const [feedback, setFeedback] = useState("");

  const load = useCallback(async () => {
    if (!id) return;
    const [user, matchResult, participantsResult] = await Promise.all([
      getCurrentUser(),
      getMatchById(id),
      getMatchParticipants(id),
    ]);
    setMyUserId(user?.id ?? "");
    setMatch((matchResult.data as MatchRow) ?? null);
    setParticipants((participantsResult.data as Participant[]) ?? []);
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const isHost = match?.host_user_id === myUserId;
  const amParticipant = participants.some((participant) => participant.user_id === myUserId);
  const onJoin = async () => {
    if (!id) return;
    const { error } = await joinMatch(id);
    if (error) {
      Alert.alert("Could not join", error.message);
      return;
    }
    load();
  };

  const onLeave = async () => {
    if (!id) return;
    const { error } = await leaveMatch(id);
    if (error) {
      Alert.alert("Could not leave", error.message);
      return;
    }
    load();
  };

  const onStatus = async (status: "cancelled" | "completed") => {
    if (!id) return;
    const { error } = await updateMatchStatus(id, status);
    if (error) {
      Alert.alert("Update failed", error.message);
      return;
    }
    load();
  };

  const openGroupChat = async () => {
    if (!id) return;
    const { data } = await supabase.from("chat_rooms").select("id, name").eq("match_id", id).eq("type", "group").maybeSingle();
    if (data?.id) {
      router.push({ pathname: "/chat/room/[id]", params: { id: data.id, name: data.name || "Match Chat" } });
      return;
    }
    Alert.alert("Chat not ready", "This match does not have a group chat yet.");
  };

  const submitReview = async (reviewedUserId: string) => {
    if (!id) return;
    const parsedRating = Math.max(1, Math.min(5, parseInt(rating, 10) || 5));
    const { error } = await createReview({ matchId: id, reviewedUserId, rating: parsedRating, feedback });
    if (error) {
      Alert.alert("Review failed", error.message);
      return;
    }
    setFeedback("");
    Alert.alert("Review saved", "Player feedback has been recorded.");
  };

  if (!match) {
    return <View style={styles.center}><Text>Loading match...</Text></View>;
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{match.sport} Match</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>{match.sport} at {match.location}</Text>
        <Text style={styles.meta}>{match.level || "Open level"} | {new Date(match.scheduled_at).toLocaleString()}</Text>
        <Text style={styles.meta}>{match.current_players}/{match.max_players} players | {match.status}</Text>
        <View style={styles.actionRow}>
          {!amParticipant && match.status === "open" ? (
            <TouchableOpacity style={styles.primaryBtn} onPress={onJoin}><Text style={styles.primaryText}>Join Match</Text></TouchableOpacity>
          ) : !isHost ? (
            <TouchableOpacity style={styles.secondaryBtn} onPress={onLeave}><Text style={styles.secondaryText}>Leave</Text></TouchableOpacity>
          ) : null}
          <TouchableOpacity style={styles.secondaryBtn} onPress={openGroupChat}><Text style={styles.secondaryText}>Group Chat</Text></TouchableOpacity>
        </View>
        {isHost && (
          <View style={styles.actionRow}>
            <TouchableOpacity style={styles.warningBtn} onPress={() => onStatus("completed")}><Text style={styles.primaryText}>Complete</Text></TouchableOpacity>
            <TouchableOpacity style={styles.dangerBtn} onPress={() => onStatus("cancelled")}><Text style={styles.primaryText}>Cancel</Text></TouchableOpacity>
          </View>
        )}
      </View>

      <Text style={styles.sectionTitle}>Participants</Text>
      <FlatList
        data={participants}
        keyExtractor={(item) => item.user_id}
        contentContainerStyle={{ paddingBottom: 120 }}
        renderItem={({ item }) => {
          const profile = Array.isArray(item.profiles) ? item.profiles[0] : item.profiles;
          return (
            <View style={styles.participant}>
              <View style={{ flex: 1 }}>
                <Text style={styles.participantName}>{profile?.full_name || "Player"} {item.role === "host" ? "(Host)" : ""}</Text>
                <Text style={styles.meta}>{profile?.skill_level || "Intermediate"} | {(profile?.rating ?? 4.5).toFixed(1)} rating</Text>
              </View>
              {match.status === "completed" && item.user_id !== myUserId ? (
                <TouchableOpacity style={styles.rateBtn} onPress={() => submitReview(item.user_id)}>
                  <Text style={styles.rateText}>Rate</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          );
        }}
        ListFooterComponent={
          match.status === "completed" ? (
            <View style={styles.reviewBox}>
              <Text style={styles.sectionTitle}>Feedback</Text>
              <TextInput style={styles.input} value={rating} onChangeText={setRating} keyboardType="number-pad" placeholder="Rating 1-5" />
              <TextInput style={[styles.input, styles.feedback]} value={feedback} onChangeText={setFeedback} placeholder="Optional feedback" multiline />
              <Text style={styles.hint}>Tap Rate beside a participant to submit this feedback.</Text>
            </View>
          ) : null
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8FAFC" },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  header: { backgroundColor: "#16A34A", padding: 16, flexDirection: "row", alignItems: "center" },
  headerTitle: { color: "#FFFFFF", marginLeft: 12, fontSize: 20, fontWeight: "800" },
  card: { backgroundColor: "#FFFFFF", margin: 16, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: "#E5E7EB" },
  title: { fontSize: 18, fontWeight: "800", color: "#0F172A" },
  meta: { color: "#64748B", marginTop: 5, fontSize: 13 },
  actionRow: { flexDirection: "row", gap: 10, marginTop: 14 },
  primaryBtn: { flex: 1, backgroundColor: "#16A34A", padding: 12, borderRadius: 12, alignItems: "center" },
  secondaryBtn: { flex: 1, backgroundColor: "#DCFCE7", padding: 12, borderRadius: 12, alignItems: "center" },
  warningBtn: { flex: 1, backgroundColor: "#2563EB", padding: 12, borderRadius: 12, alignItems: "center" },
  dangerBtn: { flex: 1, backgroundColor: "#DC2626", padding: 12, borderRadius: 12, alignItems: "center" },
  primaryText: { color: "#FFFFFF", fontWeight: "800" },
  secondaryText: { color: "#166534", fontWeight: "800" },
  sectionTitle: { marginHorizontal: 16, marginTop: 10, marginBottom: 8, fontSize: 16, fontWeight: "800", color: "#0F172A" },
  participant: { marginHorizontal: 16, marginBottom: 10, padding: 14, borderRadius: 14, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#E5E7EB", flexDirection: "row", alignItems: "center" },
  participantName: { fontWeight: "800", color: "#0F172A" },
  rateBtn: { backgroundColor: "#FEF3C7", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
  rateText: { color: "#92400E", fontWeight: "800" },
  reviewBox: { paddingTop: 8 },
  input: { marginHorizontal: 16, marginBottom: 10, backgroundColor: "#FFFFFF", borderRadius: 12, padding: 12, borderWidth: 1, borderColor: "#E5E7EB" },
  feedback: { minHeight: 72, textAlignVertical: "top" },
  hint: { marginHorizontal: 16, color: "#64748B", fontSize: 12 },
});
