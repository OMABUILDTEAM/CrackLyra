"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { ApiError, getMe, isApiError, type MeResponse } from "@/lib/api";
import { env, isSupabaseConfigured } from "@/lib/env";
import { getSupabaseClient } from "@/lib/auth/supabase";
import { readStoredDevToken, writeStoredDevToken } from "@/lib/auth/token-store";

export type AuthStatus =
  | "loading"
  | "unauthenticated"
  | "authenticated"
  | "profile_missing"
  | "error";

export type AuthSource = "supabase" | "dev_token" | null;

interface AuthContextValue {
  status: AuthStatus;
  source: AuthSource;
  token: string | null;
  user: MeResponse | null;
  error: ApiError | Error | null;
  supabaseReady: boolean;
  devTokenAllowed: boolean;
  signInWithPassword: (email: string, password: string) => Promise<MeResponse>;
  signUpWithPassword: (
    email: string,
    password: string,
    fullName: string
  ) => Promise<{ needsEmailConfirmation: boolean; profile: MeResponse | null }>;
  signInWithDevToken: (rawToken: string) => Promise<MeResponse>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [source, setSource] = useState<AuthSource>(null);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<MeResponse | null>(null);
  const [error, setError] = useState<ApiError | Error | null>(null);

  const loadProfileForToken = useCallback(
    async (accessToken: string, tokenSource: AuthSource): Promise<MeResponse | null> => {
      try {
        const profile = await getMe(accessToken);
        setToken(accessToken);
        setSource(tokenSource);
        setUser(profile);
        setError(null);
        setStatus("authenticated");
        return profile;
      } catch (err) {
        if (isApiError(err) && err.code === "profile_missing") {
          setToken(accessToken);
          setSource(tokenSource);
          setUser(null);
          setError(err);
          setStatus("profile_missing");
          return null;
        }
        if (isApiError(err) && err.status === 401) {
          if (tokenSource === "dev_token") {
            writeStoredDevToken(null);
          }
          setToken(null);
          setSource(null);
          setUser(null);
          setError(err);
          setStatus("unauthenticated");
          return null;
        }
        setToken(accessToken);
        setSource(tokenSource);
        setUser(null);
        setError(err instanceof Error ? err : new Error("Failed to verify session"));
        setStatus("error");
        return null;
      }
    },
    []
  );

  const bootstrap = useCallback(async () => {
    setStatus("loading");
    setError(null);

    const supabase = getSupabaseClient();
    if (supabase) {
      const { data } = await supabase.auth.getSession();
      const accessToken = data.session?.access_token;
      if (accessToken) {
        await loadProfileForToken(accessToken, "supabase");
        return;
      }
    }

    if (env.allowDevToken) {
      const devToken = readStoredDevToken();
      if (devToken) {
        await loadProfileForToken(devToken, "dev_token");
        return;
      }
    }

    setToken(null);
    setSource(null);
    setUser(null);
    setStatus("unauthenticated");
  }, [loadProfileForToken]);

  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      const supabase = getSupabaseClient();
      if (supabase) {
        const { data } = await supabase.auth.getSession();
        const accessToken = data.session?.access_token;
        if (accessToken) {
          if (!cancelled) {
            await loadProfileForToken(accessToken, "supabase");
          }
          return;
        }
      }

      if (env.allowDevToken) {
        const devToken = readStoredDevToken();
        if (devToken) {
          if (!cancelled) {
            await loadProfileForToken(devToken, "dev_token");
          }
          return;
        }
      }

      if (!cancelled) {
        setToken(null);
        setSource(null);
        setUser(null);
        setStatus("unauthenticated");
      }
    };

    void init();

    const supabase = getSupabaseClient();
    if (!supabase) {
      return () => {
        cancelled = true;
      };
    }

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        if (readStoredDevToken() && env.allowDevToken) {
          return;
        }
        setToken(null);
        setSource(null);
        setUser(null);
        setError(null);
        setStatus("unauthenticated");
        return;
      }
      if (
        (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") &&
        session?.access_token
      ) {
        void loadProfileForToken(session.access_token, "supabase");
      }
    });

    return () => {
      cancelled = true;
      listener.subscription.unsubscribe();
    };
  }, [loadProfileForToken]);

  const signInWithPassword = useCallback(
    async (email: string, password: string): Promise<MeResponse> => {
      const supabase = getSupabaseClient();
      if (!supabase) {
        throw new Error(
          "Supabase Auth is not configured in this environment. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY or use a local dev token."
        );
      }

      const { data, error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (authError || !data.session?.access_token) {
        throw new Error(authError?.message || "Invalid email or password.");
      }

      writeStoredDevToken(null);
      const profile = await getMe(data.session.access_token);
      setToken(data.session.access_token);
      setSource("supabase");
      setUser(profile);
      setError(null);
      setStatus("authenticated");
      return profile;
    },
    []
  );

  const signUpWithPassword = useCallback(
    async (email: string, password: string, fullName: string) => {
      const supabase = getSupabaseClient();
      if (!supabase) {
        throw new Error(
          "Supabase Auth is not configured in this environment. Configure Supabase keys to enable registration."
        );
      }

      const { data, error: authError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            full_name: fullName.trim(),
          },
        },
      });

      if (authError) {
        throw new Error(authError.message);
      }

      const accessToken = data.session?.access_token;
      if (!accessToken) {
        return { needsEmailConfirmation: true, profile: null };
      }

      writeStoredDevToken(null);
      const profile = await loadProfileForToken(accessToken, "supabase");
      return { needsEmailConfirmation: false, profile };
    },
    [loadProfileForToken]
  );

  const signInWithDevToken = useCallback(
    async (rawToken: string): Promise<MeResponse> => {
      if (!env.allowDevToken) {
        throw new Error("Local dev token sign-in is disabled in this environment.");
      }
      const trimmed = rawToken.trim().replace(/^Bearer\s+/i, "");
      if (!trimmed) {
        throw new Error("Paste a valid JWT access token first.");
      }
      const profile = await getMe(trimmed);
      writeStoredDevToken(trimmed);
      setToken(trimmed);
      setSource("dev_token");
      setUser(profile);
      setError(null);
      setStatus("authenticated");
      return profile;
    },
    []
  );

  const signOut = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    writeStoredDevToken(null);
    setToken(null);
    setSource(null);
    setUser(null);
    setError(null);
    setStatus("unauthenticated");
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!token || !source) {
      await bootstrap();
      return;
    }
    await loadProfileForToken(token, source);
  }, [bootstrap, loadProfileForToken, source, token]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      source,
      token,
      user,
      error,
      supabaseReady: isSupabaseConfigured,
      devTokenAllowed: env.allowDevToken,
      signInWithPassword,
      signUpWithPassword,
      signInWithDevToken,
      signOut,
      refreshProfile,
    }),
    [
      error,
      refreshProfile,
      signInWithDevToken,
      signInWithPassword,
      signOut,
      signUpWithPassword,
      source,
      status,
      token,
      user,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside <AuthProvider>.");
  }
  return context;
}
