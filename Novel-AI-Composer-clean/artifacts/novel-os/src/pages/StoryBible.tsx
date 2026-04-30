import { useEffect } from "react";
import { useForm } from "react-hook-form";
import * as api from "@workspace/api-client-react";
import { useGetStoryBible } from "@/lib/queries";
import { useProjectId } from "@/lib/project";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type Form = {
  premise: string;
  coreConcept: string;
  centralConflict: string;
  themes: string;
  tone: string;
  genrePromise: string;
  readerPromise: string;
  narrativeStyle: string;
  omniscientRules: string;
  endingPreference: string;
};

export default function StoryBible() {
  const projectId = useProjectId();
  const { data, isLoading } = useGetStoryBible(projectId);
  const queryClient = useQueryClient();
  const update = api.useUpdateStoryBible();

  const form = useForm<Form>({
    defaultValues: {
      premise: "",
      coreConcept: "",
      centralConflict: "",
      themes: "",
      tone: "",
      genrePromise: "",
      readerPromise: "",
      narrativeStyle: "",
      omniscientRules: "",
      endingPreference: "",
    },
  });

  useEffect(() => {
    if (!data) return;
    const c = data.content ?? {};
    form.reset({
      premise: c.premise ?? "",
      coreConcept: c.coreConcept ?? "",
      centralConflict: c.centralConflict ?? "",
      themes: (c.themes ?? []).join(", "),
      tone: c.tone ?? "",
      genrePromise: c.genrePromise ?? "",
      readerPromise: c.readerPromise ?? "",
      narrativeStyle: c.narrativeStyle ?? "",
      omniscientRules: c.omniscientRules ?? "",
      endingPreference: c.endingPreference ?? "",
    });
  }, [data, form]);

  const onSave = (values: Form) => {
    const themes = values.themes
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    update.mutate(
      {
        id: projectId,
        data: {
          content: {
            ...(data?.content ?? {}),
            premise: values.premise || undefined,
            coreConcept: values.coreConcept || undefined,
            centralConflict: values.centralConflict || undefined,
            themes,
            tone: values.tone || undefined,
            genrePromise: values.genrePromise || undefined,
            readerPromise: values.readerPromise || undefined,
            narrativeStyle: values.narrativeStyle || undefined,
            omniscientRules: values.omniscientRules || undefined,
            endingPreference: values.endingPreference || undefined,
          },
        },
      },
      {
        onSuccess: () => {
          toast.success("Story Bible saved");
          queryClient.invalidateQueries({ queryKey: api.getGetStoryBibleQueryKey(projectId) });
        },
        onError: (err) => toast.error((err as Error).message ?? "Save failed"),
      },
    );
  };

  if (isLoading) return <div className="text-muted-foreground">Loading...</div>;

  return (
    <form onSubmit={form.handleSubmit(onSave)} className="space-y-6 max-w-4xl">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-serif tracking-tight" data-testid="text-page-title">
          Story Bible
        </h1>
        <Button type="submit" disabled={update.isPending} data-testid="button-save-bible">
          {update.isPending ? "Saving..." : "Save"}
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="font-serif">Core</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Field label="Premise">
            <Textarea rows={3} {...form.register("premise")} data-testid="input-premise" />
          </Field>
          <Field label="Core concept">
            <Textarea rows={3} {...form.register("coreConcept")} data-testid="input-core-concept" />
          </Field>
          <Field label="Central conflict">
            <Textarea rows={3} {...form.register("centralConflict")} data-testid="input-central-conflict" />
          </Field>
          <Field label="Themes (comma-separated)">
            <Input {...form.register("themes")} data-testid="input-themes" />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="font-serif">Tone & promise</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Field label="Tone">
            <Textarea rows={2} {...form.register("tone")} data-testid="input-tone" />
          </Field>
          <Field label="Genre promise">
            <Textarea rows={2} {...form.register("genrePromise")} data-testid="input-genre-promise" />
          </Field>
          <Field label="Reader promise">
            <Textarea rows={2} {...form.register("readerPromise")} data-testid="input-reader-promise" />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="font-serif">Narration</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Field label="Narrative style">
            <Textarea rows={3} {...form.register("narrativeStyle")} data-testid="input-narrative-style" />
          </Field>
          <Field label="Omniscient rules">
            <Textarea rows={3} {...form.register("omniscientRules")} data-testid="input-omniscient-rules" />
          </Field>
          <Field label="Ending preference">
            <Textarea rows={2} {...form.register("endingPreference")} data-testid="input-ending-preference" />
          </Field>
        </CardContent>
      </Card>
    </form>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <Label className="text-xs uppercase tracking-wider text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}
