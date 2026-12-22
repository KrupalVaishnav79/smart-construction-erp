import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import type { User } from "@erp/shared";
import {
  getApiBaseUrl,
  mobileRequest,
  setApiBaseUrl,
  setAuthToken,
} from "../services/apiClient";

export function LoginScreen({ onLoggedIn }: { onLoggedIn: (user: User) => void }) {
  const [apiUrl, setApiUrl] = useState("http://10.0.2.2:4000");
  const [email, setEmail] = useState("engineer@constructionerp.in");
  const [password, setPassword] = useState("Construction@2026");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    getApiBaseUrl().then(setApiUrl);
  }, []);

  async function handleLogin() {
    setError("");
    setLoading(true);
    try {
      await setApiBaseUrl(apiUrl);
      const res = await mobileRequest<{ token: string; user: User }>(
        "/api/auth/login",
        {
          method: "POST",
          body: JSON.stringify({ email, password }),
        },
      );
      await setAuthToken(res.token);
      onLoggedIn(res.user);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Login failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.badge}>FIELD SITE APP</Text>
        <Text style={styles.title}>Smart Construction ERP</Text>
        <Text style={styles.sub}>
          GPS Attendance · DPR · Labour · Measurements · Challan Upload
        </Text>

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Text style={styles.label}>Server URL</Text>
        <TextInput
          style={styles.input}
          value={apiUrl}
          onChangeText={setApiUrl}
          autoCapitalize="none"
        />

        <Text style={styles.label}>Staff Email</Text>
        <TextInput
          style={styles.input}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
        />

        <Text style={styles.label}>Password</Text>
        <TextInput
          style={styles.input}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
        />

        <TouchableOpacity
          style={styles.primaryBtn}
          onPress={handleLogin}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#0f172a" />
          ) : (
            <Text style={styles.primaryBtnText}>Sign In to Site App</Text>
          )}
        </TouchableOpacity>

        <View style={styles.quickRow}>
          <TouchableOpacity
            style={styles.quickChip}
            onPress={() => setEmail("engineer@constructionerp.in")}
          >
            <Text style={styles.quickText}>Site Engineer</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.quickChip}
            onPress={() => setEmail("supervisor@constructionerp.in")}
          >
            <Text style={styles.quickText}>Supervisor</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#0f172a",
    justifyContent: "center",
    padding: 20,
  },
  card: {
    backgroundColor: "#1e293b",
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: "#334155",
  },
  badge: {
    color: "#f59e0b",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
  },
  title: {
    color: "#ffffff",
    fontSize: 22,
    fontWeight: "800",
    marginTop: 4,
  },
  sub: {
    color: "#94a3b8",
    fontSize: 12,
    marginTop: 4,
    marginBottom: 16,
  },
  error: {
    backgroundColor: "#450a0a",
    color: "#fca5a5",
    padding: 10,
    borderRadius: 8,
    marginBottom: 12,
    fontSize: 12,
  },
  label: {
    color: "#cbd5e1",
    fontSize: 12,
    fontWeight: "600",
    marginBottom: 4,
    marginTop: 8,
  },
  input: {
    backgroundColor: "#0f172a",
    color: "#ffffff",
    borderWidth: 1,
    borderColor: "#334155",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  primaryBtn: {
    backgroundColor: "#f59e0b",
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: "center",
    marginTop: 18,
  },
  primaryBtnText: {
    color: "#0f172a",
    fontWeight: "800",
    fontSize: 15,
  },
  quickRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 14,
  },
  quickChip: {
    borderWidth: 1,
    borderColor: "#475569",
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  quickText: {
    color: "#cbd5e1",
    fontSize: 11,
  },
});
