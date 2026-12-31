import { env } from "cloudflare:workers";

export const runtimeEnv = env as unknown as Record<string,string | undefined> & {
  DB: D1Database;
  NURSE_DOCUMENTS: R2Bucket;
};
export const stagedDocumentUploads: boolean = false;
export async function putStagedDocument(_path: string, _data: ArrayBuffer, _contentType: string) {
  throw new Error("Staged uploads are unavailable.");
}
