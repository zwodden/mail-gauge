import { basename } from "node:path";

/** Detect the branded entry points, including npm symlinks and Windows shims. */
export function isPreMailCheckInvocation(entry = process.argv[1] ?? ""): boolean {
  return /^premailcheck(?:-cli|-mcp)?(?:\.js)?$/i.test(basename(entry));
}
