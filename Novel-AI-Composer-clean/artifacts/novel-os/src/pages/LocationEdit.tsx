import { useEffect, useState } from "react";
import { useParams, Link } from "wouter";
import * as api from "@workspace/api-client-react";
import { useGetLocation } from "@/lib/queries";
import { useProjectId } from "@/lib/project";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Slider } from "@/components/ui/slider";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ChevronLeft } from "lucide-react";

const FIELDS: Array<{ key: keyof api.LocationContent; label: string }> = [
  { key: "visualDescription", label: "Visual description" },
  { key: "sensoryDescription", label: "Sensory description" },
  { key: "atmosphere", label: "Atmosphere" },
  { key: "history", label: "History" },
  { key: "whoControls", label: "Who controls" },
  { key: "secrets", label: "Secrets" },
  { key: "localRules", label: "Local rules" },
  { key: "destructionState", label: "Destruction state" },
];

export default function LocationEdit() {
  const projectId = useProjectId();
  const params = useParams<{ locationId: string }>();
  const id = Number(params.locationId);
  const { data, isLoading } = useGetLocation(id);
  const queryClient = useQueryClient();
  const update = api.useUpdateLocation();

  const [name, setName] = useState("");
  const [region, setRegion] = useState("");
  const [type, setType] = useState("");
  const [summary, setSummary] = useState("");
  const [danger, setDanger] = useState(0);
  const [content, setContent] = useState<api.LocationContent>({});

  useEffect(() => {
    if (!data) return;
    setName(data.name);
    setRegion(data.region ?? "");
    setType(data.locationType ?? "");
    setSummary(data.summary ?? "");
    setDanger(data.dangerRating ?? 0);
    setContent(data.content ?? {});
  }, [data]);

  const onSave = () => {
    update.mutate(
      {
        id,
        data: {
          name,
          region: region || undefined,
          locationType: type || undefined,
          summary: summary || undefined,
          dangerRating: danger,
          content,
        },
      },
      {
        onSuccess: () => {
          toast.success("Saved");
          queryClient.invalidateQueries({ queryKey: api.getGetLocationQueryKey(id) });
          queryClient.invalidateQueries({ queryKey: api.getListLocationsQueryKey(projectId) });
        },
        onError: (err) => toast.error((err as Error).message ?? "Save failed"),
      },
    );
  };

  if (isLoading || !data) return <div className="text-muted-foreground">Loading...</div>;

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link href={`/projects/${projectId}/locations`}>
            <Button variant="ghost" size="icon" data-testid="button-back">
              <ChevronLeft className="h-4 w-4" />
            </Button>
          </Link>
          <h1 className="text-3xl font-serif tracking-tight" data-testid="text-page-title">
            {name}
          </h1>
        </div>
        <Button onClick={onSave} disabled={update.isPending} data-testid="button-save">
          {update.isPending ? "Saving..." : "Save"}
        </Button>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="font-serif">Identity</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <Label>Name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} data-testid="input-name" />
            </div>
            <div className="space-y-1">
              <Label>Region</Label>
              <Input value={region} onChange={(e) => setRegion(e.target.value)} data-testid="input-region" />
            </div>
            <div className="space-y-1">
              <Label>Type</Label>
              <Input value={type} onChange={(e) => setType(e.target.value)} data-testid="input-type" />
            </div>
          </div>
          <div className="space-y-1">
            <Label>Summary</Label>
            <Textarea
              rows={2}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              data-testid="input-summary"
            />
          </div>
          <div className="space-y-1">
            <Label>
              Danger rating <span className="tabular-nums">{danger}</span>
            </Label>
            <Slider
              value={[danger]}
              min={0}
              max={10}
              step={1}
              onValueChange={(v) => setDanger(v[0] ?? 0)}
              data-testid="slider-danger"
            />
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="font-serif">Atmosphere & history</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {FIELDS.map((f) => (
            <div key={String(f.key)} className="space-y-1">
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                {f.label}
              </Label>
              <Textarea
                rows={2}
                value={(content[f.key] as string | undefined) ?? ""}
                onChange={(e) =>
                  setContent((prev) => ({ ...prev, [f.key]: e.target.value }))
                }
                data-testid={`input-${String(f.key)}`}
              />
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
