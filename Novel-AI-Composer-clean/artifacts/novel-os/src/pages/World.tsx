import { useEffect, useState } from "react";
import * as api from "@workspace/api-client-react";
import { useGetWorld } from "@/lib/queries";
import { useProjectId } from "@/lib/project";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const FIELDS: Array<{ key: keyof api.WorldContent; label: string }> = [
  { key: "settingOverview", label: "Setting overview" },
  { key: "era", label: "Era" },
  { key: "cosmicRules", label: "Cosmic rules" },
  { key: "horrorMechanisms", label: "Horror mechanisms" },
  { key: "scienceAndTech", label: "Science & tech" },
  { key: "religions", label: "Religions" },
  { key: "cultures", label: "Cultures" },
  { key: "politicalSystems", label: "Political systems" },
  { key: "lexicon", label: "Lexicon" },
  { key: "dreadTriggers", label: "Dread triggers" },
];

export default function World() {
  const projectId = useProjectId();
  const { data, isLoading } = useGetWorld(projectId);
  const queryClient = useQueryClient();
  const update = api.useUpdateWorld();
  const [content, setContent] = useState<api.WorldContent>({});

  useEffect(() => {
    if (data) setContent(data.content ?? {});
  }, [data]);

  const onSave = () => {
    update.mutate(
      { id: projectId, data: { content } },
      {
        onSuccess: () => {
          toast.success("World saved");
          queryClient.invalidateQueries({ queryKey: api.getGetWorldQueryKey(projectId) });
        },
        onError: (err) => toast.error((err as Error).message ?? "Save failed"),
      },
    );
  };

  if (isLoading) return <div className="text-muted-foreground">Loading...</div>;

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-serif tracking-tight" data-testid="text-page-title">
          World
        </h1>
        <Button onClick={onSave} disabled={update.isPending} data-testid="button-save-world">
          {update.isPending ? "Saving..." : "Save"}
        </Button>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="font-serif">World rules</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {FIELDS.map((f) => (
            <div key={String(f.key)} className="space-y-1">
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                {f.label}
              </Label>
              <Textarea
                rows={3}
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
