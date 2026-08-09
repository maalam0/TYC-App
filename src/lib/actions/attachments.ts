"use server";

import { revalidatePath } from "next/cache";
import { randomUUID } from "crypto";
import { getCurrentProfile, requireRole, UnauthorizedError, ForbiddenError } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { hasSystemFieldAccess } from "@/lib/visibility/fields";
import type { ActionResult } from "@/lib/actions/projects";

const BUCKET = "project-attachments";

export interface AttachmentSummary {
  id: string;
  file_name: string;
  created_at: string;
  url: string;
}

async function assertAttachmentAccess(projectId: string) {
  const profile = await getCurrentProfile();
  if (!profile) throw new UnauthorizedError();
  const admin = createSupabaseAdminClient();
  const { data: project } = await admin
    .from("projects")
    .select("visible_fields")
    .eq("id", projectId)
    .single();
  if (!project || !hasSystemFieldAccess(project, "attachments", profile.role)) {
    throw new ForbiddenError("Sem acesso aos anexos deste projeto.");
  }
  return { profile, admin };
}

export async function listAttachments(projectId: string): Promise<AttachmentSummary[]> {
  const { admin } = await assertAttachmentAccess(projectId);
  const { data, error } = await admin
    .from("project_attachments")
    .select("id, file_name, storage_path, created_at")
    .eq("project_id", projectId)
    .order("created_at", { ascending: false });
  if (error) throw error;

  const withUrls: AttachmentSummary[] = [];
  for (const row of data ?? []) {
    const { data: signed } = await admin.storage
      .from(BUCKET)
      .createSignedUrl(row.storage_path, 60 * 10);
    withUrls.push({
      id: row.id,
      file_name: row.file_name,
      created_at: row.created_at,
      url: signed?.signedUrl ?? "",
    });
  }
  return withUrls;
}

export async function uploadAttachment(
  projectId: string,
  fileName: string,
  fileBase64: string,
  contentType: string
): Promise<ActionResult<null>> {
  const profile = await requireRole(["admin", "equipa"]);
  const admin = createSupabaseAdminClient();
  const storagePath = `${projectId}/${randomUUID()}-${fileName}`;
  const buffer = Buffer.from(fileBase64, "base64");

  const { error: uploadError } = await admin.storage
    .from(BUCKET)
    .upload(storagePath, buffer, { contentType });
  if (uploadError) return { ok: false, error: uploadError.message };

  const { error } = await admin.from("project_attachments").insert({
    project_id: projectId,
    file_name: fileName,
    storage_path: storagePath,
    uploaded_by: profile.id,
  });
  if (error) return { ok: false, error: error.message };

  revalidatePath(`/projetos/${projectId}`);
  return { ok: true, data: null };
}

export async function deleteAttachment(attachmentId: string, projectId: string): Promise<ActionResult<null>> {
  await requireRole(["admin", "equipa"]);
  const admin = createSupabaseAdminClient();
  const { data: row } = await admin
    .from("project_attachments")
    .select("storage_path")
    .eq("id", attachmentId)
    .single();
  if (row) await admin.storage.from(BUCKET).remove([row.storage_path]);
  const { error } = await admin.from("project_attachments").delete().eq("id", attachmentId);
  if (error) return { ok: false, error: error.message };

  revalidatePath(`/projetos/${projectId}`);
  return { ok: true, data: null };
}
