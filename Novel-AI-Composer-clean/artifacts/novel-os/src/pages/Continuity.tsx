import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import * as api from "@workspace/api-client-react";
import { useProjectId } from "@/lib/project";
import { useListContinuityWarnings } from "@/lib/queries";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { ShieldAlert, Play, Sparkles } from "lucide-react";
import { toast } from "sonner";

type Filter = "all" | "open" | "resolved" | "ignored";

const KIND_TABS: Array<{ value: string; label: string }> = [
  { value: "all", label: "All" },
  { value: "chronological", label: "Chronological" },
  { value: "situational", label: "Situational" },
  { value: "location", label: "Location" },
  { value: "character", label: "Character" },
  { value: "other", label: "Other" },
];

export default function Continuity() {
  const projectId = useProjectId();
  const qc = useQueryClient();
  const warningsQ = useListContinuityWarnings(projectId);
  const scan = api.useRunContinuityScan();
  const audit = api.useRunContinuityAudit();
  const resolve = api.useResolveContinuityWarning();
  const [filter, setFilter] = useState<Filter>("open");

  const onScan = () => {
    scan.mutate(
      { id: projectId },
      {
        onSuccess: (res) => {
          toast.success(
            `Manuscript scan complete: ${res.warnings?.length ?? 0} warnings`,
          );
          qc.invalidateQueries({
            queryKey: api.getListContinuityWarningsQueryKey(projectId),
          });
        },
        onError: (e) => toast.error(String(e)),
      },
    );
  };

  const onAudit = () => {
    audit.mutate(
      { id: projectId },
      {
        onSuccess: (res) => {
          toast.success(
            `Full audit complete: ${res.warnings?.length ?? 0} warnings across all sources`,
          );
          qc.invalidateQueries({
            queryKey: api.getListContinuityWarningsQueryKey(projectId),
          });
        },
        onError: (e) => toast.error(String(e)),
      },
    );
  };

  const filteredByStatus = useMemo(
    () =>
      (warningsQ.data ?? []).filter(
        (w) => filter === "all" || w.status === filter,
      ),
    [warningsQ.data, filter],
  );

  const counts = useMemo(() => {
    const c: Record<string, number> = {
      all: filteredByStatus.length,
      chronological: 0,
      situational: 0,
      location: 0,
      character: 0,
      other: 0,
    };
    for (const w of filteredByStatus) {
      const k = (w.kind ?? "other").toLowerCase();
      if (k in c) c[k]! += 1;
      else c.other! += 1;
    }
    return c;
  }, [filteredByStatus]);

  const groupFor = (kind: string) => {
    if (kind === "all") return filteredByStatus;
    return filteredByStatus.filter(
      (w) => (w.kind ?? "other").toLowerCase() === kind,
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-semibold flex items-center gap-2">
            <ShieldAlert className="h-6 w-6" />
            Continuity
          </h1>
          <p className="text-sm text-muted-foreground">
            AI-driven continuity guardian. Run a quick manuscript scan, or a
            full audit across chapters, scenes, info dumps, and canon.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={onScan}
            disabled={scan.isPending}
            data-testid="button-run-scan"
          >
            <Play className="h-4 w-4 mr-2" />
            {scan.isPending ? "Scanning..." : "Quick scan"}
          </Button>
          <Button
            onClick={onAudit}
            disabled={audit.isPending}
            data-testid="button-run-audit"
          >
            <Sparkles className="h-4 w-4 mr-2" />
            {audit.isPending ? "Auditing..." : "Full audit"}
          </Button>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <span className="text-sm text-muted-foreground">Filter:</span>
        <Select value={filter} onValueChange={(v) => setFilter(v as Filter)}>
          <SelectTrigger className="w-40" data-testid="select-status-filter">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            <SelectItem value="open">Open</SelectItem>
            <SelectItem value="resolved">Resolved</SelectItem>
            <SelectItem value="ignored">Ignored</SelectItem>
          </SelectContent>
        </Select>
        <span className="text-sm text-muted-foreground ml-auto">
          {filteredByStatus.length}{" "}
          {filter === "all" ? "total" : filter}
        </span>
      </div>

      <Tabs defaultValue="all">
        <TabsList className="flex-wrap h-auto">
          {KIND_TABS.map((t) => (
            <TabsTrigger
              key={t.value}
              value={t.value}
              data-testid={`tab-kind-${t.value}`}
            >
              {t.label} ({counts[t.value] ?? 0})
            </TabsTrigger>
          ))}
        </TabsList>

        {KIND_TABS.map((t) => {
          const items = groupFor(t.value);
          return (
            <TabsContent key={t.value} value={t.value} className="pt-4">
              <div className="space-y-3">
                {items.map((w) => (
                  <WarningRow
                    key={w.id}
                    warning={w}
                    onResolve={(status, note) =>
                      resolve.mutate(
                        {
                          id: w.id,
                          data: { status, note: note || undefined },
                        },
                        {
                          onSuccess: () => {
                            toast.success("Updated");
                            qc.invalidateQueries({
                              queryKey:
                                api.getListContinuityWarningsQueryKey(projectId),
                            });
                          },
                          onError: (e) => toast.error(String(e)),
                        },
                      )
                    }
                  />
                ))}
                {items.length === 0 && (
                  <p className="text-sm text-muted-foreground p-6 text-center border-dashed border rounded-md">
                    Nothing in this category. Run an audit or quick scan above.
                  </p>
                )}
              </div>
            </TabsContent>
          );
        })}
      </Tabs>
    </div>
  );
}

function WarningRow({
  warning,
  onResolve,
}: {
  warning: api.ContinuityWarning;
  onResolve: (
    status: api.ResolveContinuityWarningBodyStatus,
    note: string,
  ) => void;
}) {
  const [note, setNote] = useState("");
  const sevColor: "default" | "destructive" | "secondary" =
    warning.severity === "blocking"
      ? "destructive"
      : warning.severity === "important"
        ? "default"
        : "secondary";

  return (
    <Card data-testid={`warning-${warning.id}`}>
      <CardHeader>
        <div className="flex items-start gap-2 flex-wrap">
          <Badge variant={sevColor}>{warning.severity}</Badge>
          <Badge variant="outline">{warning.kind}</Badge>
          <Badge variant={warning.status === "open" ? "default" : "secondary"}>
            {warning.status}
          </Badge>
        </div>
        <CardTitle className="text-base mt-2">{warning.title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {warning.body && (
          <p className="text-sm text-muted-foreground whitespace-pre-wrap">
            {warning.body}
          </p>
        )}
        {warning.resolutionNote && (
          <div className="text-sm p-2 bg-muted/50 rounded">
            <span className="font-semibold">Resolution: </span>
            {warning.resolutionNote}
          </div>
        )}
        {warning.status === "open" && (
          <div className="flex gap-2 pt-2">
            <Textarea
              placeholder="Resolution note (optional)"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              className="flex-1"
            />
            <div className="flex flex-col gap-1">
              <Button size="sm" onClick={() => onResolve("resolved", note)}>
                Resolve
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => onResolve("ignored", note)}
              >
                Ignore
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
