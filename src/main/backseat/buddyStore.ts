import { mkdir, readFile, writeFile, rename, rm } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { paths } from "../paths";
import { BuddyConfigSchema, type BuddyConfig } from "../../shared/buddyPolicy";
// Disk access is scoped at entry. No tokens or persona data are copied here.
function configPath(id: string) {
  if (!/^[a-zA-Z0-9_-]{1,100}$/.test(id))
    throw new Error("Invalid character id");
  return path.join(paths.profileRoot(), "buddy", `${id}.json`);
}
export async function readBuddyConfig(id: string): Promise<BuddyConfig> {
  if (typeof paths.profileRoot !== "function")
    return BuddyConfigSchema.parse({ enabled: false });
  try {
    return BuddyConfigSchema.parse(
      JSON.parse(await readFile(configPath(id), "utf8")),
    );
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
    return BuddyConfigSchema.parse({
      enabled: process.env.SEI_BUDDY_V1 === "1",
    });
  }
}
const writes = new Map<string, Promise<void>>();

export async function writeBuddyConfig(
  id: string,
  value: unknown,
): Promise<BuddyConfig> {
  const p = configPath(id);
  const c = BuddyConfigSchema.parse(value);
  const next = (writes.get(p) ?? Promise.resolve()).catch(() => undefined).then(async () => {
    await mkdir(path.dirname(p), { recursive: true });
    const tmp = `${p}.${randomUUID()}.tmp`;
    try {
      await writeFile(tmp, JSON.stringify({ ...c, focus: false }, null, 2), "utf8");
      await rename(tmp, p);
    } finally {
      await rm(tmp, { force: true }).catch(() => undefined);
    }
  });
  writes.set(p, next);
  try {
    await next;
    return c;
  } finally {
    if (writes.get(p) === next) writes.delete(p);
  }
}
