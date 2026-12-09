export type StkQueryResult =
  | { kind: "success"; reason: string }
  | { kind: "failed"; reason: string }
  | { kind: "pending"; reason: string };

/**
 * Daraja's STK query answers with ResultCode as a string, while callbacks use a
 * number. While the prompt is still on the customer's phone it answers with an
 * HTTP error body `errorCode: 500.001.1001` instead of a result code.
 */
export function interpretStkQuery(json: {
  ResultCode?: string | number;
  ResultDesc?: string;
  errorCode?: string;
  errorMessage?: string;
}): StkQueryResult {
  if (json.errorCode) return { kind: "pending", reason: json.errorMessage ?? "The transaction is still being processed." };
  if (json.ResultCode === undefined || json.ResultCode === null) return { kind: "pending", reason: "No result code returned yet." };
  const code = String(json.ResultCode);
  if (code === "0") return { kind: "success", reason: json.ResultDesc ?? "The service request has been processed successfully." };
  return { kind: "failed", reason: json.ResultDesc ?? `M-Pesa result code ${code}` };
}
