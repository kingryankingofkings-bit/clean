import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as api from "@workspace/api-client-react";
import { useProjectId } from "@/lib/project";
import { useListChapters } from "@/lib/queries";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Plus, Trash2, RefreshCcw, Sparkles, BookText } from "lucide-react";
import { toast } from "sonner";

const ANALYSIS_KINDS: api.ManuscriptAnalysisKind[] = [
  "pacing",
  "pov",
  "sensory",
  "repetition",
  "stakes",
  "horror",
];

const STRUCTURE_TEMPLATES: api.SeedStructureBodyTemplate[] = [
  "save-the-cat",
  "heros-journey",
  "seven-point",
  "three-act",
];

export default function Workshop() {
  const projectId = useProjectId();
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Workshop</h1>
        <p className="text-sm text-muted-foreground">
          Audits, ledgers, structure overlay, glossary, and subplot tracking.
        </p>
      </div>
      <Tabs defaultValue="analyses">
        <TabsList className="flex flex-wrap">
          <TabsTrigger value="analyses">Analyses</TabsTrigger>
          <TabsTrigger value="foreshadowing">Foreshadowing</TabsTrigger>
          <TabsTrigger value="reader-knowledge">Reader Knowledge</TabsTrigger>
          <TabsTrigger value="subplots">Subplots</TabsTrigger>
          <TabsTrigger value="structure">Structure</TabsTrigger>
          <TabsTrigger value="glossary">Glossary</TabsTrigger>
        </TabsList>
        <TabsContent value="analyses">
          <AnalysesTab projectId={projectId} />
        </TabsContent>
        <TabsContent value="foreshadowing">
          <ForeshadowingTab projectId={projectId} />
        </TabsContent>
        <TabsContent value="reader-knowledge">
          <ReaderKnowledgeTab projectId={projectId} />
        </TabsContent>
        <TabsContent value="subplots">
          <SubplotsTab projectId={projectId} />
        </TabsContent>
        <TabsContent value="structure">
          <StructureTab projectId={projectId} />
        </TabsContent>
        <TabsContent value="glossary">
          <GlossaryTab projectId={projectId} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

/* ---------------- Analyses ---------------- */

function AnalysesTab({ projectId }: { projectId: number }) {
  const qc = useQueryClient();
  const chaptersQ = useListChapters(projectId);
  const listQ = useQuery(api.getListManuscriptAnalysesQueryOptions(projectId));
  const run = api.useRunManuscriptAnalysis();
  const [kind, setKind] = useState<api.ManuscriptAnalysisKind>("pacing");
  const [chapterId, setChapterId] = useState<string>("all");
  const [instructions, setInstructions] = useState("");

  const onRun = () => {
    run.mutate(
      {
        id: projectId,
        kind,
        data: {
          chapterId: chapterId === "all" ? null : Number(chapterId),
          instructions: instructions || undefined,
        },
      },
      {
        onSuccess: () => {
          toast.success(`${kind} analysis complete`);
          qc.invalidateQueries({ queryKey: api.getListManuscriptAnalysesQueryKey(projectId) });
        },
        onError: (e) => toast.error(String(e)),
      },
    );
  };

  const chapters = chaptersQ.data ?? [];
  const analyses = listQ.data ?? [];

  return (
    <div className="space-y-4 mt-3">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Run analysis</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <Label className="text-xs">Kind</Label>
              <Select value={kind} onValueChange={(v) => setKind(v as api.ManuscriptAnalysisKind)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {ANALYSIS_KINDS.map((k) => (
                    <SelectItem key={k} value={k}>{k}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Scope</Label>
              <Select value={chapterId} onValueChange={setChapterId}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Whole manuscript</SelectItem>
                  {chapters.map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>
                      Ch {c.orderIndex + 1} — {c.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="md:col-span-1">
              <Label className="text-xs">Instructions (optional)</Label>
              <Input value={instructions} onChange={(e) => setInstructions(e.target.value)} />
            </div>
          </div>
          <Button onClick={onRun} disabled={run.isPending}>
            <Sparkles className="h-4 w-4 mr-2" />
            {run.isPending ? "Analyzing..." : "Run analysis"}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">Recent analyses</CardTitle>
          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              qc.invalidateQueries({ queryKey: api.getListManuscriptAnalysesQueryKey(projectId) })
            }
          >
            <RefreshCcw className="h-3 w-3 mr-1" /> Refresh
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {analyses.length === 0 && (
            <p className="text-sm text-muted-foreground">No analyses yet. Run one above.</p>
          )}
          {analyses.map((a) => (
            <div key={a.id} className="border rounded-md p-3 space-y-1">
              <div className="flex items-center gap-2 text-sm">
                <Badge>{a.kind}</Badge>
                {a.chapterId && (
                  <span className="text-xs text-muted-foreground">
                    Ch {chapters.find((c) => c.id === a.chapterId)?.orderIndex ?? "?"}
                  </span>
                )}
                <span className="ml-auto text-xs text-muted-foreground">
                  {new Date(a.generatedAt).toLocaleString()}
                </span>
              </div>
              <pre className="text-xs whitespace-pre-wrap font-sans bg-muted/40 p-2 rounded max-h-72 overflow-y-auto">
                {JSON.stringify(a.content, null, 2)}
              </pre>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

/* ---------------- Foreshadowing ---------------- */

function ForeshadowingTab({ projectId }: { projectId: number }) {
  const qc = useQueryClient();
  const listQ = useQuery(api.getListForeshadowingQueryOptions(projectId));
  const create = api.useCreateForeshadowing();
  const update = api.useUpdateForeshadowing();
  const del = api.useDeleteForeshadowing();
  const scan = api.useScanForeshadowing();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [kind, setKind] = useState<api.CreateForeshadowingBodyKind>("setup");

  const items = (listQ.data ?? []).slice().sort((a, b) => a.id - b.id);

  const invalidate = () =>
    qc.invalidateQueries({ queryKey: api.getListForeshadowingQueryKey(projectId) });

  return (
    <div className="space-y-4 mt-3">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">Add item</CardTitle>
          <Button
            variant="outline"
            size="sm"
            disabled={scan.isPending}
            onClick={() =>
              scan.mutate(
                { id: projectId },
                {
                  onSuccess: () => {
                    toast.success("Scan complete");
                    invalidate();
                  },
                  onError: (e) => toast.error(String(e)),
                },
              )
            }
          >
            <Sparkles className="h-3 w-3 mr-1" /> {scan.isPending ? "Scanning..." : "AI scan manuscript"}
          </Button>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            <Input placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
            <Select value={kind} onValueChange={(v) => setKind(v as api.CreateForeshadowingBodyKind)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="setup">setup</SelectItem>
                <SelectItem value="payoff">payoff</SelectItem>
                <SelectItem value="chekhov">chekhov</SelectItem>
              </SelectContent>
            </Select>
            <Button
              onClick={() => {
                if (!title.trim()) { toast.error("Title required"); return; }
                create.mutate(
                  { id: projectId, data: { title, body: body || undefined, kind } },
                  {
                    onSuccess: () => {
                      toast.success("Added");
                      setTitle("");
                      setBody("");
                      invalidate();
                    },
                    onError: (e) => toast.error(String(e)),
                  },
                );
              }}
              disabled={create.isPending}
            >
              <Plus className="h-4 w-4 mr-2" /> Add
            </Button>
          </div>
          <Textarea
            placeholder="Body / details"
            rows={2}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
        </CardContent>
      </Card>

      <div className="space-y-2">
        {items.length === 0 && (
          <p className="text-sm text-muted-foreground">No foreshadowing items yet.</p>
        )}
        {items.map((it) => (
          <Card key={it.id}>
            <CardContent className="pt-3 space-y-2">
              <div className="flex items-center gap-2">
                <Badge variant={it.status === "open" ? "default" : "secondary"}>{it.status}</Badge>
                <Badge variant="outline">{it.kind}</Badge>
                <Input
                  defaultValue={it.title}
                  className="font-semibold"
                  onBlur={(e) =>
                    e.target.value !== it.title &&
                    update.mutate(
                      { id: it.id, data: { title: e.target.value } },
                      { onSuccess: invalidate },
                    )
                  }
                />
                <Select
                  defaultValue={it.status}
                  onValueChange={(v) =>
                    update.mutate(
                      { id: it.id, data: { status: v as api.UpdateForeshadowingBodyStatus } },
                      { onSuccess: invalidate },
                    )
                  }
                >
                  <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="open">open</SelectItem>
                    <SelectItem value="paid">paid</SelectItem>
                    <SelectItem value="broken">broken</SelectItem>
                    <SelectItem value="dropped">dropped</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() =>
                    confirm("Delete this item?") &&
                    del.mutate({ id: it.id }, { onSuccess: invalidate })
                  }
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
              <Textarea
                rows={2}
                defaultValue={it.body}
                placeholder="Body"
                onBlur={(e) =>
                  e.target.value !== it.body &&
                  update.mutate(
                    { id: it.id, data: { body: e.target.value } },
                    { onSuccess: invalidate },
                  )
                }
              />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

/* ---------------- Reader Knowledge ---------------- */

function ReaderKnowledgeTab({ projectId }: { projectId: number }) {
  const qc = useQueryClient();
  const listQ = useQuery(api.getListReaderKnowledgeQueryOptions(projectId));
  const create = api.useCreateReaderKnowledge();
  const update = api.useUpdateReaderKnowledge();
  const del = api.useDeleteReaderKnowledge();
  const [label, setLabel] = useState("");
  const [body, setBody] = useState("");

  const items = (listQ.data ?? []).slice().sort((a, b) => a.id - b.id);

  const invalidate = () =>
    qc.invalidateQueries({ queryKey: api.getListReaderKnowledgeQueryKey(projectId) });

  return (
    <div className="space-y-4 mt-3">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Add fact / reveal</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <Input placeholder="Label (e.g. 'killer is the doctor')" value={label} onChange={(e) => setLabel(e.target.value)} />
          <Textarea placeholder="Body" rows={2} value={body} onChange={(e) => setBody(e.target.value)} />
          <Button
            onClick={() => {
              if (!label.trim()) { toast.error("Label required"); return; }
              create.mutate(
                { id: projectId, data: { label, body: body || undefined } },
                {
                  onSuccess: () => {
                    toast.success("Added");
                    setLabel("");
                    setBody("");
                    invalidate();
                  },
                  onError: (e) => toast.error(String(e)),
                },
              );
            }}
            disabled={create.isPending}
          >
            <Plus className="h-4 w-4 mr-2" /> Add
          </Button>
        </CardContent>
      </Card>

      <div className="space-y-2">
        {items.length === 0 && (
          <p className="text-sm text-muted-foreground">No reader-knowledge entries yet.</p>
        )}
        {items.map((it) => (
          <Card key={it.id}>
            <CardContent className="pt-3 space-y-2">
              <div className="flex items-center gap-2">
                <Badge>{it.status}</Badge>
                <Input
                  defaultValue={it.label}
                  className="font-semibold"
                  onBlur={(e) =>
                    e.target.value !== it.label &&
                    update.mutate(
                      { id: it.id, data: { label: e.target.value } },
                      { onSuccess: invalidate },
                    )
                  }
                />
                <Select
                  defaultValue={it.status}
                  onValueChange={(v) =>
                    update.mutate(
                      { id: it.id, data: { status: v as api.UpdateReaderKnowledgeBodyStatus } },
                      { onSuccess: invalidate },
                    )
                  }
                >
                  <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="hidden">hidden</SelectItem>
                    <SelectItem value="revealed">revealed</SelectItem>
                    <SelectItem value="resolved">resolved</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() =>
                    confirm("Delete this item?") &&
                    del.mutate({ id: it.id }, { onSuccess: invalidate })
                  }
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
              <Textarea
                rows={2}
                defaultValue={it.body}
                placeholder="Body"
                onBlur={(e) =>
                  e.target.value !== it.body &&
                  update.mutate(
                    { id: it.id, data: { body: e.target.value } },
                    { onSuccess: invalidate },
                  )
                }
              />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

/* ---------------- Subplots (uses plotlines) ---------------- */

function SubplotsTab({ projectId }: { projectId: number }) {
  const qc = useQueryClient();
  const plotlinesQ = useQuery(api.getListPlotlinesQueryOptions(projectId));
  const chaptersQ = useListChapters(projectId);
  const update = api.useUpdatePlotline();

  const lines = (plotlinesQ.data ?? []).slice().sort((a, b) => b.importance - a.importance || a.id - b.id);
  const chapters = chaptersQ.data ?? [];

  const invalidate = () =>
    qc.invalidateQueries({ queryKey: api.getListPlotlinesQueryKey(projectId) });

  const renderChSelect = (
    line: api.Plotline,
    field: "enterChapterId" | "midpointChapterId" | "resolveChapterId",
    current: number | null | undefined,
  ) => (
    <Select
      value={current ? String(current) : "none"}
      onValueChange={(v) =>
        update.mutate(
          { id: line.id, data: { [field]: v === "none" ? null : Number(v) } as api.UpdatePlotlineBody },
          { onSuccess: invalidate },
        )
      }
    >
      <SelectTrigger className="h-7 text-xs"><SelectValue placeholder="—" /></SelectTrigger>
      <SelectContent>
        <SelectItem value="none">—</SelectItem>
        {chapters.map((c) => (
          <SelectItem key={c.id} value={String(c.id)}>Ch {c.orderIndex + 1}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  return (
    <div className="space-y-3 mt-3">
      <p className="text-sm text-muted-foreground">
        Map each plotline to its enter / midpoint / resolve / payoff chapters. Manage plotlines themselves on the Plot page.
      </p>
      {lines.length === 0 && (
        <p className="text-sm text-muted-foreground">No plotlines yet — add some on the Plot page.</p>
      )}
      <div className="space-y-2">
        {lines.map((line) => (
          <Card key={line.id}>
            <CardContent className="pt-3 space-y-2">
              <div className="flex items-center gap-2">
                <Badge variant="outline">{line.kind}</Badge>
                <Badge variant="secondary">{line.status}</Badge>
                <span className="font-semibold">{line.name}</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-xs">
                <div>
                  <Label className="text-[11px]">Enter</Label>
                  {renderChSelect(line, "enterChapterId", line.enterChapterId)}
                </div>
                <div>
                  <Label className="text-[11px]">Midpoint</Label>
                  {renderChSelect(line, "midpointChapterId", line.midpointChapterId)}
                </div>
                <div>
                  <Label className="text-[11px]">Resolve</Label>
                  {renderChSelect(line, "resolveChapterId", line.resolveChapterId)}
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

/* ---------------- Structure ---------------- */

function StructureTab({ projectId }: { projectId: number }) {
  const qc = useQueryClient();
  const structQ = useQuery(api.getGetStoryStructureQueryOptions(projectId));
  const chaptersQ = useListChapters(projectId);
  const updateStruct = api.useUpdateStoryStructure();
  const seed = api.useSeedStoryStructure();
  const [seedTpl, setSeedTpl] = useState<api.SeedStructureBodyTemplate>("save-the-cat");

  const data = structQ.data;
  const chapters = chaptersQ.data ?? [];

  const invalidate = () =>
    qc.invalidateQueries({ queryKey: api.getGetStoryStructureQueryKey(projectId) });

  const onUpdateBeats = (beats: api.StoryStructureBeat[]) => {
    if (!data) return;
    updateStruct.mutate(
      {
        id: projectId,
        data: {
          template: data.template as api.UpdateStoryStructureBodyTemplate,
          beats,
          notes: data.notes,
        },
      },
      { onSuccess: invalidate, onError: (e) => toast.error(String(e)) },
    );
  };

  const beats = data?.beats ?? [];

  return (
    <div className="space-y-3 mt-3">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Story-structure overlay</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <Label className="text-xs">Seed template</Label>
              <Select value={seedTpl} onValueChange={(v) => setSeedTpl(v as api.SeedStructureBodyTemplate)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {STRUCTURE_TEMPLATES.map((t) => (
                    <SelectItem key={t} value={t}>{t}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button
              onClick={() =>
                seed.mutate(
                  { id: projectId, data: { template: seedTpl } },
                  { onSuccess: invalidate, onError: (e) => toast.error(String(e)) },
                )
              }
              disabled={seed.isPending}
            >
              <BookText className="h-4 w-4 mr-2" /> Seed beats
            </Button>
          </div>
          {beats.length === 0 && (
            <p className="text-sm text-muted-foreground">No beats yet — seed a template above.</p>
          )}
          {beats.map((b, i) => (
            <div key={i} className="border rounded p-2 space-y-2">
              <div className="flex items-center gap-2">
                <Input
                  defaultValue={b.name}
                  className="font-semibold"
                  onBlur={(e) =>
                    e.target.value !== b.name &&
                    onUpdateBeats(beats.map((x, j) => (i === j ? { ...x, name: e.target.value } : x)))
                  }
                />
                <Input
                  type="number"
                  min={0}
                  max={100}
                  className="w-20"
                  defaultValue={b.targetPercent ?? 0}
                  onBlur={(e) =>
                    onUpdateBeats(
                      beats.map((x, j) => (i === j ? { ...x, targetPercent: Number(e.target.value) || 0 } : x)),
                    )
                  }
                />
                <span className="text-xs text-muted-foreground">%</span>
                <Select
                  value={b.chapterId ? String(b.chapterId) : "none"}
                  onValueChange={(v) =>
                    onUpdateBeats(
                      beats.map((x, j) => (i === j ? { ...x, chapterId: v === "none" ? null : Number(v) } : x)),
                    )
                  }
                >
                  <SelectTrigger className="w-32 text-xs"><SelectValue placeholder="Chapter" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">—</SelectItem>
                    {chapters.map((c) => (
                      <SelectItem key={c.id} value={String(c.id)}>Ch {c.orderIndex + 1}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => onUpdateBeats(beats.filter((_, j) => j !== i))}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
              <Textarea
                rows={2}
                defaultValue={b.description ?? ""}
                placeholder="Beat description"
                onBlur={(e) =>
                  e.target.value !== (b.description ?? "") &&
                  onUpdateBeats(beats.map((x, j) => (i === j ? { ...x, description: e.target.value } : x)))
                }
              />
            </div>
          ))}
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              onUpdateBeats([...beats, { name: "New beat", description: "", chapterId: null, targetPercent: 50 }])
            }
          >
            <Plus className="h-4 w-4 mr-1" /> Add beat
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

/* ---------------- Glossary ---------------- */

function GlossaryTab({ projectId }: { projectId: number }) {
  const qc = useQueryClient();
  const listQ = useQuery(api.getListGlossaryQueryOptions(projectId));
  const create = api.useCreateGlossaryEntry();
  const update = api.useUpdateGlossaryEntry();
  const del = api.useDeleteGlossaryEntry();
  const extract = api.useExtractGlossary();

  const [term, setTerm] = useState("");
  const [pron, setPron] = useState("");
  const [meaning, setMeaning] = useState("");
  const [kind, setKind] = useState<api.CreateGlossaryEntryBodyKind>("term");

  const items = useMemo(
    () => (listQ.data ?? []).slice().sort((a, b) => a.term.localeCompare(b.term)),
    [listQ.data],
  );

  const invalidate = () =>
    qc.invalidateQueries({ queryKey: api.getListGlossaryQueryKey(projectId) });

  return (
    <div className="space-y-4 mt-3">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">Add term</CardTitle>
          <Button
            variant="outline"
            size="sm"
            disabled={extract.isPending}
            onClick={() =>
              extract.mutate(
                { id: projectId },
                {
                  onSuccess: () => {
                    toast.success("Extraction complete");
                    invalidate();
                  },
                  onError: (e) => toast.error(String(e)),
                },
              )
            }
          >
            <Sparkles className="h-3 w-3 mr-1" /> {extract.isPending ? "Extracting..." : "AI extract from manuscript"}
          </Button>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
            <Input placeholder="Term" value={term} onChange={(e) => setTerm(e.target.value)} />
            <Input placeholder="Pronunciation" value={pron} onChange={(e) => setPron(e.target.value)} />
            <Select value={kind} onValueChange={(v) => setKind(v as api.CreateGlossaryEntryBodyKind)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="term">term</SelectItem>
                <SelectItem value="name">name</SelectItem>
                <SelectItem value="place">place</SelectItem>
                <SelectItem value="tech">tech</SelectItem>
                <SelectItem value="concept">concept</SelectItem>
              </SelectContent>
            </Select>
            <Button
              onClick={() => {
                if (!term.trim()) { toast.error("Term required"); return; }
                create.mutate(
                  { id: projectId, data: { term, pronunciation: pron || undefined, meaning: meaning || undefined, kind } },
                  {
                    onSuccess: () => {
                      toast.success("Added");
                      setTerm("");
                      setPron("");
                      setMeaning("");
                      invalidate();
                    },
                    onError: (e) => toast.error(String(e)),
                  },
                );
              }}
              disabled={create.isPending}
            >
              <Plus className="h-4 w-4 mr-2" /> Add
            </Button>
          </div>
          <Textarea
            placeholder="Meaning"
            rows={2}
            value={meaning}
            onChange={(e) => setMeaning(e.target.value)}
          />
        </CardContent>
      </Card>

      <div className="space-y-2">
        {items.length === 0 && (
          <p className="text-sm text-muted-foreground">No glossary entries yet.</p>
        )}
        {items.map((it) => (
          <Card key={it.id}>
            <CardContent className="pt-3 space-y-2">
              <div className="flex items-center gap-2">
                <Badge variant="outline">{it.kind}</Badge>
                <Input
                  defaultValue={it.term}
                  className="font-semibold w-40"
                  onBlur={(e) =>
                    e.target.value !== it.term &&
                    update.mutate({ id: it.id, data: { term: e.target.value } }, { onSuccess: invalidate })
                  }
                />
                <Input
                  defaultValue={it.pronunciation}
                  placeholder="pronunciation"
                  className="w-40 text-xs"
                  onBlur={(e) =>
                    e.target.value !== it.pronunciation &&
                    update.mutate({ id: it.id, data: { pronunciation: e.target.value } }, { onSuccess: invalidate })
                  }
                />
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() =>
                    confirm("Delete this term?") &&
                    del.mutate({ id: it.id }, { onSuccess: invalidate })
                  }
                  className="ml-auto"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
              <Textarea
                rows={2}
                defaultValue={it.meaning}
                placeholder="Meaning"
                onBlur={(e) =>
                  e.target.value !== it.meaning &&
                  update.mutate({ id: it.id, data: { meaning: e.target.value } }, { onSuccess: invalidate })
                }
              />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
