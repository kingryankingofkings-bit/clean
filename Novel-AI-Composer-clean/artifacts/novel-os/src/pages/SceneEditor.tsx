import { useState, useEffect, useRef } from "react";
import { Link } from "wouter";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as api from "@workspace/api-client-react";
import { useProjectId } from "@/lib/project";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ArrowLeft,
  Save,
  Sparkles,
  Wand2,
  Forward,
  Shuffle,
  MessageCircleQuestion,
  StickyNote,
  Maximize2,
  Minimize2,
  Trash2,
  Plus,
} from "lucide-react";
import { toast } from "sonner";

interface Props {
  chapterId: number;
  sceneId: number;
}

const AI_ACTIONS: api.SceneAiActionBodyAction[] = [
  "expand",
  "compress",
  "intensify-horror",
  "intensify-action",
  "deepen-description",
  "sharpen-dialogue",
  "fix-continuity",
  "increase-omniscient-reach",
  "reduce-repetition",
  "strengthen-foreshadowing",
  "preserve-canon-only",
];

const SUGGEST_TOPICS: api.AiSuggestBodyTopic[] = [
  "plot",
  "world",
  "character",
  "location",
  "prelude",
  "foreshadowing",
  "ending",
];

type DraftStatus = api.UpdateSceneBodyStatus;

export default function SceneEditor({ chapterId, sceneId }: Props) {
  const projectId = useProjectId();
  const qc = useQueryClient();

  const scenesQ = useQuery({
    ...api.getListScenesQueryOptions(chapterId),
    enabled: !!chapterId,
  });
  const scene = scenesQ.data?.find((s) => s.id === sceneId);

  const update = api.useUpdateScene();
  const aiAction = api.useRunSceneAiAction();
  const aiSuggest = api.useAiSuggest();
  const continueFromHere = api.useContinueFromHere();
  const rewriteVariants = api.useRewritePassageVariants();
  const interrogate = api.useInterrogatePassage();

  const notesQ = useQuery(
    api.getListChapterNotesQueryOptions(projectId, { chapterId }),
  );
  const createNote = api.useCreateChapterNote();
  const updateNote = api.useUpdateChapterNote();
  const deleteNote = api.useDeleteChapterNote();

  const [draft, setDraft] = useState<{
    title: string;
    purpose: string;
    beats: string;
    prose: string;
    status: DraftStatus;
  }>({
    title: "",
    purpose: "",
    beats: "",
    prose: "",
    status: "planned",
  });
  const [aiActionType, setAiActionType] = useState<api.SceneAiActionBodyAction>("expand");
  const [aiInstructions, setAiInstructions] = useState("");
  const [suggestion, setSuggestion] = useState<string>("");
  const [suggestTopic, setSuggestTopic] = useState<api.AiSuggestBodyTopic>("plot");
  const [suggestPrompt, setSuggestPrompt] = useState("");
  const [focusMode, setFocusMode] = useState(false);
  const [variants, setVariants] = useState<api.PassageVariant[]>([]);
  const [rewriteInstructions, setRewriteInstructions] = useState("");
  const [interrogationHistory, setInterrogationHistory] = useState<api.ChatMessage[]>([]);
  const [interrogationMessage, setInterrogationMessage] = useState("");
  const [newNote, setNewNote] = useState("");

  const proseRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (scene) {
      setDraft({
        title: scene.title ?? "",
        purpose: scene.purpose ?? "",
        beats: scene.beats ?? "",
        prose: scene.prose ?? "",
        status: scene.status as DraftStatus,
      });
      setVariants([]);
      setInterrogationHistory([]);
    }
  }, [scene?.id]);

  if (scenesQ.isLoading) return <p className="p-6">Loading...</p>;
  if (!scene) return <p className="p-6 text-muted-foreground">Scene not found.</p>;

  const onSave = () => {
    update.mutate(
      { id: sceneId, data: draft },
      {
        onSuccess: () => {
          toast.success("Scene saved");
          qc.invalidateQueries({ queryKey: api.getListScenesQueryKey(chapterId) });
        },
        onError: (e) => toast.error(String(e)),
      },
    );
  };

  const onRunAiAction = () => {
    aiAction.mutate(
      {
        id: sceneId,
        data: {
          action: aiActionType,
          text: draft.prose,
          chapterId,
          sceneId,
          instructions: aiInstructions || undefined,
        },
      },
      {
        onSuccess: (res) => {
          setDraft((d) => ({ ...d, prose: res.text ?? "" }));
          toast.success("AI action complete");
        },
        onError: (e) => toast.error(String(e)),
      },
    );
  };

  const onSuggest = () => {
    aiSuggest.mutate(
      {
        id: projectId,
        data: {
          topic: suggestTopic,
          prompt: suggestPrompt || `Scene: ${draft.title}\nPurpose: ${draft.purpose}\nBeats: ${draft.beats}`,
        },
      },
      {
        onSuccess: (res) => {
          setSuggestion(res.text ?? "");
          toast.success("Suggestion ready");
        },
        onError: (e) => toast.error(String(e)),
      },
    );
  };

  const getCursorOrEnd = (): number => {
    const el = proseRef.current;
    if (el && typeof el.selectionStart === "number") return el.selectionStart;
    return draft.prose.length;
  };

  const getSelection = (): string => {
    const el = proseRef.current;
    if (!el) return "";
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    if (end > start) return draft.prose.slice(start, end);
    return "";
  };

  const onContinue = () => {
    const cursor = getCursorOrEnd();
    const beforeText = draft.prose.slice(Math.max(0, cursor - 3000), cursor);
    const afterText = draft.prose.slice(cursor, cursor + 1500);
    if (!beforeText.trim()) {
      toast.error("Need some prose before the cursor to continue from.");
      return;
    }
    continueFromHere.mutate(
      {
        id: projectId,
        data: {
          beforeText,
          afterText: afterText || undefined,
          chapterId,
          sceneId,
          targetWords: 250,
          instructions: aiInstructions || undefined,
        },
      },
      {
        onSuccess: (res) => {
          const insert = (res.text ?? "").trim();
          if (!insert) {
            toast.warning("Continuation came back empty.");
            return;
          }
          setDraft((d) => {
            const anchor = beforeText.slice(-60);
            let pos = cursor;
            if (anchor && d.prose.slice(Math.max(0, cursor - 80), cursor + 20) !== beforeText.slice(-Math.min(60, beforeText.length))) {
              const found = d.prose.lastIndexOf(anchor);
              if (found >= 0) pos = found + anchor.length;
              else pos = d.prose.length;
            }
            const sep = d.prose.slice(pos - 1, pos) === "\n" || pos === 0 ? "" : "\n\n";
            return {
              ...d,
              prose: d.prose.slice(0, pos) + sep + insert + d.prose.slice(pos),
            };
          });
          toast.success("Continued");
        },
        onError: (e) => toast.error(String(e)),
      },
    );
  };

  const onRewriteVariants = () => {
    const sel = getSelection();
    const text = sel || draft.prose.slice(-1500);
    if (!text.trim()) {
      toast.error("Select a passage (or have prose) to rewrite.");
      return;
    }
    rewriteVariants.mutate(
      {
        id: projectId,
        data: {
          text,
          chapterId,
          sceneId,
          instructions: rewriteInstructions || undefined,
        },
      },
      {
        onSuccess: (res) => {
          setVariants(res.variants ?? []);
          if ((res.variants ?? []).length === 0) toast.warning("No variants returned");
          else toast.success(`Got ${res.variants.length} variants`);
        },
        onError: (e) => toast.error(String(e)),
      },
    );
  };

  const replaceSelectionWith = (text: string) => {
    const el = proseRef.current;
    if (!el) {
      setDraft((d) => ({ ...d, prose: d.prose + "\n\n" + text }));
      return;
    }
    const start = el.selectionStart ?? draft.prose.length;
    const end = el.selectionEnd ?? draft.prose.length;
    setDraft((d) => ({
      ...d,
      prose: d.prose.slice(0, start) + text + d.prose.slice(end),
    }));
    toast.success("Inserted");
  };

  const onInterrogate = () => {
    const passage = getSelection() || draft.prose.slice(-2000);
    if (!passage.trim()) {
      toast.error("Select a passage to interrogate.");
      return;
    }
    if (!interrogationMessage.trim()) {
      toast.error("Type a question.");
      return;
    }
    const userMsg: api.ChatMessage = { role: "user", content: interrogationMessage };
    interrogate.mutate(
      {
        id: projectId,
        data: {
          passage,
          history: interrogationHistory,
          message: interrogationMessage,
        },
      },
      {
        onSuccess: (res) => {
          setInterrogationHistory((h) => [
            ...h,
            userMsg,
            { role: "assistant", content: res.reply ?? "" },
          ]);
          setInterrogationMessage("");
        },
        onError: (e) => toast.error(String(e)),
      },
    );
  };

  const onAddNote = () => {
    if (!newNote.trim()) return;
    const sel = getSelection();
    createNote.mutate(
      {
        id: projectId,
        data: {
          chapterId,
          sceneId,
          comment: newNote,
          anchorText: sel || undefined,
        },
      },
      {
        onSuccess: () => {
          setNewNote("");
          toast.success("Note added");
          qc.invalidateQueries({
            queryKey: api.getListChapterNotesQueryKey(projectId, { chapterId }),
          });
        },
        onError: (e) => toast.error(String(e)),
      },
    );
  };

  const invalidateNotes = () =>
    qc.invalidateQueries({ queryKey: api.getListChapterNotesQueryKey(projectId, { chapterId }) });

  const sceneNotes = (notesQ.data ?? []).filter((n) => n.sceneId === sceneId);
  const wordCount = draft.prose.trim() ? draft.prose.trim().split(/\s+/).length : 0;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Link href={`/projects/${projectId}/chapters`}>
          <Button variant="ghost" size="sm">
            <ArrowLeft className="h-4 w-4 mr-1" />
            Back to Chapters
          </Button>
        </Link>
        <Button
          variant="outline"
          size="sm"
          className="ml-auto"
          onClick={() => setFocusMode((v) => !v)}
        >
          {focusMode ? (
            <>
              <Minimize2 className="h-4 w-4 mr-1" /> Exit focus
            </>
          ) : (
            <>
              <Maximize2 className="h-4 w-4 mr-1" /> Focus mode
            </>
          )}
        </Button>
      </div>

      <div className={focusMode ? "max-w-3xl mx-auto space-y-3" : "grid grid-cols-3 gap-4"}>
        <div className={focusMode ? "space-y-3" : "col-span-2 space-y-3"}>
          <div className="flex gap-2 items-end">
            <div className="flex-1">
              <Label>Title</Label>
              <Input
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              />
            </div>
            <div className="w-36">
              <Label>Status</Label>
              <Select
                value={draft.status}
                onValueChange={(v) => setDraft({ ...draft, status: v as DraftStatus })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="planned">Planned</SelectItem>
                  <SelectItem value="drafted">Drafted</SelectItem>
                  <SelectItem value="revised">Revised</SelectItem>
                  <SelectItem value="locked">Locked</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button onClick={onSave} disabled={update.isPending}>
              <Save className="h-4 w-4 mr-2" />
              Save
            </Button>
          </div>

          {!focusMode && (
            <>
              <div>
                <Label>Purpose</Label>
                <Textarea
                  rows={2}
                  value={draft.purpose}
                  onChange={(e) => setDraft({ ...draft, purpose: e.target.value })}
                />
              </div>

              <div>
                <Label>Beats</Label>
                <Textarea
                  rows={4}
                  value={draft.beats}
                  onChange={(e) => setDraft({ ...draft, beats: e.target.value })}
                />
              </div>
            </>
          )}

          <div>
            <div className="flex items-center justify-between">
              <Label>Prose</Label>
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onContinue}
                  disabled={continueFromHere.isPending}
                >
                  <Forward className="h-3 w-3 mr-1" />
                  {continueFromHere.isPending ? "Continuing..." : "Continue from cursor"}
                </Button>
                <span>{wordCount.toLocaleString()} words</span>
              </div>
            </div>
            <Textarea
              ref={proseRef}
              className={focusMode ? "min-h-[80vh] font-serif leading-relaxed text-lg" : "min-h-[60vh] font-serif leading-relaxed"}
              value={draft.prose}
              onChange={(e) => setDraft({ ...draft, prose: e.target.value })}
            />
          </div>

          {!focusMode && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <StickyNote className="h-4 w-4" />
                  Sticky notes
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <div className="flex gap-2">
                  <Input
                    placeholder="Add a note (uses current selection as anchor if any)"
                    value={newNote}
                    onChange={(e) => setNewNote(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && onAddNote()}
                  />
                  <Button onClick={onAddNote} disabled={createNote.isPending}>
                    <Plus className="h-4 w-4 mr-1" /> Add
                  </Button>
                </div>
                {sceneNotes.length === 0 && (
                  <p className="text-xs text-muted-foreground">No notes for this scene yet.</p>
                )}
                {sceneNotes.map((n) => (
                  <div key={n.id} className="border rounded-md p-2 text-sm space-y-1">
                    <div className="flex items-center gap-2">
                      {n.resolved && <Badge variant="secondary">resolved</Badge>}
                      {n.anchorText && (
                        <span className="text-xs italic text-muted-foreground line-clamp-1">
                          “{n.anchorText.slice(0, 80)}”
                        </span>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        className="ml-auto"
                        onClick={() =>
                          updateNote.mutate(
                            { id: n.id, data: { resolved: !n.resolved } },
                            { onSuccess: invalidateNotes },
                          )
                        }
                      >
                        {n.resolved ? "Reopen" : "Resolve"}
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() =>
                          deleteNote.mutate({ id: n.id }, { onSuccess: invalidateNotes })
                        }
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                    <Textarea
                      rows={2}
                      defaultValue={n.comment}
                      onBlur={(e) =>
                        e.target.value !== n.comment &&
                        updateNote.mutate(
                          { id: n.id, data: { comment: e.target.value } },
                          { onSuccess: invalidateNotes },
                        )
                      }
                    />
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>

        {!focusMode && (
          <div className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <Wand2 className="h-4 w-4" />
                  AI Action
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <Select
                  value={aiActionType}
                  onValueChange={(v) => setAiActionType(v as api.SceneAiActionBodyAction)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {AI_ACTIONS.map((a) => (
                      <SelectItem key={a} value={a}>
                        {a}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Textarea
                  rows={3}
                  value={aiInstructions}
                  onChange={(e) => setAiInstructions(e.target.value)}
                  placeholder="Optional instructions"
                />
                <Button onClick={onRunAiAction} disabled={aiAction.isPending} className="w-full">
                  {aiAction.isPending ? "Running..." : "Run"}
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <Shuffle className="h-4 w-4" />
                  Rewrite passage (3 variants)
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-xs text-muted-foreground">
                  Select prose to rewrite (or use the last ~1500 chars by default).
                </p>
                <Textarea
                  rows={2}
                  value={rewriteInstructions}
                  onChange={(e) => setRewriteInstructions(e.target.value)}
                  placeholder="Angle / instructions (optional)"
                />
                <Button
                  onClick={onRewriteVariants}
                  disabled={rewriteVariants.isPending}
                  className="w-full"
                >
                  {rewriteVariants.isPending ? "Rewriting..." : "Generate 3 variants"}
                </Button>
                {variants.map((v, i) => (
                  <div key={i} className="border rounded p-2 space-y-1">
                    <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      {v.angle}
                    </div>
                    <pre className="text-xs whitespace-pre-wrap font-serif">{v.text}</pre>
                    <Button
                      size="sm"
                      variant="outline"
                      className="w-full"
                      onClick={() => replaceSelectionWith(v.text)}
                    >
                      Insert at cursor
                    </Button>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <MessageCircleQuestion className="h-4 w-4" />
                  Interrogate passage
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-xs text-muted-foreground">
                  Select a passage and ask questions about it (canon-aware).
                </p>
                <div className="space-y-1 max-h-64 overflow-y-auto">
                  {interrogationHistory.map((m, i) => (
                    <div
                      key={i}
                      className={
                        "text-xs p-2 rounded " +
                        (m.role === "user"
                          ? "bg-primary/10 text-foreground"
                          : "bg-muted/40 text-muted-foreground")
                      }
                    >
                      <strong>{m.role}: </strong>
                      <span className="whitespace-pre-wrap">{m.content}</span>
                    </div>
                  ))}
                </div>
                <Textarea
                  rows={2}
                  value={interrogationMessage}
                  onChange={(e) => setInterrogationMessage(e.target.value)}
                  placeholder="What do you want to ask about this passage?"
                />
                <Button
                  onClick={onInterrogate}
                  disabled={interrogate.isPending}
                  className="w-full"
                >
                  {interrogate.isPending ? "Thinking..." : "Ask"}
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <Sparkles className="h-4 w-4" />
                  Suggest
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <Select
                  value={suggestTopic}
                  onValueChange={(v) => setSuggestTopic(v as api.AiSuggestBodyTopic)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SUGGEST_TOPICS.map((t) => (
                      <SelectItem key={t} value={t}>
                        {t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Textarea
                  rows={3}
                  value={suggestPrompt}
                  onChange={(e) => setSuggestPrompt(e.target.value)}
                  placeholder="Optional prompt"
                />
                <Button onClick={onSuggest} disabled={aiSuggest.isPending} className="w-full">
                  {aiSuggest.isPending ? "Thinking..." : "Suggest"}
                </Button>
                {suggestion && (
                  <div className="text-xs whitespace-pre-wrap p-2 bg-muted/40 rounded max-h-64 overflow-y-auto">
                    {suggestion}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
