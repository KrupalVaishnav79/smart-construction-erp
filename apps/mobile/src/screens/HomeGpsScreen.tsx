import React, { useEffect, useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import * as Location from "expo-location";
import type {
  InternalNotification,
  Site,
  StaffAttendance,
  User,
} from "@erp/shared";
import {
  flushOfflineQueue,
  getOfflineQueue,
  mobileRequest,
} from "../services/apiClient";

export function HomeGpsScreen({
  user,
  sites,
  selectedSiteId,
  onSelectSite,
}: {
  user: User;
  sites: Site[];
  selectedSiteId: string;
  onSelectSite: (id: string) => void;
}) {
  const [activeShift, setActiveShift] = useState<StaffAttendance | null>(null);
  const [notifications, setNotifications] = useState<InternalNotification[]>([]);
  const [queueCount, setQueueCount] = useState(0);
  const [statusMsg, setStatusMsg] = useState("");
  const [gpsStatus, setGpsStatus] = useState("Ready");

  async function refresh() {
    try {
      const [attRes, notifRes, q] = await Promise.all([
        mobileRequest<{ records: StaffAttendance[] }>(`/api/attendance`),
        mobileRequest<{ notifications: InternalNotification[] }>(
          `/api/notifications`,
        ),
        getOfflineQueue(),
      ]);
      const open =
        attRes.records.find(
          (r) => r.userId === user.id && r.status === "CHECKED_IN",
        ) ?? null;
      setActiveShift(open);
      setNotifications(notifRes.notifications.slice(0, 6));
      setQueueCount(q.length);
    } catch (e: unknown) {
      setStatusMsg(e instanceof Error ? e.message : "Offline mode active");
    }
  }

  useEffect(() => {
    refresh();
  }, [selectedSiteId]);

  async function getCurrentCoords(): Promise<{
    latitude: number;
    longitude: number;
    accuracy?: number;
  }> {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== "granted") {
      throw new Error("Location permission is required for GPS attendance");
    }
    const loc = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.High,
    });
    return {
      latitude: loc.coords.latitude,
      longitude: loc.coords.longitude,
      accuracy: loc.coords.accuracy ?? undefined,
    };
  }

  async function handlePunchIn() {
    setStatusMsg("");
    setGpsStatus("Fetching GPS...");
    try {
      const coords = await getCurrentCoords();
      const res = await mobileRequest<{ attendance: StaffAttendance }>(
        "/api/attendance/punch-in",
        {
          method: "POST",
          body: JSON.stringify({
            siteId: selectedSiteId,
            latitude: coords.latitude,
            longitude: coords.longitude,
          }),
        },
      );
      setGpsStatus(
        res.attendance.withinGeofence
          ? `Inside site geofence (${res.attendance.distanceFromSiteMeters}m)`
          : `Outside geofence (${res.attendance.distanceFromSiteMeters}m)`,
      );
      setStatusMsg(`Shift started at ${res.attendance.siteName}`);
      await refresh();
    } catch (e: unknown) {
      setGpsStatus("Error");
      setStatusMsg(e instanceof Error ? e.message : "Punch-in failed");
    }
  }

  async function handleWorkingHourPing() {
    if (!activeShift) return;
    try {
      const coords = await getCurrentCoords();
      const res = await mobileRequest<{ distanceMeters: number }>(
        "/api/attendance/location-ping",
        {
          method: "POST",
          body: JSON.stringify({
            attendanceId: activeShift.id,
            latitude: coords.latitude,
            longitude: coords.longitude,
            accuracyMeters: coords.accuracy,
          }),
        },
      );
      setStatusMsg(`Authorized shift GPS ping logged (${res.distanceMeters}m)`);
    } catch (e: unknown) {
      setStatusMsg(e instanceof Error ? e.message : "Ping failed");
    }
  }

  async function handlePunchOut() {
    if (!activeShift) return;
    try {
      const coords = await getCurrentCoords();
      const res = await mobileRequest<{ attendance: StaffAttendance }>(
        "/api/attendance/punch-out",
        {
          method: "POST",
          body: JSON.stringify({
            attendanceId: activeShift.id,
            latitude: coords.latitude,
            longitude: coords.longitude,
          }),
        },
      );
      setStatusMsg(
        `Punched Out: ${res.attendance.workedHours}h (${res.attendance.status}, OT: ${res.attendance.overtimeHours}h)`,
      );
      await refresh();
    } catch (e: unknown) {
      setStatusMsg(e instanceof Error ? e.message : "Punch-out failed");
    }
  }

  async function handleSyncOffline() {
    const res = await flushOfflineQueue();
    setStatusMsg(`Synced ${res.synced} queued item(s). Remaining: ${res.remaining}`);
    await refresh();
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Select Active Site</Text>
        <View style={styles.siteRow}>
          {sites.map((s) => (
            <TouchableOpacity
              key={s.id}
              onPress={() => onSelectSite(s.id)}
              style={[
                styles.siteChip,
                selectedSiteId === s.id && styles.siteChipActive,
              ]}
            >
              <Text
                style={[
                  styles.siteChipText,
                  selectedSiteId === s.id && styles.siteChipTextActive,
                ]}
              >
                {s.code} · {s.city}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>GPS Staff Attendance</Text>
        <Text style={styles.sub}>
          GPS Status: {gpsStatus} · Location tracked only during active shift
        </Text>
        {statusMsg ? <Text style={styles.msg}>{statusMsg}</Text> : null}

        {!activeShift ? (
          <TouchableOpacity style={styles.greenBtn} onPress={handlePunchIn}>
            <Text style={styles.btnText}>GPS Punch In at Site</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.shiftBox}>
            <Text style={styles.shiftActive}>
              CHECKED IN at {activeShift.siteName}
            </Text>
            <Text style={styles.sub}>
              Since {new Date(activeShift.punchInAt).toLocaleTimeString()}
            </Text>
            <View style={styles.btnRow}>
              <TouchableOpacity
                style={[styles.blueBtn, { flex: 1 }]}
                onPress={handleWorkingHourPing}
              >
                <Text style={styles.btnText}>Log Shift Ping</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.redBtn, { flex: 1 }]}
                onPress={handlePunchOut}
              >
                <Text style={styles.btnText}>Punch Out</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </View>

      {queueCount > 0 && (
        <View style={styles.offlineCard}>
          <Text style={styles.offlineText}>
            {queueCount} offline submission(s) waiting to sync
          </Text>
          <TouchableOpacity style={styles.syncBtn} onPress={handleSyncOffline}>
            <Text style={styles.syncBtnText}>Sync Now</Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Internal Notifications</Text>
        {notifications.length === 0 ? (
          <Text style={styles.sub}>No new alerts</Text>
        ) : (
          notifications.map((n) => (
            <View key={n.id} style={styles.notifItem}>
              <Text style={styles.notifTitle}>{n.title}</Text>
              <Text style={styles.notifBody}>{n.message}</Text>
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f1f5f9" },
  content: { padding: 14, gap: 12 },
  card: {
    backgroundColor: "#ffffff",
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  sectionTitle: { fontSize: 15, fontWeight: "700", color: "#0f172a" },
  sub: { fontSize: 12, color: "#64748b", marginTop: 4 },
  msg: {
    backgroundColor: "#ecfdf5",
    color: "#065f46",
    padding: 8,
    borderRadius: 8,
    marginTop: 8,
    fontSize: 12,
  },
  siteRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  siteChip: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  siteChipActive: { backgroundColor: "#0f172a", borderColor: "#0f172a" },
  siteChipText: { fontSize: 12, color: "#334155", fontWeight: "600" },
  siteChipTextActive: { color: "#f59e0b" },
  greenBtn: {
    backgroundColor: "#059669",
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: "center",
    marginTop: 12,
  },
  blueBtn: {
    backgroundColor: "#2563eb",
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: "center",
  },
  redBtn: {
    backgroundColor: "#dc2626",
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: "center",
  },
  btnText: { color: "#ffffff", fontWeight: "700", fontSize: 13 },
  shiftBox: { marginTop: 10 },
  shiftActive: { color: "#059669", fontWeight: "800", fontSize: 13 },
  btnRow: { flexDirection: "row", gap: 8, marginTop: 10 },
  offlineCard: {
    backgroundColor: "#fffbeb",
    borderColor: "#fcd34d",
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  offlineText: { color: "#92400e", fontSize: 12, fontWeight: "700" },
  syncBtn: {
    backgroundColor: "#d97706",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  syncBtnText: { color: "#ffffff", fontSize: 12, fontWeight: "700" },
  notifItem: {
    borderTopWidth: 1,
    borderTopColor: "#f1f5f9",
    paddingTop: 8,
    marginTop: 8,
  },
  notifTitle: { fontSize: 13, fontWeight: "700", color: "#0f172a" },
  notifBody: { fontSize: 12, color: "#475569", marginTop: 2 },
});
