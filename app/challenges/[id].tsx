import React, { useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  TouchableOpacity,
  Alert,
  TextInput,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import {
  Challenge,
  ChallengeParticipant,
  getChallengeById,
  getChallengeParticipants,
  joinChallenge,
  submitChallengeResult,
  completeChallenge,
} from "@/services/challenges";
import { supabase } from "@/utils/supabase";

export default function ChallengeDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();

  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [participants, setParticipants] = useState<ChallengeParticipant[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  // Submit states
  const [progressInput, setProgressInput] = useState("");
  const [resultInput, setResultInput] = useState("");
  const [feedbackInput, setFeedbackInput] = useState("");

  const loadData = useCallback(async () => {
    if (!id) return;
    try {
      const { data: { user } } = await supabase.auth.getUser();
      setCurrentUserId(user?.id || null);

      const [challengeData, participantsData] = await Promise.all([
        getChallengeById(id),
        getChallengeParticipants(id),
      ]);

      setChallenge(challengeData);
      setParticipants(participantsData);
      
      const myParticipation = participantsData.find(p => p.user_id === user?.id);
      if (myParticipation) {
        setProgressInput(myParticipation.progress || "");
        setResultInput(myParticipation.result || "");
        setFeedbackInput(myParticipation.feedback || "");
      }

    } catch (error) {
      console.error("Failed to load challenge details:", error);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const myParticipation = participants.find((p) => p.user_id === currentUserId);
  const isJoined = !!myParticipation;

  const handleJoin = async () => {
    if (!challenge) return;
    setActionLoading(true);
    const { success, error } = await joinChallenge(challenge.id, challenge.title);
    setActionLoading(false);

    if (success) {
      Alert.alert("Success", "You have joined the challenge!");
      loadData();
    } else {
      Alert.alert("Error", error || "Could not join challenge");
    }
  };

  const handleSubmitResult = async () => {
    if (!myParticipation || !challenge) return;
    if (!resultInput.trim()) {
      Alert.alert("Required", "Please enter your final result");
      return;
    }

    setActionLoading(true);
    const { success, error } = await submitChallengeResult(
      myParticipation.id,
      challenge.id,
      challenge.title,
      progressInput,
      resultInput,
      feedbackInput
    );
    setActionLoading(false);

    if (success) {
      Alert.alert("Success", "Result submitted successfully!");
      loadData();
    } else {
      Alert.alert("Error", error || "Could not submit result");
    }
  };

  const handleComplete = async () => {
     if (!myParticipation || !challenge) return;
     setActionLoading(true);
     const { success, error } = await completeChallenge(
        myParticipation.id,
        challenge.id,
        challenge.title
     );
     setActionLoading(false);

     if (success) {
      Alert.alert("Success", "Challenge marked as completed!");
      loadData();
    } else {
      Alert.alert("Error", error || "Could not complete challenge");
    }
  }

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#16A34A" />
      </View>
    );
  }

  if (!challenge) {
    return (
      <View style={styles.centerContainer}>
        <Text style={styles.errorText}>Challenge not found</Text>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.backLinkText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const getDifficultyColor = (diff: string) => {
    switch (diff) {
      case "easy": return "#10B981";
      case "medium": return "#F59E0B";
      case "hard": return "#EF4444";
      default: return "#64748B";
    }
  };

  const difficultyColor = getDifficultyColor(challenge.difficulty);

  // Leaderboard logic: just sort completed/submitted to the top
  const sortedParticipants = [...participants].sort((a, b) => {
    const statusWeight = { completed: 3, submitted: 2, joined: 1 };
    return statusWeight[b.status] - statusWeight[a.status];
  });

  return (
    <KeyboardAvoidingView 
      style={{ flex: 1 }} 
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView style={styles.container} bounces={false}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Challenge Details</Text>
          <View style={{ width: 24 }} />
        </View>

        <View style={styles.content}>
          <View style={styles.card}>
            <View style={styles.sportBadge}>
              <Ionicons name="trophy-outline" size={12} color="#16A34A" />
              <Text style={styles.sportText}>{challenge.sport}</Text>
            </View>
            
            <Text style={styles.title}>{challenge.title}</Text>
            
            <View style={styles.statsRow}>
              <View style={styles.statItem}>
                <Ionicons name="flame" size={16} color={difficultyColor} />
                <Text style={[styles.statText, { color: difficultyColor, textTransform: 'capitalize' }]}>
                  {challenge.difficulty}
                </Text>
              </View>
              <View style={styles.statItem}>
                <Ionicons name="star" size={16} color="#F59E0B" />
                <Text style={[styles.statText, { color: "#F59E0B" }]}>
                  {challenge.reward_points} pts
                </Text>
              </View>
              <View style={styles.statItem}>
                <Ionicons name="people" size={16} color="#6366F1" />
                <Text style={[styles.statText, { color: "#6366F1" }]}>
                  {participants.length} Joined
                </Text>
              </View>
            </View>

            <Text style={styles.sectionTitle}>Description</Text>
            <Text style={styles.description}>{challenge.description}</Text>

            <View style={styles.dateBox}>
              <Ionicons name="calendar-outline" size={20} color="#64748B" />
              <View>
                <Text style={styles.dateLabel}>Ends on</Text>
                <Text style={styles.dateValue}>
                  {new Date(challenge.end_date).toLocaleDateString(undefined, {
                    weekday: 'long',
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric'
                  })}
                </Text>
              </View>
            </View>
          </View>

          {/* Action Area */}
          <View style={styles.actionCard}>
            {!isJoined ? (
              <>
                <Text style={styles.actionTitle}>Ready to take the challenge?</Text>
                <Text style={styles.actionSubtitle}>Join now to start tracking your progress and earn points!</Text>
                <TouchableOpacity 
                  style={styles.primaryButton}
                  onPress={handleJoin}
                  disabled={actionLoading || challenge.status !== 'active'}
                >
                  {actionLoading ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.primaryButtonText}>
                      {challenge.status === 'active' ? 'Join Challenge' : 'Challenge Ended'}
                    </Text>
                  )}
                </TouchableOpacity>
              </>
            ) : myParticipation?.status === 'joined' ? (
              <>
                <Text style={styles.actionTitle}>Update Your Progress</Text>
                <Text style={styles.actionSubtitle}>Keep track of your current standing.</Text>
                
                <Text style={styles.inputLabel}>Progress Update (Optional)</Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="e.g. Completed 2/5 matches"
                  value={progressInput}
                  onChangeText={setProgressInput}
                />

                <Text style={styles.inputLabel}>Final Result</Text>
                <TextInput
                  style={[styles.textInput, styles.textArea]}
                  placeholder="Enter your final score, time, or result"
                  value={resultInput}
                  onChangeText={setResultInput}
                  multiline
                />

                <Text style={styles.inputLabel}>Feedback (Optional)</Text>
                <TextInput
                  style={[styles.textInput, styles.textArea]}
                  placeholder="How was the challenge?"
                  value={feedbackInput}
                  onChangeText={setFeedbackInput}
                  multiline
                />

                <TouchableOpacity 
                  style={styles.primaryButton}
                  onPress={handleSubmitResult}
                  disabled={actionLoading}
                >
                  {actionLoading ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.primaryButtonText}>Submit Result</Text>
                  )}
                </TouchableOpacity>
              </>
            ) : myParticipation?.status === 'submitted' ? (
              <>
                <View style={styles.successBadge}>
                  <Ionicons name="checkmark-circle" size={24} color="#16A34A" />
                  <Text style={styles.successBadgeText}>Result Submitted</Text>
                </View>
                <Text style={styles.actionSubtitle}>Your result is under review. If it was verified locally, you can mark it complete.</Text>
                
                <TouchableOpacity 
                  style={[styles.primaryButton, { marginTop: 16 }]}
                  onPress={handleComplete}
                  disabled={actionLoading}
                >
                   {actionLoading ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.primaryButtonText}>Mark as Completed</Text>
                  )}
                </TouchableOpacity>
              </>
            ) : (
              <View style={styles.successBadge}>
                <Ionicons name="trophy" size={24} color="#F59E0B" />
                <Text style={[styles.successBadgeText, { color: "#D97706" }]}>Challenge Completed!</Text>
              </View>
            )}
          </View>

          {/* Leaderboard / Participants */}
          {participants.length > 0 && (
            <View style={styles.leaderboardCard}>
              <Text style={styles.sectionTitle}>Participants Leaderboard</Text>
              {sortedParticipants.map((p, index) => (
                <View key={p.id} style={styles.participantRow}>
                  <Text style={styles.rankText}>#{index + 1}</Text>
                  <Image 
                    source={p.profiles?.avatar_url || "https://i.pravatar.cc/150"} 
                    style={styles.avatar} 
                  />
                  <View style={styles.participantInfo}>
                    <Text style={styles.participantName}>
                      {p.profiles?.full_name || "Unknown Player"}
                    </Text>
                    <Text style={styles.participantResult}>
                      {p.status === 'completed' ? 'Completed' : p.result || p.progress || 'Joined'}
                    </Text>
                  </View>
                  <View style={[
                    styles.statusDot, 
                    p.status === 'completed' ? { backgroundColor: '#16A34A' } :
                    p.status === 'submitted' ? { backgroundColor: '#F59E0B' } :
                    { backgroundColor: '#3B82F6' }
                  ]} />
                </View>
              ))}
            </View>
          )}

          <View style={{ height: 40 }} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  header: {
    backgroundColor: "#16A34A",
    paddingTop: 60,
    paddingBottom: 20,
    paddingHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  backButton: {
    padding: 4,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#FFFFFF",
  },
  content: {
    padding: 16,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  sportBadge: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F0FDF4",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    gap: 4,
    marginBottom: 12,
  },
  sportText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#16A34A",
  },
  title: {
    fontSize: 24,
    fontWeight: "800",
    color: "#0F172A",
    marginBottom: 16,
  },
  statsRow: {
    flexDirection: "row",
    gap: 16,
    marginBottom: 20,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    paddingBottom: 20,
  },
  statItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  statText: {
    fontSize: 14,
    fontWeight: "700",
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#0F172A",
    marginBottom: 10,
  },
  description: {
    fontSize: 15,
    color: "#475569",
    lineHeight: 22,
    marginBottom: 20,
  },
  dateBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    padding: 12,
    borderRadius: 12,
    gap: 12,
  },
  dateLabel: {
    fontSize: 12,
    color: "#64748B",
    marginBottom: 2,
  },
  dateValue: {
    fontSize: 14,
    fontWeight: "600",
    color: "#334155",
  },
  actionCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  actionTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#0F172A",
    marginBottom: 8,
  },
  actionSubtitle: {
    fontSize: 14,
    color: "#64748B",
    marginBottom: 20,
    lineHeight: 20,
  },
  primaryButton: {
    backgroundColor: "#16A34A",
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: "center",
  },
  primaryButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "#475569",
    marginBottom: 6,
  },
  textInput: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 8,
    padding: 12,
    fontSize: 15,
    color: "#0F172A",
    marginBottom: 16,
  },
  textArea: {
    minHeight: 80,
    textAlignVertical: "top",
  },
  successBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#DCFCE7",
    padding: 16,
    borderRadius: 12,
    gap: 8,
    marginBottom: 12,
  },
  successBadgeText: {
    fontSize: 16,
    fontWeight: "700",
    color: "#15803D",
  },
  leaderboardCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  participantRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  rankText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#94A3B8",
    width: 30,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    marginRight: 12,
  },
  participantInfo: {
    flex: 1,
  },
  participantName: {
    fontSize: 15,
    fontWeight: "600",
    color: "#0F172A",
    marginBottom: 2,
  },
  participantResult: {
    fontSize: 13,
    color: "#64748B",
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  centerContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
  },
  errorText: {
    fontSize: 18,
    color: "#475569",
    marginBottom: 16,
  },
  backLinkText: {
    color: "#16A34A",
    fontSize: 16,
    fontWeight: "600",
  },
});
