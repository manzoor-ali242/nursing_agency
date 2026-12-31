import { readdir, readFile } from "node:fs/promises";
import { createClient } from "@libsql/client";

const url = process.env.TURSO_DATABASE_URL;
if (!url) throw new Error("Set TURSO_DATABASE_URL before running migrations.");
const client = createClient({ url, authToken:process.env.TURSO_AUTH_TOKEN });
try {
  await client.execute("CREATE TABLE IF NOT EXISTS hcs_migrations (name TEXT PRIMARY KEY)");
  const directory = new URL("../drizzle/",import.meta.url);
  const files = (await readdir(directory)).filter(name => /^\d{4}_[a-z_]+\.sql$/.test(name)).sort();
  const existing = new Set((await client.execute("SELECT name FROM hcs_migrations")).rows.map(row => row.name));
  for (const name of files) {
    if (existing.has(name)) continue;
    const sql = await readFile(new URL(name,directory),"utf8");
    await client.batch([
      ...sql.split("--> statement-breakpoint").map(statement => statement.trim()).filter(Boolean),
      { sql:"INSERT INTO hcs_migrations(name) VALUES(?)",args:[name] },
    ],"write");
    console.log(`Applied ${name}`);
  }
} finally {
  client.close();
}
