import { useEffect, useState } from "react";
import { useParams, Link } from "wouter";
import * as api from "@workspace/api-client-react";
import { useGetCharacter } from "@/lib/queries";
import { useProjectId } from "@/lib/project";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Slider } from "@/components/ui/slider";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { ChevronLeft, MessageCircle } from "lucide-react";

const SECTIONS = [
  {
    key: "identity",
    label: "Identity",
    fields: ["age", "sex", "species", "povRelevance", "pronunciation"],
  },
  {
    key: "physical",
    label: "Physical",
    fields: ["appearance", "height", "build", "distinguishingMarks", "voice"],
  },
  {
    key: "psychology",
    label: "Psychology",
    fields: ["personality", "fears", "desires", "values", "trauma", "secrets"],
  },
  {
    key: "story",
    label: "Story",
    fields: ["goals", "needs", "internalConflict", "externalConflict", "characterArc", "stakes"],
  },
  {
    key: "competence",
    label: "Competence",
    fields: ["skills", "weaknesses", "training", "combatAbility"],
  },
  {
    key: "background",
    label: "Background",
    fields: ["childhood", "upbringing", "education", "personalHistory"],
  },
] as const;

export default function CharacterEdit() {
  const projectId = useProjectId();
  const params = useParams<{ characterId: string }>();
  const characterId = Number(params.characterId);
  const { data, isLoading } = useGetCharacter(characterId);
  const queryClient = useQueryClient();
  const update = api.useUpdateCharacter();
  const interview = api.useInterviewCharacter();
  const [chat, setChat] = useState<api.ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");

  const onInterview = () => {
    if (!chatInput.trim()) return;
    const userMsg: api.ChatMessage = { role: "user", content: chatInput };
    interview.mutate(
      {
        id: characterId,
        data: { history: chat, message: chatInput },
      },
      {
        onSuccess: (res) => {
          setChat((h) => [...h, userMsg, { role: "assistant", content: res.reply ?? "" }]);
          setChatInput("");
        },
        onError: (err) => toast.error((err as Error).message ?? "Failed"),
      },
    );
  };

  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [archetype, setArchetype] = useState("");
  const [summary, setSummary] = useState("");
  const [importance, setImportance] = useState(50);
  const [content, setContent] = useState<Record<string, Record<string, unknown>>>({});

  useEffect(() => {
    if (!data) return;
    setName(data.name);
    setRole(data.role ?? "");
    setArchetype(data.archetype ?? "");
    setSummary(data.summary ?? "");
    setImportance(data.importance ?? 50);
    setContent((data.content as Record<string, Record<string, unknown>>) ?? {});
  }, [data]);

  const setField = (section: string, field: string, value: string) => {
    setContent((prev) => ({
      ...prev,
      [section]: { ...(prev[section] ?? {}), [field]: value },
    }));
  };

  const onSave = () => {
    update.mutate(
      {
        id: characterId,
        data: {
          name,
          role: role || undefined,
          archetype: archetype || undefined,
          summary: summary || undefined,
          importance,
          content: content as api.CharacterContent,
        },
      },
      {
        onSuccess: () => {
          toast.success("Character saved");
          queryClient.invalidateQueries({ queryKey: api.getGetCharacterQueryKey(characterId) });
          queryClient.invalidateQueries({ queryKey: api.getListCharactersQueryKey(projectId) });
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
          <Link href={`/projects/${projectId}/characters`}>
            <Button variant="ghost" size="icon" data-testid="button-back">
              <ChevronLeft className="h-4 w-4" />
            </Button>
          </Link>
          <h1 className="text-3xl font-serif tracking-tight" data-testid="text-page-title">
            {name || "Untitled"}
          </h1>
        </div>
        <Button onClick={onSave} disabled={update.isPending} data-testid="button-save-character">
          {update.isPending ? "Saving..." : "Save"}
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="font-serif">Overview</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} data-testid="input-name" />
            </div>
            <div className="space-y-1">
              <Label>Role</Label>
              <Input value={role} onChange={(e) => setRole(e.target.value)} data-testid="input-role" />
            </div>
            <div className="space-y-1">
              <Label>Archetype</Label>
              <Input value={archetype} onChange={(e) => setArchetype(e.target.value)} data-testid="input-archetype" />
            </div>
            <div className="space-y-1">
              <Label>
                Importance{" "}
                <span className="text-muted-foreground tabular-nums">{importance}</span>
              </Label>
              <Slider
                value={[importance]}
                min={0}
                max={100}
                step={1}
                onValueChange={(v) => setImportance(v[0] ?? 0)}
                data-testid="slider-importance"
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
          <CardTitle className="font-serif flex items-center gap-2">
            <MessageCircle className="h-5 w-5" />
            Interview {name || "this character"}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-xs text-muted-foreground">
            Talk to the character in-canon. The AI answers in their voice using full dossier and recent manuscript context.
          </p>
          <div className="space-y-1 max-h-72 overflow-y-auto border rounded-md p-2 bg-muted/20">
            {chat.length === 0 && (
              <p className="text-xs text-muted-foreground italic">No questions yet.</p>
            )}
            {chat.map((m, i) => (
              <div
                key={i}
                className={
                  "text-sm p-2 rounded " +
                  (m.role === "user"
                    ? "bg-primary/10 text-foreground"
                    : "bg-muted/40 text-muted-foreground")
                }
              >
                <strong className="text-xs uppercase tracking-wider">{m.role === "user" ? "You" : name || "Character"}: </strong>
                <span className="whitespace-pre-wrap">{m.content}</span>
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <Input
              placeholder="Ask anything…"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && onInterview()}
              data-testid="input-interview-message"
            />
            <Button onClick={onInterview} disabled={interview.isPending} data-testid="button-interview-send">
              {interview.isPending ? "…" : "Ask"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Accordion type="multiple" className="space-y-2">
        {SECTIONS.map((section) => {
          const sectionContent = (content[section.key] ?? {}) as Record<string, string>;
          return (
            <AccordionItem key={section.key} value={section.key} className="border border-border rounded-md">
              <AccordionTrigger className="px-4 font-serif">{section.label}</AccordionTrigger>
              <AccordionContent className="px-4 pb-4 space-y-3">
                {section.fields.map((field) => (
                  <div key={field} className="space-y-1">
                    <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                      {field}
                    </Label>
                    <Textarea
                      rows={2}
                      value={(sectionContent[field] as string) ?? ""}
                      onChange={(e) => setField(section.key, field, e.target.value)}
                      data-testid={`input-${section.key}-${field}`}
                    />
                  </div>
                ))}
              </AccordionContent>
            </AccordionItem>
          );
        })}
      </Accordion>
    </div>
  );
}
