import { useState, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import * as api from "@workspace/api-client-react";
import { useProjectId } from "@/lib/project";
import { useGetPlotArchitecture, useListPlotlines } from "@/lib/queries";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Trash2, Plus, Sparkles, Save } from "lucide-react";
import { toast } from "sonner";

const ARCH_FIELDS: Array<{ key: keyof api.PlotArchitectureContent; label: string; rows?: number }> = [
  { key: "masterPlot", label: "Master Plot", rows: 4 },
  { key: "actStructure", label: "Act Structure", rows: 3 },
  { key: "stakesLadder", label: "Stakes Ladder", rows: 3 },
  { key: "characterArcMap", label: "Character Arc Map", rows: 3 },
  { key: "mysteryMap", label: "Mystery Map", rows: 3 },
  { key: "revealMap", label: "Reveal Map", rows: 3 },
  { key: "redHerrings", label: "Red Herrings", rows: 2 },
  { key: "foreshadowing", label: "Foreshadowing", rows: 3 },
  { key: "escalationMap", label: "Escalation Map", rows: 2 },
  { key: "climaxArchitecture", label: "Climax Architecture", rows: 3 },
  { key: "endingLogic", label: "Ending Logic", rows: 3 },
  { key: "aftermathMap", label: "Aftermath Map", rows: 2 },
  { key: "setPieces", label: "Set Pieces", rows: 3 },
];

export default function Plot() {
  const projectId = useProjectId();
  const qc = useQueryClient();
  const archQ = useGetPlotArchitecture(projectId);
  const plotlinesQ = useListPlotlines(projectId);
  const updateArch = api.useUpdatePlotArchitecture();
  const createPL = api.useCreatePlotline();
  const updatePL = api.useUpdatePlotline();
  const deletePL = api.useDeletePlotline();
  const masterOutline = api.useGenerateMasterOutline();

  const [content, setContent] = useState<api.PlotArchitectureContent>({});

  useEffect(() => {
    if (archQ.data?.content) setContent(archQ.data.content);
  }, [archQ.data]);

  const onSaveArch = () => {
    updateArch.mutate(
      { id: projectId, data: { content } },
      {
        onSuccess: () => {
          toast.success("Architecture saved");
          qc.invalidateQueries({ queryKey: api.getGetPlotArchitectureQueryKey(projectId) });
        },
        onError: (e) => toast.error(String(e)),
      },
    );
  };

  const [newPL, setNewPL] = useState({ name: "", kind: "main", summary: "" });
  const onCreatePL = () => {
    if (!newPL.name.trim()) {
      toast.error("Name required");
      return;
    }
    createPL.mutate(
      { id: projectId, data: { name: newPL.name, kind: newPL.kind, summary: newPL.summary } },
      {
        onSuccess: () => {
          toast.success("Plotline created");
          setNewPL({ name: "", kind: "main", summary: "" });
          qc.invalidateQueries({ queryKey: api.getListPlotlinesQueryKey(projectId) });
        },
        onError: (e) => toast.error(String(e)),
      },
    );
  };

  const onMasterOutline = () => {
    masterOutline.mutate(
      { id: projectId },
      {
        onSuccess: () => {
          toast.success("Master outline generated");
          qc.invalidateQueries({ queryKey: api.getListPlotlinesQueryKey(projectId) });
          qc.invalidateQueries({ queryKey: api.getListChaptersQueryKey(projectId) });
        },
        onError: (e) => toast.error(String(e)),
      },
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Plot</h1>
          <p className="text-sm text-muted-foreground">
            Architecture, plotlines, and master outline generation.
          </p>
        </div>
        <Button onClick={onMasterOutline} disabled={masterOutline.isPending}>
          <Sparkles className="h-4 w-4 mr-2" />
          {masterOutline.isPending ? "Generating..." : "Generate Master Outline"}
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Plot Architecture</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {ARCH_FIELDS.map(({ key, label, rows }) => (
            <div key={key}>
              <Label>{label}</Label>
              <Textarea
                value={(content[key] as string) ?? ""}
                onChange={(e) => setContent({ ...content, [key]: e.target.value })}
                rows={rows ?? 3}
              />
            </div>
          ))}
          <Button onClick={onSaveArch} disabled={updateArch.isPending}>
            <Save className="h-4 w-4 mr-2" />
            Save Architecture
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Plotlines</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-2 items-end border rounded-md p-3">
            <div className="flex-1">
              <Label>Name</Label>
              <Input value={newPL.name} onChange={(e) => setNewPL({ ...newPL, name: e.target.value })} />
            </div>
            <div className="w-40">
              <Label>Kind</Label>
              <Select value={newPL.kind} onValueChange={(v) => setNewPL({ ...newPL, kind: v })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="main">Main</SelectItem>
                  <SelectItem value="subplot">Subplot</SelectItem>
                  <SelectItem value="character">Character</SelectItem>
                  <SelectItem value="theme">Theme</SelectItem>
                  <SelectItem value="mystery">Mystery</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex-1">
              <Label>Summary</Label>
              <Input value={newPL.summary} onChange={(e) => setNewPL({ ...newPL, summary: e.target.value })} />
            </div>
            <Button onClick={onCreatePL} disabled={createPL.isPending}>
              <Plus className="h-4 w-4 mr-2" />
              Add
            </Button>
          </div>

          <div className="space-y-2">
            {(plotlinesQ.data ?? []).map((pl) => (
              <div key={pl.id} className="border rounded-md p-3 space-y-2">
                <div className="flex items-start gap-2">
                  <Input
                    defaultValue={pl.name}
                    onBlur={(e) => {
                      if (e.target.value !== pl.name) {
                        updatePL.mutate(
                          { id: pl.id, data: { name: e.target.value } },
                          {
                            onSuccess: () =>
                              qc.invalidateQueries({ queryKey: api.getListPlotlinesQueryKey(projectId) }),
                          },
                        );
                      }
                    }}
                    className="font-semibold"
                  />
                  <Select
                    defaultValue={pl.kind}
                    onValueChange={(v) =>
                      updatePL.mutate(
                        { id: pl.id, data: { kind: v } },
                        {
                          onSuccess: () =>
                            qc.invalidateQueries({ queryKey: api.getListPlotlinesQueryKey(projectId) }),
                        },
                      )
                    }
                  >
                    <SelectTrigger className="w-32">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="main">Main</SelectItem>
                      <SelectItem value="subplot">Subplot</SelectItem>
                      <SelectItem value="character">Character</SelectItem>
                      <SelectItem value="theme">Theme</SelectItem>
                      <SelectItem value="mystery">Mystery</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => {
                      if (!confirm(`Delete plotline "${pl.name}"?`)) return;
                      deletePL.mutate(
                        { id: pl.id },
                        {
                          onSuccess: () =>
                            qc.invalidateQueries({ queryKey: api.getListPlotlinesQueryKey(projectId) }),
                        },
                      );
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
                <Textarea
                  defaultValue={pl.summary ?? ""}
                  rows={2}
                  placeholder="Summary"
                  onBlur={(e) => {
                    if (e.target.value !== (pl.summary ?? "")) {
                      updatePL.mutate(
                        { id: pl.id, data: { summary: e.target.value } },
                        {
                          onSuccess: () =>
                            qc.invalidateQueries({ queryKey: api.getListPlotlinesQueryKey(projectId) }),
                        },
                      );
                    }
                  }}
                />
              </div>
            ))}
            {(plotlinesQ.data ?? []).length === 0 && (
              <p className="text-sm text-muted-foreground">No plotlines yet.</p>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
