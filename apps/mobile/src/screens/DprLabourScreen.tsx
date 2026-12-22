import React, { useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import { LABOUR_CATEGORIES, type LabourCategory } from "@erp/shared";
import { enqueueOfflineAction, mobileRequest } from "../services/apiClient";

export function DprLabourScreen({ siteId }: { siteId: string }) {
  const [workerName, setWorkerName] = useState("");
  const [category, setCategory] = useState<LabourCategory>("MASON");
  const [shift, setShift] = useState<"FULL_DAY" | "HALF_DAY">("FULL_DAY");
  const [wage, setWage] = useState("850");

  const [workSummary, setWorkSummary] = useState("");
  const [activityName, setActivityName] = useState("Slab Reinforcement");
  const [quantityDone, setQuantityDone] = useState("320");
  const [unit, setUnit] = useState("Sq.ft");
  const [photoFileId, setPhotoFileId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState("");

  async function handleCapturePhoto() {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      setStatusMsg("Camera permission required");
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      base64: true,
      quality: 0.6,
    });
    if (!result.canceled && result.assets[0]?.base64) {
      try {
        const up = await mobileRequest<{ file: { id: string } }>(
          "/api/files/upload",
          {
            method: "POST",
            body: JSON.stringify({
              fileName: `dpr_photo_${Date.now()}.jpg`,
              mimeType: "image/jpeg",
              base64Data: result.assets[0].base64,
            }),
          },
        );
        setPhotoFileId(up.file.id);
        setStatusMsg("Site photo uploaded & attached to DPR");
      } catch {
        setStatusMsg("Photo capture failed — check connection");
      }
    }
  }

  async function handleMarkLabour() {
    const payload = {
      siteId,
      entries: [
        {
          workerName,
          category,
          shift,
          overtimeHours: 0,
          dailyWage: Number(wage || 600),
        },
      ],
    };
    try {
      await mobileRequest("/api/labour/mark", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setWorkerName("");
      setStatusMsg("Labour attendance marked & synced to Head Office");
    } catch {
      await enqueueOfflineAction({
        endpoint: "/api/labour/mark",
        method: "POST",
        body: payload,
        label: `Labour: ${workerName}`,
      });
      setWorkerName("");
      setStatusMsg("Network unavailable — Labour attendance saved to Offline Queue");
    }
  }

  async function handleSubmitDpr() {
    const payload = {
      siteId,
      weather: "CLEAR",
      workSummary,
      activities: [
        {
          activityName,
          locationArea: "Site Main Zone",
          quantityDone: Number(quantityDone || 0),
          unit,
          progressPct: 80,
        },
      ],
      photoFileIds: photoFileId ? [photoFileId] : [],
    };
    try {
      await mobileRequest("/api/dprs", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setWorkSummary("");
      setPhotoFileId(null);
      setStatusMsg("DPR submitted & instantly visible at Head Office!");
    } catch {
      await enqueueOfflineAction({
        endpoint: "/api/dprs",
        method: "POST",
        body: payload,
        label: `DPR: ${workSummary.slice(0, 24)}`,
      });
      setWorkSummary("");
      setStatusMsg("Offline mode — DPR queued locally and will sync automatically");
    }
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {statusMsg ? <Text style={styles.msg}>{statusMsg}</Text> : null}

      <View style={styles.card}>
        <Text style={styles.title}>Quick Labour Attendance</Text>
        <TextInput
          style={styles.input}
          placeholder="Worker Full Name"
          value={workerName}
          onChangeText={setWorkerName}
        />
        <View style={styles.chipRow}>
          {LABOUR_CATEGORIES.slice(0, 5).map((cat) => (
            <TouchableOpacity
              key={cat}
              onPress={() => setCategory(cat)}
              style={[styles.chip, category === cat && styles.chipActive]}
            >
              <Text
                style={[styles.chipText, category === cat && styles.chipTextActive]}
              >
                {cat}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <View style={styles.row}>
          <TouchableOpacity
            style={[styles.chip, shift === "FULL_DAY" && styles.chipActive]}
            onPress={() => setShift("FULL_DAY")}
          >
            <Text style={styles.chipText}>Full Day</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.chip, shift === "HALF_DAY" && styles.chipActive]}
            onPress={() => setShift("HALF_DAY")}
          >
            <Text style={styles.chipText}>Half Day</Text>
          </TouchableOpacity>
          <TextInput
            style={[styles.input, { flex: 1, marginTop: 0 }]}
            placeholder="Wage ₹"
            keyboardType="numeric"
            value={wage}
            onChangeText={setWage}
          />
        </View>
        <TouchableOpacity style={styles.btnDark} onPress={handleMarkLabour}>
          <Text style={styles.btnText}>Mark Labour</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Daily Progress Report (DPR)</Text>
        <TextInput
          style={styles.input}
          placeholder="Work Activity (e.g. Slab Casting)"
          value={activityName}
          onChangeText={setActivityName}
        />
        <View style={styles.row}>
          <TextInput
            style={[styles.input, { flex: 1 }]}
            placeholder="Qty"
            keyboardType="numeric"
            value={quantityDone}
            onChangeText={setQuantityDone}
          />
          <TextInput
            style={[styles.input, { flex: 1 }]}
            placeholder="Unit"
            value={unit}
            onChangeText={setUnit}
          />
        </View>
        <TextInput
          style={[styles.input, { height: 74, textAlignVertical: "top" }]}
          multiline
          placeholder="Today's work completed & site remarks..."
          value={workSummary}
          onChangeText={setWorkSummary}
        />
        <View style={styles.row}>
          <TouchableOpacity
            style={[styles.outlineBtn, { flex: 1 }]}
            onPress={handleCapturePhoto}
          >
            <Text style={styles.outlineText}>
              {photoFileId ? "Photo Attached ✓" : "Take Site Photo"}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.btnAmber, { flex: 1 }]}
            onPress={handleSubmitDpr}
          >
            <Text style={styles.btnDarkText}>Submit DPR</Text>
          </TouchableOpacity>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f1f5f9" },
  content: { padding: 14, gap: 12 },
  msg: {
    backgroundColor: "#ecfdf5",
    color: "#065f46",
    padding: 10,
    borderRadius: 8,
    fontSize: 12,
    fontWeight: "600",
  },
  card: {
    backgroundColor: "#ffffff",
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  title: { fontSize: 15, fontWeight: "700", color: "#0f172a", marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    marginTop: 8,
    backgroundColor: "#ffffff",
  },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 },
  row: { flexDirection: "row", gap: 8, alignItems: "center", marginTop: 8 },
  chip: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  chipActive: { backgroundColor: "#0f172a", borderColor: "#0f172a" },
  chipText: { fontSize: 11, color: "#334155", fontWeight: "600" },
  chipTextActive: { color: "#f59e0b" },
  btnDark: {
    backgroundColor: "#0f172a",
    paddingVertical: 11,
    borderRadius: 8,
    alignItems: "center",
    marginTop: 12,
  },
  btnAmber: {
    backgroundColor: "#f59e0b",
    paddingVertical: 11,
    borderRadius: 8,
    alignItems: "center",
  },
  btnText: { color: "#ffffff", fontWeight: "700", fontSize: 13 },
  btnDarkText: { color: "#0f172a", fontWeight: "800", fontSize: 13 },
  outlineBtn: {
    borderWidth: 1,
    borderColor: "#94a3b8",
    paddingVertical: 11,
    borderRadius: 8,
    alignItems: "center",
  },
  outlineText: { color: "#334155", fontWeight: "700", fontSize: 12 },
});
