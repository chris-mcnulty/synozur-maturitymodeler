// Append-only content release: marketing never has to edit component/registry code.
// Runtime config validates content in full after this script writes the snapshot.
import { readFile,writeFile } from "node:fs/promises";
const dir = new URL("../shared/interactives/judgment-boundary/",import.meta.url);
const current = JSON.parse(await readFile(new URL("content.json",dir),"utf8"));
const archiveUrl = new URL("versions.json",dir);
const previousArchive = await readFile(archiveUrl,"utf8");
const archive = JSON.parse(previousArchive);
if (typeof current.version !== "string" || !/^\d{4}-\d{2}-\d{2}\.\d+$/.test(current.version)) {
  throw new Error("Set a valid, new content version before releasing.");
}
if (Object.prototype.hasOwnProperty.call(archive,current.version)) {
  if (JSON.stringify(archive[current.version]) !== JSON.stringify(current)) {
    throw new Error("This version already exists. Increment version; old snapshots cannot be changed.");
  }
}
archive[current.version] = current;
try {
  await writeFile(archiveUrl,JSON.stringify(archive,null,2)+"\n");
  // Loading config validates all rule references, URLs, strings and snapshots.
  await import("../shared/interactives/judgment-boundary/config");
} catch (error) {
  // A rejected release must not leave an invalid immutable snapshot behind.
  await writeFile(archiveUrl,previousArchive);
  throw error;
}
console.log(`Validated Judgment Boundary content release ${current.version}.`);
