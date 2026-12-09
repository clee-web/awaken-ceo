import { describe, expect, it } from "vitest";
import { interpretStkQuery } from "../src/lib/billing/mpesa-query";

describe("interpretStkQuery", () => {
  it("treats ResultCode 0 as confirmed", () => {
    expect(interpretStkQuery({ ResultCode: "0", ResultDesc: "The service request has been processed successfully" }).kind).toBe("success");
  });

  it("accepts numeric result codes like the callback uses", () => {
    expect(interpretStkQuery({ ResultCode: 0 }).kind).toBe("success");
  });

  it("keeps 'transaction is being processed' errors pending", () => {
    const result = interpretStkQuery({ errorCode: "500.001.1001", errorMessage: "The transaction is being processed" });
    expect(result).toEqual({ kind: "pending", reason: "The transaction is being processed" });
  });

  it("marks a cancelled prompt as failed with Safaricom's reason", () => {
    const result = interpretStkQuery({ ResultCode: "1032", ResultDesc: "Request cancelled by user" });
    expect(result).toEqual({ kind: "failed", reason: "Request cancelled by user" });
  });

  it("stays pending when no result code has been returned yet", () => {
    expect(interpretStkQuery({}).kind).toBe("pending");
  });
});
