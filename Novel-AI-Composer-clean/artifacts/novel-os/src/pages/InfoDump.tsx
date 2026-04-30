import { useState } from "react";
import * as api from "@workspace/api-client-react";
import {
  useListInfoDumps,
  useGetInfoDumpDigest,
} from "@/lib/queries";
import { useProjectId } from "@/lib/project";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Inbox, Plus, Sparkles, Trash2, Pencil } from "lucide-react";

export default function InfoDump() {
  const projectId = useProjectId();
  const qc = useQueryClient();
  const dumpsQ = useListInfoDumps(projectId);
  const digestQ = useGetInfoDumpDigest(projectId);
  const create = api.useCreateInfoDump();
  const update = api.useUpdateInfoDump();
  const del = api.useDeleteInfoDump();
  const compile = api.useCompileInfoDumps();

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<api.InfoDump | null>(null);
  const [title, setTitle] = useState("");
  const [source, setSource] = useState("");
  const [occurredAt, setOccurredAt] = useState("");
  const [content, setContent] = useState("");

  const reset = () => {
    setEditing(null);
    setTitle("");
    setSource("");
    setOccurredAt("");
    setContent("");
  };

  const openNew = () => {
    reset();
    setOpen(true);
  };
  const openEdit = (d: api.InfoDump) => {
    setEditing(d);
    setTitle(d.title ?? "");
    setSource(d.source ?? "");
    setOccurredAt(d.occurredAt ? d.occurredAt.slice(0, 10) : "");
    setContent(d.content);
    setOpen(true);
  };

  const onSave = () => {
    if (!content.trim()) {
      toast.error("Content required");
      return;
    }
    const occurredIso = occurredAt
      ? new Date(`${occurredAt}T00:00:00Z`).toISOString()
      : null;
    if (editing) {
      update.mutate(
        {
          id: editing.id,
          data: {
            title: title || undefined,
            source: source || undefined,
            occurredAt: occurredIso,
            content,
          },
        },
        {
          onSuccess: () => {
            toast.success("Updated");
            setOpen(false);
            reset();
            qc.invalidateQueries({
              queryKey: api.getListInfoDumpsQueryKey(projectId),
            });
          },
          onError: (e) => toast.error((e as Error).message ?? "Save failed"),
        },
      );
    } else {
      create.mutate(
        {
          id: projectId,
          data: {
            title: title || undefined,
            source: source || undefined,
            occurredAt: occurredIso,
            content,
          },
        },
        {
          onSuccess: () => {
            toast.success("Saved");
            setOpen(false);
            reset();
            qc.invalidateQueries({
              queryKey: api.getListInfoDumpsQueryKey(projectId),
            });
          },
          onError: (e) => toast.error((e as Error).message ?? "Create failed"),
        },
      );
    }
  };

  const onDelete = (id: number) => {
    if (!confirm("Delete this info dump?")) return;
    del.mutate(
      { id },
      {
        onSuccess: () => {
          toast.success("Deleted");
          qc.invalidateQueries({
            queryKey: api.getListInfoDumpsQueryKey(projectId),
          });
        },
      },
    );
  };

  const onCompile = () => {
    compile.mutate(
      { id: projectId },
      {
        onSuccess: () => {
          toast.success("Chronological digest compiled");
          qc.invalidateQueries({
            queryKey: api.getGetInfoDumpDigestQueryKey(projectId),
          });
        },
        onError: (e) => toast.error((e as Error).message ?? "Compile failed"),
      },
    );
  };

  const dumps = dumpsQ.data ?? [];
  const digest = digestQ.data;

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1
            className="text-3xl font-serif tracking-tight flex items-center gap-2"
            data-testid="text-page-title"
          >
            <Inbox className="h-7 w-7" />
            Information dump
          </h1>
          <p className="text-sm text-muted-foreground">
            Capture raw notes, scraps, and ideas as they hit you. Compile them
            into a chronological narrative the AI can reference.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            onClick={onCompile}
            disabled={compile.isPending || dumps.length === 0}
            variant="outline"
            data-testid="button-compile-dumps"
          >
            <Sparkles className="h-4 w-4 mr-1" />
            {compile.isPending ? "Compiling..." : "Compile chronologically"}
          </Button>
          <Button onClick={openNew} data-testid="button-new-dump">
            <Plus className="h-4 w-4 mr-1" /> New dump
          </Button>
        </div>
      </div>

      <Tabs defaultValue="dumps">
        <TabsList>
          <TabsTrigger value="dumps" data-testid="tab-dumps">
            Raw dumps ({dumps.length})
          </TabsTrigger>
          <TabsTrigger value="digest" data-testid="tab-digest">
            Compiled narrative
          </TabsTrigger>
        </TabsList>

        <TabsContent value="dumps" className="pt-4 space-y-3">
          {dumpsQ.isLoading ? (
            <div className="text-muted-foreground">Loading...</div>
          ) : dumps.length === 0 ? (
            <p className="text-muted-foreground">
              No dumps yet. Add the first one above.
            </p>
          ) : (
            dumps.map((d) => (
              <Card key={d.id} data-testid={`card-dump-${d.id}`}>
                <CardHeader>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <CardTitle className="text-base font-serif">
                        {d.title || "(untitled)"}
                      </CardTitle>
                      <CardDescription>
                        {d.occurredAt
                          ? new Date(d.occurredAt)
                              .toISOString()
                              .slice(0, 10)
                          : "undated"}{" "}
                        {d.source ? `· ${d.source}` : ""}
                      </CardDescription>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => openEdit(d)}
                        data-testid={`button-edit-dump-${d.id}`}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => onDelete(d.id)}
                        data-testid={`button-delete-dump-${d.id}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="text-sm whitespace-pre-wrap text-muted-foreground">
                  {d.content.slice(0, 800)}
                  {d.content.length > 800 ? "…" : ""}
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        <TabsContent value="digest" className="pt-4 space-y-3">
          {digestQ.isLoading ? (
            <div className="text-muted-foreground">Loading...</div>
          ) : !digest ? (
            <Card>
              <CardContent className="py-8 text-center text-muted-foreground text-sm">
                No digest yet. Add some dumps and click "Compile chronologically".
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle className="text-base font-serif">
                  Chronological narrative
                </CardTitle>
                <CardDescription>
                  Generated{" "}
                  {new Date(digest.generatedAt).toLocaleString()}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="prose-invert max-w-none whitespace-pre-wrap text-sm">
                  {digest.narrative}
                </div>
                {digest.facts?.length > 0 && (
                  <div>
                    <h3 className="text-xs uppercase tracking-wider text-muted-foreground mb-2">
                      Key facts
                    </h3>
                    <ul className="list-disc list-inside text-sm space-y-1">
                      {digest.facts.map((f, i) => (
                        <li key={i}>{f}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </CardContent>
              <CardFooter>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={onCompile}
                  disabled={compile.isPending}
                  data-testid="button-recompile-dumps"
                >
                  <Sparkles className="h-4 w-4 mr-1" />
                  Recompile
                </Button>
              </CardFooter>
            </Card>
          )}
        </TabsContent>
      </Tabs>

      <Dialog
        open={open}
        onOpenChange={(v) => {
          setOpen(v);
          if (!v) reset();
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Edit info dump" : "New info dump"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Title</Label>
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Optional"
                  data-testid="input-dump-title"
                />
              </div>
              <div className="space-y-1">
                <Label>Source</Label>
                <Input
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                  placeholder="dream, conversation, research..."
                  data-testid="input-dump-source"
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Occurred at (in-story date — optional)</Label>
              <Input
                type="date"
                value={occurredAt}
                onChange={(e) => setOccurredAt(e.target.value)}
                data-testid="input-dump-date"
              />
            </div>
            <div className="space-y-1">
              <Label>Content</Label>
              <Textarea
                rows={10}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Dump the raw thought here..."
                data-testid="input-dump-content"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              onClick={onSave}
              disabled={create.isPending || update.isPending}
              data-testid="button-save-dump"
            >
              {create.isPending || update.isPending ? "Saving..." : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
