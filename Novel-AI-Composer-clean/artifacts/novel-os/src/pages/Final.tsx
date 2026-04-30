import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import * as api from "@workspace/api-client-react";
import { useProjectId } from "@/lib/project";
import { useGetFinalRunStatus } from "@/lib/queries";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Rocket, AlertTriangle, Pause, X, Play } from "lucide-react";
import { toast } from "sonner";

export default function Final() {
  const projectId = useProjectId();
  const qc = useQueryClient();
  const preflight = api.useRunFinalPreflight();
  const start = api.useStartFinalRun();
  const cancel = api.useCancelFinalRun();
  const advance = api.useAdvanceFinalRun();
  const resolve = api.useResolveFinalGap();

  const [preflightResult, setPreflightResult] = useState<api.PreflightReport | null>(null);
  const [instructions, setInstructions] = useState("");

  const statusQ = useGetFinalRunStatus(projectId, true, 2_000);
  const run = statusQ.data;
  const hasGap = !!run?.gap;
  const isActive =
    run && (run.status === "running" || run.status === "preflight" || run.status === "paused");

  const onPreflight = () => {
    preflight.mutate(
      { id: projectId },
      {
        onSuccess: (res) => {
          setPreflightResult(res);
          toast.success(
            `Preflight: ${res.blockingCount} blocking, ${res.importantCount} important, ${res.suggestionCount} suggestion`,
          );
        },
        onError: (e) => toast.error(String(e)),
      },
    );
  };

  const onStart = (ignoreNonBlocking = false) => {
    start.mutate(
      {
        id: projectId,
        data: { ignoreNonBlocking, instructions: instructions || undefined },
      },
      {
        onSuccess: () => {
          toast.success("Final run started");
          qc.invalidateQueries({ queryKey: api.getGetFinalRunStatusQueryKey(projectId) });
        },
        onError: (e) => toast.error(String(e)),
      },
    );
  };

  const onCancel = () => {
    if (!confirm("Cancel the current final run?")) return;
    cancel.mutate(
      { id: projectId },
      {
        onSuccess: () => qc.invalidateQueries({ queryKey: api.getGetFinalRunStatusQueryKey(projectId) }),
        onError: (e) => toast.error(String(e)),
      },
    );
  };

  const onAdvance = () => {
    advance.mutate(
      { id: projectId },
      {
        onSuccess: () => qc.invalidateQueries({ queryKey: api.getGetFinalRunStatusQueryKey(projectId) }),
        onError: (e) => toast.error(String(e)),
      },
    );
  };

  const blockingCount = preflightResult?.blockingCount ?? 0;
  const hasBlockers = blockingCount > 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold flex items-center gap-2">
          <Rocket className="h-6 w-6" />
          Final
        </h1>
        <p className="text-sm text-muted-foreground">
          Generate the full novel with preflight checks and gap resolution.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Preflight</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Button onClick={onPreflight} disabled={preflight.isPending}>
            <AlertTriangle className="h-4 w-4 mr-2" />
            {preflight.isPending ? "Checking..." : "Run Preflight"}
          </Button>
          {preflightResult && (
            <div className="space-y-2">
              <div className="text-sm text-muted-foreground">
                ≈ {preflightResult.estimatedWords.toLocaleString()} words ·{" "}
                {preflightResult.estimatedPages.toLocaleString()} pages · {preflightResult.styleSummary}
              </div>
              {preflightResult.findings.length === 0 ? (
                <p className="text-sm text-green-600">All clear. Ready to begin.</p>
              ) : (
                preflightResult.findings.map((f) => (
                  <div key={f.id} className="flex items-start gap-2 p-2 border rounded-md">
                    <Badge variant={f.severity === "blocking" ? "destructive" : "secondary"}>
                      {f.severity}
                    </Badge>
                    <Badge variant="outline">{f.kind}</Badge>
                    <div className="text-sm flex-1">
                      <div className="font-medium">{f.title}</div>
                      <div className="text-muted-foreground">{f.body}</div>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Run</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {!isActive && (
            <div className="space-y-2">
              <Textarea
                rows={3}
                placeholder="Optional instructions for this run"
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
              />
              <div className="flex gap-2">
                <Button onClick={() => onStart(false)} disabled={start.isPending}>
                  <Play className="h-4 w-4 mr-2" />
                  Start Final Run
                </Button>
                {hasBlockers && (
                  <Button
                    onClick={() => onStart(true)}
                    disabled={start.isPending}
                    variant="destructive"
                  >
                    Force Start (ignore non-blocking)
                  </Button>
                )}
              </div>
            </div>
          )}

          {run && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Badge
                  variant={
                    run.status === "completed"
                      ? "default"
                      : run.status === "error" || run.status === "cancelled"
                        ? "destructive"
                        : "secondary"
                  }
                >
                  {run.status}
                </Badge>
                {isActive && (
                  <Button size="sm" variant="ghost" onClick={onCancel} className="ml-auto">
                    <X className="h-4 w-4 mr-1" />
                    Cancel
                  </Button>
                )}
              </div>

              <div className="text-sm">
                <p>
                  Chapter {run.currentChapterIndex} of {run.totalChapters}
                </p>
                {run.totalChapters > 0 && (
                  <div className="mt-1 h-2 bg-muted rounded">
                    <div
                      className="h-2 bg-primary rounded"
                      style={{
                        width: `${Math.min(100, Math.round((run.currentChapterIndex / Math.max(1, run.totalChapters)) * 100))}%`,
                      }}
                    />
                  </div>
                )}
              </div>

              {hasGap && run.gap && (
                <GapResolver
                  gap={run.gap}
                  onApply={(resolution, chosenOption) => {
                    resolve.mutate(
                      { id: projectId, data: { resolution, chosenOption } },
                      {
                        onSuccess: () => {
                          toast.success("Gap resolved");
                          onAdvance();
                        },
                        onError: (e) => toast.error(String(e)),
                      },
                    );
                  }}
                />
              )}

              {!hasGap && run.status === "paused" && (
                <Button size="sm" onClick={onAdvance} disabled={advance.isPending}>
                  <Play className="h-4 w-4 mr-1" />
                  Advance
                </Button>
              )}

              {run.log && run.log.length > 0 && (
                <div>
                  <p className="text-xs font-semibold mb-1">Run Log</p>
                  <div className="text-xs font-mono p-2 rounded bg-muted/50 max-h-96 overflow-y-auto space-y-0.5">
                    {run.log.map((entry, i) => (
                      <div key={i} className="flex gap-2">
                        <span className="text-muted-foreground">
                          {entry.at ? new Date(entry.at).toLocaleTimeString() : ""}
                        </span>
                        <span
                          className={
                            entry.level === "error"
                              ? "text-destructive"
                              : entry.level === "warn"
                                ? "text-amber-600"
                                : ""
                          }
                        >
                          [{entry.level}]
                        </span>
                        <span className="flex-1">{entry.message}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function GapResolver({
  gap,
  onApply,
}: {
  gap: api.FinalRunGap;
  onApply: (resolution: string, chosenOption?: string) => void;
}) {
  const [resolution, setResolution] = useState("");
  const [chosenOption, setChosenOption] = useState<string | undefined>(undefined);

  return (
    <Card className="border-amber-500/50">
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Pause className="h-4 w-4" />
          Gap — Awaiting Resolution
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm font-semibold">{gap.summary}</p>
        {gap.questions && gap.questions.length > 0 && (
          <ul className="text-sm list-disc pl-5 space-y-1">
            {gap.questions.map((q, i) => (
              <li key={i}>{q}</li>
            ))}
          </ul>
        )}
        {gap.affected && gap.affected.length > 0 && (
          <p className="text-xs text-muted-foreground">Affected: {gap.affected.join(", ")}</p>
        )}
        {gap.options && gap.options.length > 0 && (
          <div className="space-y-1">
            {gap.options.map((opt, i) => (
              <label
                key={i}
                className="flex items-start gap-2 p-2 border rounded-md cursor-pointer hover-elevate"
              >
                <input
                  type="radio"
                  name="gap-option"
                  checked={chosenOption === opt}
                  onChange={() => setChosenOption(opt)}
                  className="mt-1"
                />
                <span className="text-sm">{opt}</span>
              </label>
            ))}
          </div>
        )}
        <Textarea
          rows={4}
          placeholder="Your resolution / canonical decision"
          value={resolution}
          onChange={(e) => setResolution(e.target.value)}
        />
        <Button
          onClick={() => {
            if (!resolution.trim() && !chosenOption) {
              toast.error("Provide a resolution or choose an option");
              return;
            }
            onApply(resolution || chosenOption || "", chosenOption);
          }}
        >
          Apply & Continue
        </Button>
      </CardContent>
    </Card>
  );
}
