import { del, get, put } from "@vercel/blob";
import { createClient, type Client, type InStatement, type InValue, type ResultSet } from "@libsql/client";

let client: Client | undefined;

function database() {
  if (client) return client;
  const url = process.env.TURSO_DATABASE_URL;
  if (!url) throw new Error("The portal database is not configured.");
  client = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });
  return client;
}

function results(result: ResultSet) {
  return {
    results: result.rows.map(row => Object.fromEntries(result.columns.map(column => [column,row[column]]))),
    meta: { changes: result.rowsAffected },
  };
}

function statement(sql: string, args: InValue[] = []) {
  const query = { sql, args };
  const execute = async () => results(await database().execute(query));
  return {
    query,
    bind: (...values: InValue[]) => statement(sql, values),
    all: execute,
    run: execute,
    async first(column?: string) {
      const row = (await execute()).results[0];
      return column ? row?.[column] ?? null : row ?? null;
    },
  };
}

const db = {
  prepare: statement,
  async batch(statements: { query: InStatement }[]) {
    return (await database().batch(statements.map(item => item.query), "write")).map(results);
  },
};

const documents = {
  async get(path: string) {
    const result = await get(path, { access: "private", useCache: false });
    return result?.statusCode === 200 ? {
      body: result.stream, size: result.blob.size, httpMetadata: { contentType:result.blob.contentType },
    } : null;
  },
  async put(path: string, data: ArrayBuffer, options: { httpMetadata: { contentType: string } }) {
    await put(path, data, { access: "private", contentType: options.httpMetadata.contentType });
  },
  async delete(paths: string[]) {
    await del(paths);
  },
};

export const runtimeEnv = {
  ...process.env,
  DB: db as unknown as D1Database,
  NURSE_DOCUMENTS: documents as unknown as R2Bucket,
};
export const stagedDocumentUploads: boolean = true;
export async function putStagedDocument(path: string, data: ArrayBuffer, contentType: string) {
  await put(path,data,{ access:"private", contentType, ttlDays:1 });
}
