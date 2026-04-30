import { useEffect, useState } from "react";
import { useParams, Link } from "wouter";
import * as api from "@workspace/api-client-react";
import { useGetUniqueCharacter } from "@/lib/queries";
import { useProjectId } from "@/lib/project";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ChevronLeft } from "lucide-react";

const FIELDS: Array<{ key: keyof api.UniqueCharacterContent; label: string }> = [
  { key: "ontology", label: "Ontology" },
  { key: "limitsOfUnderstanding", label: "Limits of understanding" },
  { key: "knownTraits", label: "Known traits" },
  { key: "unknownTraits", label: "Unknown traits" },
  { key: "symbolicMeaning", label: "Symbolic meaning" },
  { key: "manifestationRules", label: "Manifestation rules" },
  { key: "speechRules", label: "Speech rules" },
  { key: "appearanceVariability", label: "Appearance variability" },
  { key: "encounterLog", label: "Encounter log" },
  { key: "linkedOmens", label: "Linked omens" },
];

export default function UniqueCharacterEdit() {
  const projectId = useProjectId();
  const params = useParams<{ uniqueId: string }>();
  const id = Number(params.uniqueId);
  const { data, isLoading } = useGetUniqueCharacter(id);
  const queryClient = useQueryClient();
  const update = api.useUpdateUniqueCharacter();

  const [name, setName] = useState("");
  const [classification, setClassification] = useState("");
  const [summary, setSummary] = useState("");
  const [content, setContent] = useState<api.UniqueCharacterContent>({});

  useEffect(() => {
    if (!data) return;
    setName(data.name);
    setClassification(data.threatClassification ?? "");
    setSummary(data.summary ?? "");
    setContent(data.content ?? {});
  }, [data]);

  const onSave = () => {
    update.mutate(
      {
        id,
        data: {
          name,
          threatClassification: classification || undefined,
          summary: summary || undefined,
          content,
        },
      },
      {
        onSuccess: () => {
          toast.success("Saved");
          queryClient.invalidateQueries({ queryKey: api.getGetUniqueCharacterQueryKey(id) });
          queryClient.invalidateQueries({ queryKey: api.getListUniqueCharactersQueryKey(projectId) });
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
          <Link href={`/projects/${projectId}/unique-characters`}>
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
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} data-testid="input-name" />
            </div>
            <div className="space-y-1">
              <Label>Threat classification</Label>
              <Input
                value={classification}
                onChange={(e) => setClassification(e.target.value)}
                data-testid="input-classification"
              />
            </div>
          </div>
          <div className="space-y-1">
            <Label>Summary</Label>
            <Textarea
              rows={3}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              data-testid="input-summary"
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="font-serif">Ontology & Manifestation</CardTitle>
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
