"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Paperclip, Trash2, Upload } from "lucide-react";
import { deleteAttachment, uploadAttachment, type AttachmentSummary } from "@/lib/actions/attachments";
import { Button } from "@/components/ui/button";

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      resolve(result.split(",")[1] ?? "");
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function AttachmentsPanel({
  projectId,
  initial,
  canEdit,
}: {
  projectId: string;
  initial: AttachmentSummary[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    const base64 = await fileToBase64(file);
    const result = await uploadAttachment(projectId, file.name, base64, file.type || "application/octet-stream");
    setUploading(false);
    if (inputRef.current) inputRef.current.value = "";
    if (!result.ok) {
      setError(result.error ?? "Erro ao enviar o ficheiro.");
      return;
    }
    router.refresh();
  }

  return (
    <div className="space-y-2">
      {initial.length === 0 && <p className="text-sm text-slate-500">Sem anexos.</p>}
      <ul className="space-y-1">
        {initial.map((a) => (
          <li key={a.id} className="flex items-center justify-between gap-2 rounded-md border border-slate-200 px-3 py-1.5 text-sm">
            <a href={a.url} target="_blank" rel="noreferrer" className="flex items-center gap-2 truncate text-slate-700 hover:underline">
              <Paperclip size={14} />
              <span className="truncate">{a.file_name}</span>
            </a>
            {canEdit && (
              <Button
                type="button"
                variant="ghost"
                onClick={async () => {
                  await deleteAttachment(a.id, projectId);
                  router.refresh();
                }}
              >
                <Trash2 size={14} />
              </Button>
            )}
          </li>
        ))}
      </ul>
      {canEdit && (
        <div className="pt-1">
          <input ref={inputRef} type="file" className="hidden" onChange={handleFile} />
          <Button type="button" variant="secondary" disabled={uploading} onClick={() => inputRef.current?.click()}>
            <Upload size={14} /> {uploading ? "A enviar..." : "Adicionar anexo"}
          </Button>
          {error && <p className="mt-1 text-sm text-rose-600">{error}</p>}
        </div>
      )}
    </div>
  );
}
