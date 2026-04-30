import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import * as api from "@workspace/api-client-react";
import { useProjectId } from "@/lib/project";
import { useListSnapshots } from "@/lib/queries";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Download, Camera, Upload, RotateCcw } from "lucide-react";
import { toast } from "sonner";

const FORMAT_LABELS: Record<api.CreateExportBodyFormat, string> = {
  markdown: "Markdown",
  txt: "Plain text",
  html: "HTML",
  json: "JSON (full)",
  docx: "Word (DOCX)",
  epub: "EPUB",
};

const FORMAT_EXT: Record<api.CreateExportBodyFormat, string> = {
  markdown: "md",
  txt: "txt",
  html: "html",
  json: "json",
  docx: "docx",
  epub: "epub",
};

function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const binary = atob(b64);
  const buf = new ArrayBuffer(binary.length);
  const view = new Uint8Array(buf);
  for (let i = 0; i < binary.length; i++) view[i] = binary.charCodeAt(i);
  return buf;
}

export default function Data() {
  const projectId = useProjectId();
  const qc = useQueryClient();
  const snapshotsQ = useListSnapshots(projectId);
  const createExport = api.useCreateExport();
  const createSnapshot = api.useCreateSnapshot();
  const restoreSnapshot = api.useRestoreSnapshot();
  const importData = api.useImportProjectData();

  const [exportFormat, setExportFormat] = useState<api.CreateExportBodyFormat>("markdown");
  const [snapLabel, setSnapLabel] = useState("");
  const [snapNotes, setSnapNotes] = useState("");
  const [importJson, setImportJson] = useState("");
  const [replaceMode, setReplaceMode] = useState(false);

  const onExport = () => {
    createExport.mutate(
      { id: projectId, data: { format: exportFormat } },
      {
        onSuccess: (res) => {
          const ext = FORMAT_EXT[exportFormat] ?? exportFormat;
          const contentType = res.contentType ?? "application/octet-stream";
          const isBase64 = res.encoding === "base64";
          const body: BlobPart = isBase64
            ? base64ToArrayBuffer(res.data ?? "")
            : (res.data ?? "");
          const blob = new Blob([body], { type: contentType });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = res.filename ?? `novel-${projectId}.${ext}`;
          a.click();
          URL.revokeObjectURL(url);
          toast.success("Exported");
        },
        onError: (e) => toast.error(String(e)),
      },
    );
  };

  const onSnapshot = () => {
    if (!snapLabel.trim()) {
      toast.error("Label required");
      return;
    }
    createSnapshot.mutate(
      { id: projectId, data: { label: snapLabel, notes: snapNotes || undefined } },
      {
        onSuccess: () => {
          toast.success("Snapshot created");
          setSnapLabel("");
          setSnapNotes("");
          qc.invalidateQueries({ queryKey: api.getListSnapshotsQueryKey(projectId) });
        },
        onError: (e) => toast.error(String(e)),
      },
    );
  };

  const onRestore = (snapshotId: number, label: string) => {
    if (!confirm(`Restore snapshot "${label}"? This overwrites current state.`)) return;
    restoreSnapshot.mutate(
      { id: snapshotId },
      {
        onSuccess: () => {
          toast.success("Restored");
          qc.invalidateQueries();
        },
        onError: (e) => toast.error(String(e)),
      },
    );
  };

  const onImport = () => {
    if (!importJson.trim()) {
      toast.error("Paste exported JSON");
      return;
    }
    importData.mutate(
      { id: projectId, data: { data: importJson, mode: replaceMode ? "replace" : "merge" } },
      {
        onSuccess: () => {
          toast.success("Imported");
          setImportJson("");
          qc.invalidateQueries();
        },
        onError: (e) => toast.error(String(e)),
      },
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Data</h1>
        <p className="text-sm text-muted-foreground">Exports, snapshots, and imports.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Download className="h-4 w-4" />
            Export
          </CardTitle>
        </CardHeader>
        <CardContent className="flex items-end gap-2">
          <div className="w-44">
            <Label>Format</Label>
            <Select
              value={exportFormat}
              onValueChange={(v) => setExportFormat(v as api.CreateExportBodyFormat)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(FORMAT_LABELS) as api.CreateExportBodyFormat[]).map((k) => (
                  <SelectItem key={k} value={k}>
                    {FORMAT_LABELS[k]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button onClick={onExport} disabled={createExport.isPending}>
            <Download className="h-4 w-4 mr-2" />
            Export
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Camera className="h-4 w-4" />
            Snapshots
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-2 items-end">
            <div>
              <Label>Label</Label>
              <Input value={snapLabel} onChange={(e) => setSnapLabel(e.target.value)} />
            </div>
            <div className="flex gap-2">
              <Input
                value={snapNotes}
                onChange={(e) => setSnapNotes(e.target.value)}
                placeholder="Notes"
              />
              <Button onClick={onSnapshot} disabled={createSnapshot.isPending}>
                Create
              </Button>
            </div>
          </div>
          <div className="space-y-1">
            {(snapshotsQ.data ?? []).map((s) => (
              <div key={s.id} className="flex items-center gap-2 p-2 border rounded-md">
                <div className="flex-1">
                  <p className="font-medium">{s.label}</p>
                  <p className="text-xs text-muted-foreground">
                    {s.createdAt ? new Date(s.createdAt).toLocaleString() : ""}
                    {s.notes ? ` — ${s.notes}` : ""}
                  </p>
                </div>
                <Button size="sm" variant="outline" onClick={() => onRestore(s.id, s.label)}>
                  <RotateCcw className="h-3 w-3 mr-1" />
                  Restore
                </Button>
              </div>
            ))}
            {(snapshotsQ.data ?? []).length === 0 && (
              <p className="text-sm text-muted-foreground">No snapshots yet.</p>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Upload className="h-4 w-4" />
            Import
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center gap-2">
            <Switch checked={replaceMode} onCheckedChange={setReplaceMode} id="replace-mode" />
            <Label htmlFor="replace-mode">
              {replaceMode ? "Replace existing data" : "Merge into existing data"}
            </Label>
          </div>
          <Textarea
            rows={10}
            value={importJson}
            onChange={(e) => setImportJson(e.target.value)}
            placeholder="Paste JSON export"
            className="font-mono text-xs"
          />
          <Button onClick={onImport} disabled={importData.isPending}>
            <Upload className="h-4 w-4 mr-2" />
            Import
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
