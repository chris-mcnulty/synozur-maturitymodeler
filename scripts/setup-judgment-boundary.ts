// Safe additive setup for existing Neon database. Never runs a broad schema push.
import { readFile } from "node:fs/promises";
import { pool } from "../server/db";
try {
  await pool.query(await readFile(new URL("../migrations/0014_judgment_boundary.sql",import.meta.url),"utf8"));
  console.log("Judgment Boundary consent-only table is ready.");
} finally { await pool.end(); }
