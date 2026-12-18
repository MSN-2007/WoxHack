/**
 * Realistic DEMO DATA for the MoneyTrail landing preview and offline simulator mode.
 * Live Qiskit Statevector Kernel + FastAPI calculations are clearly distinguished when connected.
 */

export const DEMO_KPIS = {
  totalTransactions: 48920,
  suspiciousTransactions: 1428,
  highRiskAccounts: 64,
  detectionRate: "96.4%",
  detectionAccuracy: "97.6%",
  totalVolume: "$54.8M",
};

export const DEMO_ACTIVITY_SERIES = [
  { day: "Mon", total: 6420, suspicious: 142, fraudRate: 2.2 },
  { day: "Tue", total: 7180, suspicious: 189, fraudRate: 2.6 },
  { day: "Wed", total: 6890, suspicious: 174, fraudRate: 2.5 },
  { day: "Thu", total: 8240, suspicious: 268, fraudRate: 3.3 },
  { day: "Fri", total: 9120, suspicious: 312, fraudRate: 3.4 },
  { day: "Sat", total: 5640, suspicious: 184, fraudRate: 3.3 },
  { day: "Sun", total: 5430, suspicious: 159, fraudRate: 2.9 },
];

export const DEMO_FRAUD_TRENDS = [
  { week: "W1", loops: 12, fanIn: 9, passThrough: 18 },
  { week: "W2", loops: 15, fanIn: 14, passThrough: 22 },
  { week: "W3", loops: 18, fanIn: 11, passThrough: 26 },
  { week: "W4", loops: 20, fanIn: 15, passThrough: 29 },
];

export const DEMO_RISK_DISTRIBUTION = [
  { bucket: "0–20%", count: 382, fill: "#16A36A" },
  { bucket: "20–50%", count: 186, fill: "#4169E1" },
  { bucket: "50–80%", count: 88, fill: "#F59E0B" },
  { bucket: "80–100%", count: 64, fill: "#EF4444" },
];

export const DEMO_RECENT_ALERTS = [
  {
    alert_id: "ALT_LOOP_0001",
    pattern: "loop",
    severity: "high",
    primary_account: "ACC_0142",
    accounts: ["ACC_0142", "ACC_0389", "ACC_0511", "ACC_0094"],
    total_amount: 16480,
    time: "2 mins ago",
    reason:
      "Time-ordered 4-hop cycle (ACC_0142 → ACC_0389 → ACC_0511 → ACC_0094 → ACC_0142) retained 95.8% within 3.2h.",
  },
  {
    alert_id: "ALT_FANIN_0004",
    pattern: "fan_in",
    severity: "high",
    primary_account: "ACC_0277",
    accounts: ["ACC_0277", "ACC_0401", "ACC_0408", "ACC_0419"],
    total_amount: 29450,
    time: "11 mins ago",
    reason:
      "Fan-in structuring burst on ACC_0277: 9 distinct senders transferred $29,450 within 4.6h.",
  },
  {
    alert_id: "ALT_PASS_0012",
    pattern: "pass_through",
    severity: "medium",
    primary_account: "ACC_0604",
    accounts: ["ACC_0604", "ACC_0112", "ACC_0688"],
    total_amount: 14200,
    time: "28 mins ago",
    reason:
      "Fast pass-through on ACC_0604: received $14,200 and forwarded 97.2% within 19 minutes.",
  },
  {
    alert_id: "ALT_LOOP_0007",
    pattern: "loop",
    severity: "high",
    primary_account: "ACC_0031",
    accounts: ["ACC_0031", "ACC_0218", "ACC_0445"],
    total_amount: 11890,
    time: "44 mins ago",
    reason:
      "Time-ordered 3-hop layering ring returning $11,410 (96.0% retained) in 1.9h.",
  },
];

export const DEMO_RECENT_TRANSACTIONS = [
  { tx_id: "TX_048912", sender: "ACC_0142", receiver: "ACC_0389", amount: 16480.0, riskScore: 0.94, status: "Flagged", time: "13:18:42 UTC", pattern: "loop" },
  { tx_id: "TX_048909", sender: "ACC_0401", receiver: "ACC_0277", amount: 4420.5, riskScore: 0.89, status: "Flagged", time: "13:14:10 UTC", pattern: "fan_in" },
  { tx_id: "TX_048904", sender: "ACC_0604", receiver: "ACC_0688", amount: 13802.0, riskScore: 0.86, status: "Review", time: "13:09:05 UTC", pattern: "pass_through" },
  { tx_id: "TX_048899", sender: "EMP_0002", receiver: "ACC_0195", amount: 3150.0, riskScore: 0.08, status: "Cleared", time: "13:02:19 UTC", pattern: "payroll" },
  { tx_id: "TX_048892", sender: "ACC_0512", receiver: "MERCH_04", amount: 148.75, riskScore: 0.04, status: "Cleared", time: "12:57:50 UTC", pattern: "merchant" },
  { tx_id: "TX_048885", sender: "ACC_0031", receiver: "ACC_0218", amount: 11890.0, riskScore: 0.91, status: "Flagged", time: "12:51:12 UTC", pattern: "loop" },
];

export const DEMO_QUANTUM_SUMMARY = {
  mode: "DEMO_SIMULATION",
  status: "Simulated Reference Run (Connect FastAPI for Live Qiskit Statevector Kernel)",
  evaluation_note: "400 balanced training samples (200 illicit / 200 benign), tested on unseen seed=1337.",
  features_4f: ["in_out_balance_ratio", "max_in_burst_12h", "rapid_pass_ratio", "max_peer_in_burst_12h"],
  quantum_config: {
    kernel: "FidelityStatevectorKernel",
    feature_map: "zz_feature_map",
    num_qubits: 4,
    reps: 2,
    entanglement: "linear",
    circuit_depth: 19,
  },
  classical_14f: { precision: 0.9639, recall: 0.9541, f1: 0.959, roc_auc: 0.9965, tp: 187, fp: 7, fn: 9, runtime_sec: 0.041 },
  classical_4f: { precision: 0.7363, recall: 0.7551, f1: 0.7456, roc_auc: 0.9133, tp: 148, fp: 53, fn: 48, runtime_sec: 0.032 },
  quantum_4f: { precision: 0.543, recall: 0.7092, f1: 0.615, roc_auc: 0.7874, tp: 139, fp: 117, fn: 57, runtime_sec: 8.924 },
  f1_delta_quantum_minus_classical: -0.1306,
  classificationSamples: [
    { account: "ACC_0142", fraudProb: 0.91, riskScore: 0.94, confidence: 0.89, verdict: "Illicit (Layering Loop)" },
    { account: "ACC_0277", fraudProb: 0.87, riskScore: 0.92, confidence: 0.86, verdict: "Illicit (Fan-In Collector)" },
    { account: "ACC_0604", fraudProb: 0.82, riskScore: 0.86, confidence: 0.81, verdict: "Illicit (Fast Pass-Through)" },
    { account: "MERCH_04", fraudProb: 0.09, riskScore: 0.06, confidence: 0.95, verdict: "Benign (Merchant Look-Alike)" },
  ],
};

export const DEMO_FLOW_GRAPH = {
  nodes: [
    { id: "ACC_0142", position: { x: 80, y: 120 }, data: { label: "ACC_0142", role: "Loop Origin", pattern: "loop", risk: 0.94 } },
    { id: "ACC_0389", position: { x: 310, y: 40 }, data: { label: "ACC_0389", role: "Relay Hop", pattern: "loop", risk: 0.89 } },
    { id: "ACC_0511", position: { x: 540, y: 120 }, data: { label: "ACC_0511", role: "Relay Hop", pattern: "loop", risk: 0.88 } },
    { id: "ACC_0094", position: { x: 310, y: 220 }, data: { label: "ACC_0094", role: "Return Hop", pattern: "loop", risk: 0.91 } },
    { id: "ACC_0277", position: { x: 760, y: 150 }, data: { label: "ACC_0277", role: "Smurf Collector", pattern: "fan_in", risk: 0.92 } },
    { id: "ACC_0401", position: { x: 640, y: 310 }, data: { label: "ACC_0401", role: "Smurf Sender", pattern: "fan_in", risk: 0.78 } },
    { id: "ACC_0604", position: { x: 880, y: 310 }, data: { label: "ACC_0604", role: "Fast Mule", pattern: "pass_through", risk: 0.86 } },
    { id: "MERCH_04", position: { x: 80, y: 310 }, data: { label: "MERCH_04", role: "Verified Merchant", pattern: "normal", risk: 0.06 } },
  ],
  edges: [
    { id: "e1", source: "ACC_0142", target: "ACC_0389", label: "$16,480", animated: true, style: { stroke: "#EF4444", strokeWidth: 2.5 } },
    { id: "e2", source: "ACC_0389", target: "ACC_0511", label: "$16,120", animated: true, style: { stroke: "#EF4444", strokeWidth: 2.5 } },
    { id: "e3", source: "ACC_0511", target: "ACC_0094", label: "$15,910", animated: true, style: { stroke: "#EF4444", strokeWidth: 2.5 } },
    { id: "e4", source: "ACC_0094", target: "ACC_0142", label: "$15,790", animated: true, style: { stroke: "#EF4444", strokeWidth: 2.5 } },
    { id: "e5", source: "ACC_0401", target: "ACC_0277", label: "$4,420", animated: true, style: { stroke: "#F59E0B", strokeWidth: 2.2 } },
    { id: "e6", source: "ACC_0277", target: "ACC_0604", label: "$14,200", animated: true, style: { stroke: "#7955E8", strokeWidth: 2.2 } },
    { id: "e7", source: "ACC_0142", target: "MERCH_04", label: "$148", animated: false, style: { stroke: "#94A3B8", strokeWidth: 1.5 } },
  ],
};
