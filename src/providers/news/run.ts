import { prisma } from "@/lib/db/client";

/** Latest recorded call for a provider, used so a static check never claims CONNECTED without a real success. */
export async function lastRunOk(provider: string): Promise<boolean | null> {
  try {
    const r = await prisma.providerRun.findFirst({ where: { provider }, orderBy: { createdAt: "desc" }, select: { ok: true } });
    return r ? r.ok : null;
  } catch {
    return null;
  }
}

export const flagOff = (name: string) => process.env[name]?.trim().toLowerCase() === "false";
