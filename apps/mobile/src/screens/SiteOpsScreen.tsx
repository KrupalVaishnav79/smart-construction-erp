import React, { useEffect, useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import type { BoqItem, ContractorWorkOrder, Vendor } from "@erp/shared";
import { mobileRequest } from "../services/apiClient";

export function SiteOpsScreen({ siteId }: { siteId: string }) {
  const [workOrders, setWorkOrders] = useState<ContractorWorkOrder[]>([]);
  const [boqItems, setBoqItems] = useState<BoqItem[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [msg, setMsg] = useState("");

  // Measurement state
  const [selectedWoId, setSelectedWoId] = useState("");
  const [locationDesc, setLocationDesc] = useState("");
  const [length, setLength] = useState("");
  const [breadth, setBreadth] = useState("");

  // Purchase challan upload state
  const [invoiceNo, setInvoiceNo] = useState("");
  const [matQty, setMatQty] = useState("100");
  const [matRate, setMatRate] = useState("385");
  const [invoiceFileId, setInvoiceFileId] = useState<string | null>(null);

  // Material consumption state
  const [consumeBoqId, setConsumeBoqId] = useState("");
  const [consumeQty, setConsumeQty] = useState("");

  useEffect(() => {
    Promise.all([
      mobileRequest<{ workOrders: ContractorWorkOrder[] }>(
        `/api/work-orders?siteId=${siteId}`,
      ),
      mobileRequest<{ items: BoqItem[] }>(`/api/boq?siteId=${siteId}`),
      mobileRequest<{ vendors: Vendor[] }>("/api/vendors"),
    ])
      .then(([w, b, v]) => {
        setWorkOrders(w.workOrders);
        if (w.workOrders[0]) setSelectedWoId(w.workOrders[0].id);
        setBoqItems(b.items);
        if (b.items[0]) setConsumeBoqId(b.items[0].id);
        setVendors(v.vendors);
      })
      .catch(() => {});
  }, [siteId]);

  async function handleSubmitMeasurement() {
    const wo = workOrders.find((w) => w.id === selectedWoId);
    if (!wo) return;
    try {
      const res = await mobileRequest<{ measurement: { computedQty: number; unit: string } }>(
        "/api/measurements",
        {
          method: "POST",
          body: JSON.stringify({
            siteId,
            contractorId: wo.contractorId,
            workOrderId: wo.id,
            locationDesc,
            length: Number(length),
            breadth: Number(breadth),
            height: 1,
          }),
        },
      );
      setLocationDesc("");
      setLength("");
      setBreadth("");
      setMsg(
        `Measurement sent to Billing: ${res.measurement.computedQty} ${res.measurement.unit}`,
      );
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "Failed to save measurement");
    }
  }

  async function handleCaptureInvoice() {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return;
    const res = await ImagePicker.launchCameraAsync({ base64: true, quality: 0.6 });
    if (!res.canceled && res.assets[0]?.base64) {
      const up = await mobileRequest<{ file: { id: string } }>(
        "/api/files/upload",
        {
          method: "POST",
          body: JSON.stringify({
            fileName: `invoice_${Date.now()}.jpg`,
            mimeType: "image/jpeg",
            base64Data: res.assets[0].base64,
          }),
        },
      );
      setInvoiceFileId(up.file.id);
      setMsg("Purchase invoice photo captured");
    }
  }

  async function handleUploadPurchase() {
    const vendor = vendors[0];
    const boq = boqItems[0];
    if (!vendor || !boq) return;
    try {
      await mobileRequest("/api/purchases", {
        method: "POST",
        body: JSON.stringify({
          siteId,
          vendorId: vendor.id,
          invoiceNumber: invoiceNo,
          invoiceDate: new Date().toISOString().slice(0, 10),
          gstMode: "CGST_SGST",
          invoiceFileId: invoiceFileId ?? undefined,
          autoPost: false,
          items: [
            {
              boqItemId: boq.id,
              materialCode: boq.itemCode,
              materialName: boq.materialName,
              unit: boq.unit,
              qty: Number(matQty),
              rate: Number(matRate),
              gstRatePct: 18,
            },
          ],
        }),
      });
      setInvoiceNo("");
      setInvoiceFileId(null);
      setMsg("Purchase invoice submitted to Head Office for 4-register sync");
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "Upload failed");
    }
  }

  async function handleRecordConsumption() {
    if (!consumeBoqId || !consumeQty) return;
    try {
      const res = await mobileRequest<{
        metrics: { status: string; remainingBoqBalance: number };
      }>("/api/boq/consume", {
        method: "POST",
        body: JSON.stringify({
          siteId,
          boqItemId: consumeBoqId,
          qtyConsumed: Number(consumeQty),
          workArea: "Mobile Site Issue",
        }),
      });
      setConsumeQty("");
      setMsg(
        `Consumption logged (${res.metrics.status}). Remaining BOQ: ${res.metrics.remainingBoqBalance}`,
      );
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : "Consumption log failed");
    }
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {msg ? <Text style={styles.msg}>{msg}</Text> : null}

      <View style={styles.card}>
        <Text style={styles.title}>Site Measurement (Contractor Billing)</Text>
        <TextInput
          style={styles.input}
          placeholder="Work Area (e.g. 5th Floor Slab)"
          value={locationDesc}
          onChangeText={setLocationDesc}
        />
        <View style={styles.row}>
          <TextInput
            style={[styles.input, { flex: 1 }]}
            placeholder="Length"
            keyboardType="numeric"
            value={length}
            onChangeText={setLength}
          />
          <TextInput
            style={[styles.input, { flex: 1 }]}
            placeholder="Breadth"
            keyboardType="numeric"
            value={breadth}
            onChangeText={setBreadth}
          />
        </View>
        <TouchableOpacity style={styles.btnDark} onPress={handleSubmitMeasurement}>
          <Text style={styles.btnText}>Submit Measurement</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Purchase Invoice / Challan Upload</Text>
        <TextInput
          style={styles.input}
          placeholder="Invoice / Challan Number"
          value={invoiceNo}
          onChangeText={setInvoiceNo}
        />
        <View style={styles.row}>
          <TextInput
            style={[styles.input, { flex: 1 }]}
            placeholder="Qty"
            keyboardType="numeric"
            value={matQty}
            onChangeText={setMatQty}
          />
          <TextInput
            style={[styles.input, { flex: 1 }]}
            placeholder="Rate ₹"
            keyboardType="numeric"
            value={matRate}
            onChangeText={setMatRate}
          />
        </View>
        <View style={styles.row}>
          <TouchableOpacity
            style={[styles.outlineBtn, { flex: 1 }]}
            onPress={handleCaptureInvoice}
          >
            <Text style={styles.outlineText}>
              {invoiceFileId ? "Bill Attached ✓" : "Scan Invoice Photo"}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.btnAmber, { flex: 1 }]}
            onPress={handleUploadPurchase}
          >
            <Text style={styles.btnDarkText}>Send to HO</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Daily Material Consumption (BOQ Track)</Text>
        <TextInput
          style={styles.input}
          placeholder="Qty Consumed Today"
          keyboardType="numeric"
          value={consumeQty}
          onChangeText={setConsumeQty}
        />
        <TouchableOpacity style={styles.btnDark} onPress={handleRecordConsumption}>
          <Text style={styles.btnText}>Log Consumption</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f1f5f9" },
  content: { padding: 14, gap: 12 },
  msg: {
    backgroundColor: "#eff6ff",
    color: "#1e3a8a",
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
  title: { fontSize: 15, fontWeight: "700", color: "#0f172a" },
  input: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    marginTop: 8,
  },
  row: { flexDirection: "row", gap: 8, marginTop: 8 },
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
