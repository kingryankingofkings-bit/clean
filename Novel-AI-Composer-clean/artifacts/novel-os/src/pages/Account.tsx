import { useState } from "react";
import * as api from "@workspace/api-client-react";
import { useListLearnedPreferences } from "@/lib/queries";
import { useProjectId } from "@/lib/project";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Settings as SettingsIcon, Brain, Trash2, Plus } from "lucide-react";

const PREF_KINDS = [
  "voice",
  "pacing",
  "structure",
  "vocabulary",
  "do-not",
  "general",
];

export default function Account() {
  return (
    <div className="space-y-8 max-w-3xl">
      <h1
        className="text-3xl font-serif tracking-tight flex items-center gap-2"
        data-testid="text-page-title"
      >
        <SettingsIcon className="h-7 w-7" />
        Account
      </h1>
      <LearnedPrefsSection />
    </div>
  );
}


function LearnedPrefsSection() {
  const projectId = useProjectId();
  const qc = useQueryClient();
  const prefsQ = useListLearnedPreferences(projectId);
  const create = api.useCreateLearnedPreference();
  const del = api.useDeleteLearnedPreference();

  const [kind, setKind] = useState("voice");
  const [content, setContent] = useState("");

  const onAdd = () => {
    if (!content.trim()) {
      toast.error("Write a preference first");
      return;
    }
    create.mutate(
      { id: projectId, data: { kind, content: content.trim() } },
      {
        onSuccess: () => {
          toast.success("Preference saved");
          setContent("");
          qc.invalidateQueries({
            queryKey: api.getListLearnedPreferencesQueryKey(projectId),
          });
        },
        onError: (e) => toast.error((e as Error).message ?? "Failed"),
      },
    );
  };

  const onDelete = (id: number) => {
    if (!confirm("Forget this preference?")) return;
    del.mutate(
      { id },
      {
        onSuccess: () => {
          toast.success("Forgotten");
          qc.invalidateQueries({
            queryKey: api.getListLearnedPreferencesQueryKey(projectId),
          });
        },
      },
    );
  };

  const prefs = prefsQ.data ?? [];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-serif flex items-center gap-2">
          <Brain className="h-5 w-5" />
          Learned author preferences (this project)
        </CardTitle>
        <CardDescription>
          Anything you teach the AI here is injected into every prompt for this
          project, so it stops re-learning your taste. Keep entries short and
          imperative — e.g. "never use the word 'palpable'", "open scenes
          mid-action, no weather setups".
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-[140px_1fr_auto] gap-2 items-start">
          <Select value={kind} onValueChange={setKind}>
            <SelectTrigger data-testid="select-pref-kind">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PREF_KINDS.map((k) => (
                <SelectItem key={k} value={k}>
                  {k}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Textarea
            rows={2}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="e.g. never use the word 'palpable'"
            data-testid="input-pref-content"
          />
          <Button
            onClick={onAdd}
            disabled={create.isPending}
            data-testid="button-add-pref"
          >
            <Plus className="h-4 w-4 mr-1" />
            Add
          </Button>
        </div>

        <div className="space-y-2">
          {prefsQ.isLoading ? (
            <p className="text-sm text-muted-foreground">Loading...</p>
          ) : prefs.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No learned preferences yet.
            </p>
          ) : (
            prefs.map((p) => (
              <div
                key={p.id}
                className="flex items-start gap-2 rounded border border-border p-2"
                data-testid={`row-pref-${p.id}`}
              >
                <Badge variant="outline" className="shrink-0 mt-0.5">
                  {p.kind}
                </Badge>
                <div className="flex-1 text-sm whitespace-pre-wrap">
                  {p.content}
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => onDelete(p.id)}
                  data-testid={`button-delete-pref-${p.id}`}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))
          )}
        </div>
      </CardContent>
    </Card>
  );
}
