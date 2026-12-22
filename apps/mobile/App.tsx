import React, { useEffect, useState } from "react";
import {
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import type { Site, User } from "@erp/shared";
import {
  getAuthToken,
  mobileRequest,
  setAuthToken,
} from "./src/services/apiClient";
import { LoginScreen } from "./src/screens/LoginScreen";
import { HomeGpsScreen } from "./src/screens/HomeGpsScreen";
import { DprLabourScreen } from "./src/screens/DprLabourScreen";
import { SiteOpsScreen } from "./src/screens/SiteOpsScreen";

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [sites, setSites] = useState<Site[]>([]);
  const [selectedSiteId, setSelectedSiteId] = useState("");
  const [tab, setTab] = useState<"gps" | "dpr" | "ops">("gps");

  useEffect(() => {
    getAuthToken().then(async (tok) => {
      if (!tok) return;
      try {
        const me = await mobileRequest<{ user: User }>("/api/auth/me");
        setUser(me.user);
      } catch {
        await setAuthToken(null);
      }
    });
  }, []);

  useEffect(() => {
    if (!user) return;
    mobileRequest<{ sites: Site[] }>("/api/sites")
      .then((res) => {
        setSites(res.sites);
        if (res.sites[0]) setSelectedSiteId(res.sites[0].id);
      })
      .catch(() => {});
  }, [user]);

  if (!user) {
    return (
      <>
        <StatusBar style="light" />
        <LoginScreen onLoggedIn={setUser} />
      </>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>{user.name}</Text>
          <Text style={styles.headerSub}>{user.role}</Text>
        </View>
        <TouchableOpacity
          onPress={async () => {
            await setAuthToken(null);
            setUser(null);
          }}
        >
          <Text style={styles.logout}>Logout</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.body}>
        {tab === "gps" && (
          <HomeGpsScreen
            user={user}
            sites={sites}
            selectedSiteId={selectedSiteId}
            onSelectSite={setSelectedSiteId}
          />
        )}
        {tab === "dpr" && <DprLabourScreen siteId={selectedSiteId} />}
        {tab === "ops" && <SiteOpsScreen siteId={selectedSiteId} />}
      </View>

      <View style={styles.tabBar}>
        {[
          ["gps", "GPS & Alerts"],
          ["dpr", "Labour & DPR"],
          ["ops", "Site Ops & BOQ"],
        ].map(([k, label]) => (
          <TouchableOpacity
            key={k}
            style={[styles.tabBtn, tab === k && styles.tabBtnActive]}
            onPress={() => setTab(k as typeof tab)}
          >
            <Text style={[styles.tabText, tab === k && styles.tabTextActive]}>
              {label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#ffffff" },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  headerTitle: { fontSize: 15, fontWeight: "800", color: "#0f172a" },
  headerSub: { fontSize: 11, fontWeight: "600", color: "#d97706" },
  logout: { fontSize: 12, fontWeight: "700", color: "#dc2626" },
  body: { flex: 1 },
  tabBar: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
    backgroundColor: "#ffffff",
  },
  tabBtn: { flex: 1, paddingVertical: 13, alignItems: "center" },
  tabBtnActive: { borderTopWidth: 2, borderTopColor: "#f59e0b" },
  tabText: { fontSize: 12, fontWeight: "600", color: "#64748b" },
  tabTextActive: { color: "#0f172a", fontWeight: "800" },
});
