import { ensureCurrentProfileRecord, isProfileComplete, type AuthProfileRecord } from "@/services/profiles";
import { supabase } from "@/utils/supabase";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Session, User } from "@supabase/supabase-js";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";

type AuthContextValue = {
  isReady: boolean;
  session: Session | null;
  user: User | null;
  profile: AuthProfileRecord | null;
  recoveryMode: boolean;
  isSetupSkipped: boolean;
  refreshAuthState: () => Promise<void>;
  setRecoveryMode: (value: boolean) => void;
  getDefaultRoute: () => "/" | "/profile-setup" | "/(tabs)/home";
  skipProfileSetup: () => Promise<void>;
  completeProfileSetup: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: PropsWithChildren) {
  const [isReady, setIsReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<AuthProfileRecord | null>(null);
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [isSetupSkipped, setIsSetupSkipped] = useState(false);

  const skipProfileSetup = useCallback(async () => {
    try {
      await AsyncStorage.setItem("profile_setup_skipped", "true");
      setIsSetupSkipped(true);
    } catch (e) {
      if (typeof __DEV__ !== "undefined" && __DEV__) {
        console.error("[AuthProvider] Failed to save skip preference:", e);
      }
    }
  }, []);

  const completeProfileSetup = useCallback(async () => {
    try {
      await AsyncStorage.removeItem("profile_setup_skipped");
      setIsSetupSkipped(false);
    } catch (e) {
      if (typeof __DEV__ !== "undefined" && __DEV__) {
        console.error("[AuthProvider] Failed to clear skip preference:", e);
      }
    }
  }, []);

  const refreshAuthState = useCallback(async () => {
    setIsReady(false);
    const {
      data: { session: currentSession },
    } = await supabase.auth.getSession();

    setSession(currentSession ?? null);
    setUser(currentSession?.user ?? null);

    if (!currentSession?.user) {
      setProfile(null);
      setIsSetupSkipped(false);
      setIsReady(true);
      return;
    }

    try {
      const skipped = await AsyncStorage.getItem("profile_setup_skipped");
      setIsSetupSkipped(skipped === "true");
    } catch (e) {
      if (typeof __DEV__ !== "undefined" && __DEV__) {
        console.warn("[AuthProvider] Error reading profile_setup_skipped:", e);
      }
      setIsSetupSkipped(false);
    }

    const ensured = await ensureCurrentProfileRecord<AuthProfileRecord>();
    if (ensured.data) {
      setProfile(ensured.data);
      if (isProfileComplete(ensured.data)) {
        await completeProfileSetup();
      }
    } else {
      setProfile(null);
    }

    setIsReady(true);
  }, [completeProfileSetup]);

  useEffect(() => {
    void refreshAuthState();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession ?? null);
      setUser(nextSession?.user ?? null);

      if (event === "SIGNED_OUT") {
        setProfile(null);
        setRecoveryMode(false);
        setIsSetupSkipped(false);
        void AsyncStorage.removeItem("profile_setup_skipped");
        setIsReady(true);
        return;
      }

      if (event === "PASSWORD_RECOVERY") {
        setRecoveryMode(true);
      }

      if (!nextSession?.user) {
        setProfile(null);
        setIsReady(true);
        return;
      }

      setIsReady(false);
      void (async () => {
        try {
          const skipped = await AsyncStorage.getItem("profile_setup_skipped");
          setIsSetupSkipped(skipped === "true");
        } catch {
          setIsSetupSkipped(false);
        }
        const ensured = await ensureCurrentProfileRecord<AuthProfileRecord>();
        setProfile(ensured.data ?? null);
        if (ensured.data && isProfileComplete(ensured.data)) {
          await completeProfileSetup();
        }
        setIsReady(true);
      })();
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [refreshAuthState, completeProfileSetup]);

  const value = useMemo<AuthContextValue>(
    () => ({
      isReady,
      session,
      user,
      profile,
      recoveryMode,
      isSetupSkipped,
      refreshAuthState,
      setRecoveryMode,
      skipProfileSetup,
      completeProfileSetup,
      getDefaultRoute: () => {
        if (!session?.user) {
          return "/";
        }

        const role = profile?.role?.toLowerCase();
        if (role === "vendor") {
          return "/vendor/dashboard";
        }

        if (isProfileComplete(profile) || isSetupSkipped) {
          return "/(tabs)/home";
        }

        return "/profile-setup";
      },
    }),
    [isReady, profile, recoveryMode, isSetupSkipped, refreshAuthState, session, user, skipProfileSetup, completeProfileSetup]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }

  return context;
}

