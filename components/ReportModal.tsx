import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  TouchableWithoutFeedback,
  Keyboard,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { ReportReason } from '@/services/safety';
import { useTheme } from '@/constants/theme';

type ReportModalProps = {
  visible: boolean;
  onClose: () => void;
  onSubmit: (reason: ReportReason, description: string) => Promise<void>;
};

const REASONS: ReportReason[] = [
  'Harassment or abuse',
  'Fake profile',
  'Spam',
  'Inappropriate content',
  'No-show / misconduct',
  'Other',
];

export default function ReportModal({ visible, onClose, onSubmit }: ReportModalProps) {
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  const [selectedReason, setSelectedReason] = useState<ReportReason | null>(null);
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    if (!selectedReason) return;
    setLoading(true);
    try {
      await onSubmit(selectedReason, description);
      // Reset state on successful submit
      setSelectedReason(null);
      setDescription('');
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setSelectedReason(null);
    setDescription('');
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
        <View style={styles.overlay}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.keyboardView}
          >
            <View style={styles.card}>
              <View style={styles.header}>
                <Text style={styles.title}>Submit Report</Text>
                <TouchableOpacity onPress={handleClose} disabled={loading} style={styles.closeBtn}>
                  <Ionicons name="close" size={24} color={theme.mutedText} />
                </TouchableOpacity>
              </View>

              <Text style={styles.subtitle}>
                Why are you reporting this? Your report is anonymous.
              </Text>

              <View style={styles.reasonList}>
                {REASONS.map((reason) => (
                  <TouchableOpacity
                    key={reason}
                    style={[
                      styles.reasonOption,
                      selectedReason === reason && styles.reasonOptionSelected,
                    ]}
                    onPress={() => setSelectedReason(reason)}
                    disabled={loading}
                  >
                    <View style={[styles.radio, selectedReason === reason && styles.radioSelected]}>
                      {selectedReason === reason && <View style={styles.radioInner} />}
                    </View>
                    <Text
                      style={[
                        styles.reasonText,
                        selectedReason === reason && styles.reasonTextSelected,
                      ]}
                    >
                      {reason}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.inputLabel}>Additional Details (Optional)</Text>
              <TextInput
                style={styles.textInput}
                placeholder="Provide more context..."
                placeholderTextColor={theme.placeholder}
                multiline
                maxLength={500}
                value={description}
                onChangeText={setDescription}
                editable={!loading}
              />

              <View style={styles.actionRow}>
                <TouchableOpacity
                  style={styles.cancelBtn}
                  onPress={handleClose}
                  disabled={loading}
                >
                  <Text style={styles.cancelBtnText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.submitBtn, (!selectedReason || loading) && styles.submitBtnDisabled]}
                  onPress={handleSubmit}
                  disabled={!selectedReason || loading}
                >
                  {loading ? (
                    <ActivityIndicator color={isDark ? theme.background : "#FFFFFF"} size="small" />
                  ) : (
                    <Text style={styles.submitBtnText}>Submit Report</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </KeyboardAvoidingView>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
}

const getStyles = (theme: any, isDark: boolean) => StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: theme.overlay || 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'flex-end',
  },
  keyboardView: {
    width: '100%',
  },
  card: {
    backgroundColor: theme.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: Platform.OS === 'ios' ? 40 : 24,
    maxHeight: '90%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: theme.text,
  },
  closeBtn: {
    padding: 4,
  },
  subtitle: {
    fontSize: 14,
    color: theme.mutedText,
    marginTop: 8,
    marginBottom: 20,
  },
  reasonList: {
    marginBottom: 20,
    gap: 12,
  },
  reasonOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: theme.background,
  },
  reasonOptionSelected: {
    borderColor: theme.primary,
    backgroundColor: isDark ? 'rgba(22, 163, 74, 0.15)' : '#F0FDF4',
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: theme.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  radioSelected: {
    borderColor: theme.primary,
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: theme.primary,
  },
  reasonText: {
    fontSize: 15,
    color: theme.text,
    fontWeight: '500',
  },
  reasonTextSelected: {
    color: theme.primary,
    fontWeight: '700',
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: theme.text,
    marginBottom: 8,
  },
  textInput: {
    backgroundColor: theme.input || theme.background,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 12,
    padding: 16,
    fontSize: 15,
    color: theme.text,
    height: 100,
    textAlignVertical: 'top',
    marginBottom: 24,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 12,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 16,
    borderRadius: 12,
    backgroundColor: theme.chip,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: 16,
    fontWeight: '700',
    color: theme.text,
  },
  submitBtn: {
    flex: 1,
    paddingVertical: 16,
    borderRadius: 12,
    backgroundColor: theme.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtnDisabled: {
    backgroundColor: isDark ? 'rgba(220, 38, 38, 0.3)' : '#FCA5A5',
  },
  submitBtnText: {
    fontSize: 16,
    fontWeight: '700',
    color: isDark ? theme.background : '#FFFFFF',
  },
});
