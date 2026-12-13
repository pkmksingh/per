import { createServerFn } from "@tanstack/react-start";
import type { PcrResult } from "./types";

export const getPcrData = createServerFn({ method: "GET" })
  .validator((d?: { symbol?: string; expiry?: string; bypassCache?: boolean }) => d)
  .handler(async ({ data }): Promise<PcrResult> => {
    const { fetchPcrSnapshot } = await import("./fetch.server");
    return fetchPcrSnapshot(
      data?.symbol || "NIFTY",
      data?.expiry,
      Boolean(data?.bypassCache),
    );
  });

export const getNiftyPcr = getPcrData;
