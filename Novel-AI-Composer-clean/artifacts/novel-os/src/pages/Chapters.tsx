import { useState } from "react";
import { Link } from "wouter";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as api from "@workspace/api-client-react";
import { useProjectId } from "@/lib/project";
import { useListChapters } from "@/lib/queries";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Trash2, GripVertical, Sparkles, FileText, ListTree } from "lucide-react";
import { toast } from "sonner";

export default function Chapters() {
  const projectId = useProjectId();
  const qc = useQueryClient();
  const chaptersQ = useListChapters(projectId);
  const create = api.useCreateChapter();
  const update = api.useUpdateChapter();
  const del = api.useDeleteChapter();
  const generate = api.useGenerateChapterDraft();
  const audit = api.useAuditChapter();
  const beatSheet = api.useGenerateBeatSheet();

  const [newTitle, setNewTitle] = useState("");

  const chapters = (chaptersQ.data ?? []).slice().sort((a, b) => a.orderIndex - b.orderIndex);

  const onCreate = () => {
    if (!newTitle.trim()) return;
    create.mutate(
      {
        id: projectId,
        data: {
          title: newTitle,
          orderIndex: chapters.length,
        },
      },
      {
        onSuccess: () => {
          toast.success("Chapter added");
          setNewTitle("");
          qc.invalidateQueries({ queryKey: api.getListChaptersQueryKey(projectId) });
        },
        onError: (e) => toast.error(String(e)),
      },
    );
  };

  const moveChapter = (id: number, dir: -1 | 1) => {
    const idx = chapters.findIndex((c) => c.id === id);
    if (idx < 0) return;
    const swap = idx + dir;
    if (swap < 0 || swap >= chapters.length) return;
    const a = chapters[idx];
    const b = chapters[swap];
    Promise.all([
      update.mutateAsync({ id: a.id, data: { orderIndex: b.orderIndex } }),
      update.mutateAsync({ id: b.id, data: { orderIndex: a.orderIndex } }),
    ])
      .then(() => qc.invalidateQueries({ queryKey: api.getListChaptersQueryKey(projectId) }))
      .catch((e) => toast.error(String(e)));
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Chapters</h1>
        <p className="text-sm text-muted-foreground">
          Outline, reorder, and generate chapter drafts.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Add Chapter</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex gap-2">
            <Input
              placeholder="Chapter title"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && onCreate()}
            />
            <Button onClick={onCreate} disabled={create.isPending}>
              <Plus className="h-4 w-4 mr-2" />
              Add
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {chapters.map((c, idx) => (
          <ChapterRow
            key={c.id}
            chapter={c}
            isFirst={idx === 0}
            isLast={idx === chapters.length - 1}
            onMove={moveChapter}
            onDelete={() =>
              del.mutate(
                { id: c.id },
                {
                  onSuccess: () => {
                    toast.success("Deleted");
                    qc.invalidateQueries({ queryKey: api.getListChaptersQueryKey(projectId) });
                  },
                },
              )
            }
            onUpdateTitle={(title) =>
              update.mutate(
                { id: c.id, data: { title } },
                {
                  onSuccess: () => qc.invalidateQueries({ queryKey: api.getListChaptersQueryKey(projectId) }),
                },
              )
            }
            onUpdateSummary={(summary) =>
              update.mutate(
                { id: c.id, data: { summary } },
                {
                  onSuccess: () => qc.invalidateQueries({ queryKey: api.getListChaptersQueryKey(projectId) }),
                },
              )
            }
            onUpdateStatus={(status) =>
              update.mutate(
                { id: c.id, data: { status: status as "planned" | "drafted" | "revised" | "locked" } },
                {
                  onSuccess: () => qc.invalidateQueries({ queryKey: api.getListChaptersQueryKey(projectId) }),
                },
              )
            }
            onGenerate={(depth, instructions) =>
              generate.mutate(
                { id: c.id, data: { depth, instructions: instructions || undefined } },
                {
                  onSuccess: () => {
                    toast.success("Chapter draft generated — auditing continuity…");
                    qc.invalidateQueries({ queryKey: api.getListChaptersQueryKey(projectId) });
                    qc.invalidateQueries({ queryKey: api.getListScenesQueryKey(c.id) });
                    audit.mutate(
                      { id: c.id },
                      {
                        onSuccess: (res) => {
                          const n = res.warnings?.length ?? 0;
                          if (n === 0) {
                            toast.success("Continuity audit: chapter is clean");
                          } else {
                            toast.warning(
                              `Continuity audit: ${n} new warning${n === 1 ? "" : "s"} for this chapter`,
                            );
                          }
                          qc.invalidateQueries({
                            queryKey: api.getListContinuityWarningsQueryKey(projectId),
                          });
                        },
                        onError: (e) =>
                          toast.error(`Auto-audit failed: ${String(e)}`),
                      },
                    );
                  },
                  onError: (e) => toast.error(String(e)),
                },
              )
            }
            generating={generate.isPending || audit.isPending}
            projectId={projectId}
            onBeatSheet={(sceneCount, instructions, replaceExisting) =>
              beatSheet.mutate(
                { id: c.id, data: { sceneCount, instructions: instructions || undefined, replaceExisting } },
                {
                  onSuccess: (res) => {
                    toast.success(`Beat-sheet created — ${res.scenes.length} scenes`);
                    qc.invalidateQueries({ queryKey: api.getListScenesQueryKey(c.id) });
                  },
                  onError: (e) => toast.error(String(e)),
                },
              )
            }
            beatSheetPending={beatSheet.isPending}
          />
        ))}
        {chapters.length === 0 && (
          <p className="text-sm text-muted-foreground">No chapters yet. Add your first chapter above.</p>
        )}
      </div>
    </div>
  );
}

function ChapterRow({
  chapter,
  isFirst,
  isLast,
  onMove,
  onDelete,
  onUpdateTitle,
  onUpdateSummary,
  onUpdateStatus,
  onGenerate,
  generating,
  projectId,
  onBeatSheet,
  beatSheetPending,
}: {
  chapter: { id: number; title: string; orderIndex: number; summary?: string | null; status: string };
  isFirst: boolean;
  isLast: boolean;
  onMove: (id: number, dir: -1 | 1) => void;
  onDelete: () => void;
  onUpdateTitle: (title: string) => void;
  onUpdateSummary: (summary: string) => void;
  onUpdateStatus: (status: string) => void;
  onGenerate: (depth: "light" | "standard" | "deep", instructions: string) => void;
  generating: boolean;
  projectId: number;
  onBeatSheet: (sceneCount: number, instructions: string, replaceExisting: boolean) => void;
  beatSheetPending: boolean;
}) {
  const [depth, setDepth] = useState<"light" | "standard" | "deep">("standard");
  const [instructions, setInstructions] = useState("");
  const [sceneCount, setSceneCount] = useState(5);
  const [replaceExisting, setReplaceExisting] = useState(false);
  const sceneList = useQuery({
    ...api.getListScenesQueryOptions(chapter.id),
    enabled: !!chapter.id,
  });

  return (
    <Card>
      <CardContent className="pt-4 space-y-3">
        <div className="flex items-center gap-2">
          <div className="flex flex-col">
            <Button variant="ghost" size="icon" disabled={isFirst} onClick={() => onMove(chapter.id, -1)}>
              <GripVertical className="h-3 w-3" />
            </Button>
          </div>
          <span className="text-xs text-muted-foreground w-8">#{chapter.orderIndex + 1}</span>
          <Input
            defaultValue={chapter.title}
            onBlur={(e) => e.target.value !== chapter.title && onUpdateTitle(e.target.value)}
            className="font-semibold"
          />
          <Select defaultValue={chapter.status} onValueChange={onUpdateStatus}>
            <SelectTrigger className="w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="planned">Planned</SelectItem>
              <SelectItem value="drafted">Drafted</SelectItem>
              <SelectItem value="revised">Revised</SelectItem>
              <SelectItem value="locked">Locked</SelectItem>
            </SelectContent>
          </Select>
          <div className="flex flex-col gap-1">
            <Button variant="ghost" size="sm" disabled={isFirst} onClick={() => onMove(chapter.id, -1)}>
              ↑
            </Button>
            <Button variant="ghost" size="sm" disabled={isLast} onClick={() => onMove(chapter.id, 1)}>
              ↓
            </Button>
          </div>
          <Button variant="ghost" size="icon" onClick={() => confirm(`Delete chapter "${chapter.title}"?`) && onDelete()}>
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>

        <Textarea
          defaultValue={chapter.summary ?? ""}
          placeholder="Chapter summary / intent"
          rows={2}
          onBlur={(e) => e.target.value !== (chapter.summary ?? "") && onUpdateSummary(e.target.value)}
        />

        <div className="flex items-end gap-2">
          <div className="w-32">
            <Label className="text-xs">Depth</Label>
            <Select value={depth} onValueChange={(v) => setDepth(v as "light" | "standard" | "deep")}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="light">Light</SelectItem>
                <SelectItem value="standard">Standard</SelectItem>
                <SelectItem value="deep">Deep</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex-1">
            <Label className="text-xs">Instructions (optional)</Label>
            <Input
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Specific guidance for generation"
            />
          </div>
          <Button onClick={() => onGenerate(depth, instructions)} disabled={generating}>
            <Sparkles className="h-4 w-4 mr-2" />
            {generating ? "Generating..." : "Generate Draft"}
          </Button>
        </div>

        <div className="flex items-end gap-2 pt-1">
          <div className="w-28">
            <Label className="text-xs">Scenes</Label>
            <Input
              type="number"
              min={2}
              max={12}
              value={sceneCount}
              onChange={(e) => setSceneCount(Number(e.target.value) || 5)}
            />
          </div>
          <div className="flex items-center gap-1 pb-2">
            <input
              id={`replace-${chapter.id}`}
              type="checkbox"
              checked={replaceExisting}
              onChange={(e) => setReplaceExisting(e.target.checked)}
            />
            <Label htmlFor={`replace-${chapter.id}`} className="text-xs">
              Replace existing
            </Label>
          </div>
          <Button
            variant="outline"
            onClick={() => onBeatSheet(sceneCount, instructions, replaceExisting)}
            disabled={beatSheetPending}
            className="ml-auto"
          >
            <ListTree className="h-4 w-4 mr-2" />
            {beatSheetPending ? "Building..." : "Generate beat-sheet"}
          </Button>
        </div>

        {sceneList.data && sceneList.data.length > 0 && (
          <div className="space-y-1 pt-2 border-t">
            <p className="text-xs text-muted-foreground mb-1">Scenes</p>
            {sceneList.data.map((s) => (
              <Link
                key={s.id}
                href={`/projects/${projectId}/chapters/${chapter.id}/scenes/${s.id}`}
                className="block text-sm py-1 px-2 rounded hover-elevate flex items-center gap-2"
              >
                <FileText className="h-3 w-3" />
                <span>#{s.orderIndex + 1} {s.title}</span>
                <span className="ml-auto text-xs text-muted-foreground">{s.status}</span>
              </Link>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

