import { useEffect, useRef, useState } from "react";
import * as api from "@workspace/api-client-react";
import {
  useListTimelineEvents,
  useGetPrelude,
  useListNoteBubbles,
} from "@/lib/queries";
import { useProjectId } from "@/lib/project";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Plus, Trash2, StickyNote } from "lucide-react";
import { cn } from "@/lib/utils";

const QUARTERS: Array<1 | 2 | 3 | 4> = [1, 2, 3, 4];
const YEARS = [2025, 2026, 2027, 2028, 2029, 2030];

const QUARTER_HEIGHT = 220;
const QUARTER_GAP_PX = 8;
const YEAR_BLOCK_HEIGHT = QUARTER_HEIGHT * 4 + QUARTER_GAP_PX * 4;
const YEAR_GAP_PX = 24;
const AXIS_WIDTH = 120;
const CANVAS_WIDTH = 1200;
const BUBBLE_PALETTE = [
  "#fde68a",
  "#bbf7d0",
  "#bfdbfe",
  "#fbcfe8",
  "#fed7aa",
  "#e9d5ff",
];

export default function Timeline() {
  const projectId = useProjectId();
  const { data: events, isLoading } = useListTimelineEvents(projectId);
  const { data: prelude } = useGetPrelude(projectId);
  const { data: bubbles } = useListNoteBubbles(projectId);
  const queryClient = useQueryClient();
  const create = api.useCreateTimelineEvent();
  const update = api.useUpdateTimelineEvent();
  const del = api.useDeleteTimelineEvent();
  const updatePrelude = api.useUpdatePrelude();
  const createBubble = api.useCreateNoteBubble();
  const updateBubble = api.useUpdateNoteBubble();
  const deleteBubble = api.useDeleteNoteBubble();

  const canvasRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [year, setYear] = useState(2027);
  const [quarter, setQuarter] = useState<1 | 2 | 3 | 4>(1);
  const [summary, setSummary] = useState("");
  const [draggedEventId, setDraggedEventId] = useState<number | null>(null);

  const [synopsis, setSynopsis] = useState("");
  const [memoryFacts, setMemoryFacts] = useState("");

  useEffect(() => {
    if (!prelude) return;
    setSynopsis(prelude.content?.synopsis ?? "");
    setMemoryFacts(
      (prelude.content?.memoryFacts ?? [])
        .map((f) => `${f.fact}${f.payoffNote ? ` — ${f.payoffNote}` : ""}`)
        .join("\n"),
    );
  }, [prelude]);

  const onCreate = () => {
    if (!title.trim()) {
      toast.error("Title required");
      return;
    }
    create.mutate(
      {
        id: projectId,
        data: { title, year, quarter, summary: summary || undefined },
      },
      {
        onSuccess: () => {
          toast.success("Event created");
          setOpen(false);
          setTitle("");
          setSummary("");
          queryClient.invalidateQueries({
            queryKey: api.getListTimelineEventsQueryKey(projectId),
          });
        },
        onError: (err) => toast.error((err as Error).message ?? "Create failed"),
      },
    );
  };

  const onDropEvent = (y: number, q: 1 | 2 | 3 | 4) => {
    if (draggedEventId == null) return;
    update.mutate(
      { id: draggedEventId, data: { year: y, quarter: q } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({
            queryKey: api.getListTimelineEventsQueryKey(projectId),
          });
        },
        onError: (err) => toast.error((err as Error).message ?? "Update failed"),
      },
    );
    setDraggedEventId(null);
  };

  const onSavePrelude = () => {
    const facts = memoryFacts
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const idx = line.indexOf("—");
        return idx >= 0
          ? {
              fact: line.slice(0, idx).trim(),
              payoffNote: line.slice(idx + 1).trim(),
            }
          : { fact: line };
      });
    updatePrelude.mutate(
      {
        id: projectId,
        data: {
          content: {
            ...(prelude?.content ?? {}),
            synopsis: synopsis || undefined,
            memoryFacts: facts,
          },
        },
      },
      {
        onSuccess: () => {
          toast.success("Prelude saved");
          queryClient.invalidateQueries({
            queryKey: api.getGetPreludeQueryKey(projectId),
          });
        },
        onError: (err) => toast.error((err as Error).message ?? "Save failed"),
      },
    );
  };

  const addBubble = () => {
    const scrollEl = scrollRef.current;
    const scrollTop = scrollEl?.scrollTop ?? 0;
    const palette =
      BUBBLE_PALETTE[Math.floor(Math.random() * BUBBLE_PALETTE.length)];
    createBubble.mutate(
      {
        id: projectId,
        data: {
          x: AXIS_WIDTH + 40,
          y: Math.round(scrollTop + 80),
          width: 220,
          height: 140,
          color: palette,
          text: "New note",
        },
      },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({
            queryKey: api.getListNoteBubblesQueryKey(projectId),
          });
        },
        onError: (e) => toast.error((e as Error).message ?? "Create failed"),
      },
    );
  };

  const totalHeight = YEARS.length * YEAR_BLOCK_HEIGHT + (YEARS.length - 1) * YEAR_GAP_PX;
  const lanesLeft = AXIS_WIDTH;
  const lanesWidth = CANVAS_WIDTH - AXIS_WIDTH;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1
            className="text-3xl font-serif tracking-tight"
            data-testid="text-page-title"
          >
            Timeline
          </h1>
          <p className="text-muted-foreground text-sm">
            Vertical scroll · drag events between quarters · drag floating note
            bubbles anywhere
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={addBubble}
            disabled={createBubble.isPending}
            data-testid="button-add-bubble"
          >
            <StickyNote className="h-4 w-4 mr-1" /> Add bubble
          </Button>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button data-testid="button-new-event">
                <Plus className="h-4 w-4 mr-1" /> New event
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>New timeline event</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <div className="space-y-1">
                  <Label>Title</Label>
                  <Input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    data-testid="input-event-title"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label>Year</Label>
                    <Select
                      value={String(year)}
                      onValueChange={(v) => setYear(Number(v))}
                    >
                      <SelectTrigger data-testid="select-event-year">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {YEARS.map((y) => (
                          <SelectItem key={y} value={String(y)}>
                            {y}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label>Quarter</Label>
                    <div className="flex gap-2">
                      {QUARTERS.map((q) => (
                        <Button
                          key={q}
                          type="button"
                          variant={quarter === q ? "default" : "outline"}
                          size="sm"
                          onClick={() => setQuarter(q)}
                          data-testid={`button-quarter-${q}`}
                        >
                          Q{q}
                        </Button>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="space-y-1">
                  <Label>Summary</Label>
                  <Textarea
                    value={summary}
                    onChange={(e) => setSummary(e.target.value)}
                    data-testid="input-event-summary"
                  />
                </div>
              </div>
              <DialogFooter>
                <Button
                  onClick={onCreate}
                  disabled={create.isPending}
                  data-testid="button-create-event"
                >
                  {create.isPending ? "Creating..." : "Create"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {isLoading ? (
        <div className="text-muted-foreground">Loading...</div>
      ) : (
        <div
          ref={scrollRef}
          className="relative overflow-y-auto overflow-x-hidden border border-border rounded-lg bg-card/30"
          data-testid="timeline-scroll"
          style={{ height: 720 }}
        >
          <div
            ref={canvasRef}
            className="relative"
            style={{ width: CANVAS_WIDTH, height: totalHeight }}
          >
            {/* Vertical year/quarter axis on the left */}
            <div
              className="absolute left-0 top-0 bottom-0 border-r border-border bg-card/80 backdrop-blur"
              style={{ width: AXIS_WIDTH }}
            >
              {YEARS.map((y, yi) => {
                const top = yi * (YEAR_BLOCK_HEIGHT + YEAR_GAP_PX);
                return (
                  <div
                    key={y}
                    className="absolute left-0 right-0 flex flex-col"
                    style={{ top, height: YEAR_BLOCK_HEIGHT }}
                  >
                    <div className="text-sm font-medium text-foreground/90 px-3 py-1 border-b border-border/60">
                      {y}
                    </div>
                    <div
                      className="flex-1 grid"
                      style={{
                        gridTemplateRows: `repeat(4, ${QUARTER_HEIGHT}px)`,
                        rowGap: QUARTER_GAP_PX,
                      }}
                    >
                      {QUARTERS.map((q) => (
                        <div
                          key={q}
                          className="text-[11px] text-muted-foreground border-t border-border/40 pt-1 pl-3"
                        >
                          Q{q}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Vertical event lanes (one column on the right of axis) */}
            <div
              className="absolute top-0"
              style={{ left: lanesLeft, width: lanesWidth, height: totalHeight }}
            >
              {YEARS.map((y, yi) => {
                const top = yi * (YEAR_BLOCK_HEIGHT + YEAR_GAP_PX);
                return (
                  <div
                    key={y}
                    className="absolute left-0 right-0"
                    style={{ top, height: YEAR_BLOCK_HEIGHT }}
                  >
                    <div
                      className="grid h-full"
                      style={{
                        gridTemplateRows: `repeat(4, ${QUARTER_HEIGHT}px)`,
                        rowGap: QUARTER_GAP_PX,
                      }}
                    >
                      {QUARTERS.map((q) => {
                        const items =
                          events?.filter(
                            (e) => e.year === y && e.quarter === q,
                          ) ?? [];
                        return (
                          <div
                            key={q}
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={() => onDropEvent(y, q)}
                            className={cn(
                              "rounded-md border border-dashed border-border/50 mx-3 p-2 space-y-2 transition-colors overflow-y-auto",
                              draggedEventId != null && "border-primary/40 bg-primary/5",
                            )}
                            data-testid={`column-${y}-q${q}`}
                          >
                            {items.length === 0 && (
                              <p className="text-[10px] text-muted-foreground italic">
                                drop here
                              </p>
                            )}
                            <div className="grid grid-cols-2 gap-2">
                              {items.map((e) => (
                                <div
                                  key={e.id}
                                  draggable
                                  onDragStart={() => setDraggedEventId(e.id)}
                                  onDragEnd={() => setDraggedEventId(null)}
                                  className="rounded border border-border bg-card p-2 cursor-move hover:border-primary/40 transition-colors group"
                                  data-testid={`event-${e.id}`}
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0 flex-1">
                                      <div className="font-medium text-sm truncate">
                                        {e.title}
                                      </div>
                                      {e.summary && (
                                        <p className="text-xs text-muted-foreground line-clamp-2 mt-1">
                                          {e.summary}
                                        </p>
                                      )}
                                    </div>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-5 w-5 opacity-0 group-hover:opacity-100 shrink-0"
                                      onClick={() => {
                                        if (!confirm(`Delete "${e.title}"?`)) return;
                                        del.mutate(
                                          { id: e.id },
                                          {
                                            onSuccess: () => {
                                              queryClient.invalidateQueries({
                                                queryKey:
                                                  api.getListTimelineEventsQueryKey(
                                                    projectId,
                                                  ),
                                              });
                                            },
                                          },
                                        );
                                      }}
                                      data-testid={`button-delete-event-${e.id}`}
                                    >
                                      <Trash2 className="h-3 w-3" />
                                    </Button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Free-floating note bubbles layer */}
            {bubbles?.map((b) => (
              <NoteBubble
                key={b.id}
                bubble={b}
                canvasWidth={CANVAS_WIDTH}
                canvasHeight={totalHeight}
                onDragEnd={(x, y) => {
                  updateBubble.mutate(
                    { id: b.id, data: { x, y } },
                    {
                      onSuccess: () => {
                        queryClient.invalidateQueries({
                          queryKey: api.getListNoteBubblesQueryKey(projectId),
                        });
                      },
                    },
                  );
                }}
                onTextChange={(text) => {
                  updateBubble.mutate(
                    { id: b.id, data: { text } },
                    {
                      onSuccess: () => {
                        queryClient.invalidateQueries({
                          queryKey: api.getListNoteBubblesQueryKey(projectId),
                        });
                      },
                    },
                  );
                }}
                onDelete={() => {
                  if (!confirm("Delete this bubble?")) return;
                  deleteBubble.mutate(
                    { id: b.id },
                    {
                      onSuccess: () => {
                        queryClient.invalidateQueries({
                          queryKey: api.getListNoteBubblesQueryKey(projectId),
                        });
                      },
                    },
                  );
                }}
              />
            ))}
          </div>
        </div>
      )}

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle className="font-serif">Prelude (pre-story memory)</CardTitle>
          <Button
            onClick={onSavePrelude}
            disabled={updatePrelude.isPending}
            data-testid="button-save-prelude"
          >
            {updatePrelude.isPending ? "Saving..." : "Save"}
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1">
            <Label>Synopsis</Label>
            <Textarea
              rows={3}
              value={synopsis}
              onChange={(e) => setSynopsis(e.target.value)}
              data-testid="input-prelude-synopsis"
            />
          </div>
          <div className="space-y-1">
            <Label>
              Memory facts (one per line, use `—` for payoff note)
            </Label>
            <Textarea
              rows={6}
              value={memoryFacts}
              onChange={(e) => setMemoryFacts(e.target.value)}
              placeholder={
                "The vault was sealed in 1997 — Will be reopened in Act II"
              }
              data-testid="input-prelude-facts"
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

interface NoteBubbleProps {
  bubble: api.NoteBubble;
  canvasWidth: number;
  canvasHeight: number;
  onDragEnd: (x: number, y: number) => void;
  onTextChange: (text: string) => void;
  onDelete: () => void;
}

function NoteBubble({
  bubble,
  canvasWidth,
  canvasHeight,
  onDragEnd,
  onTextChange,
  onDelete,
}: NoteBubbleProps) {
  const clampX = (x: number) =>
    Math.max(0, Math.min(canvasWidth - bubble.width, x));
  const clampY = (y: number) =>
    Math.max(0, Math.min(canvasHeight - bubble.height, y));
  const [pos, setPos] = useState({ x: clampX(bubble.x), y: clampY(bubble.y) });
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(bubble.text);
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  useEffect(() => {
    setPos({ x: clampX(bubble.x), y: clampY(bubble.y) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bubble.x, bubble.y, canvasWidth, canvasHeight, bubble.width, bubble.height]);

  useEffect(() => {
    setText(bubble.text);
  }, [bubble.text]);

  const onMouseDown = (e: React.MouseEvent) => {
    if (editing) return;
    if ((e.target as HTMLElement).closest("button, textarea")) return;
    e.preventDefault();
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
    };
    const move = (ev: MouseEvent) => {
      if (!dragRef.current) return;
      const dx = ev.clientX - dragRef.current.startX;
      const dy = ev.clientY - dragRef.current.startY;
      const newX = Math.max(
        0,
        Math.min(canvasWidth - bubble.width, dragRef.current.origX + dx),
      );
      const newY = Math.max(
        0,
        Math.min(canvasHeight - bubble.height, dragRef.current.origY + dy),
      );
      setPos({ x: newX, y: newY });
    };
    const up = (ev: MouseEvent) => {
      if (!dragRef.current) return;
      const dx = ev.clientX - dragRef.current.startX;
      const dy = ev.clientY - dragRef.current.startY;
      const newX = Math.max(
        0,
        Math.min(canvasWidth - bubble.width, dragRef.current.origX + dx),
      );
      const newY = Math.max(
        0,
        Math.min(canvasHeight - bubble.height, dragRef.current.origY + dy),
      );
      dragRef.current = null;
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
      if (newX !== bubble.x || newY !== bubble.y) {
        onDragEnd(Math.round(newX), Math.round(newY));
      }
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  };

  const commitText = () => {
    setEditing(false);
    if (text !== bubble.text) onTextChange(text);
  };

  return (
    <div
      onMouseDown={onMouseDown}
      onDoubleClick={() => setEditing(true)}
      className="absolute rounded-md shadow-md cursor-move group select-none"
      style={{
        left: pos.x,
        top: pos.y,
        width: bubble.width,
        height: bubble.height,
        backgroundColor: bubble.color || "#fde68a",
        zIndex: 20,
      }}
      data-testid={`bubble-${bubble.id}`}
    >
      <div className="absolute top-1 right-1 z-10 opacity-0 group-hover:opacity-100">
        <Button
          variant="ghost"
          size="icon"
          className="h-6 w-6 text-zinc-800 hover:bg-black/10"
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          data-testid={`button-delete-bubble-${bubble.id}`}
        >
          <Trash2 className="h-3 w-3" />
        </Button>
      </div>
      {editing ? (
        <Textarea
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={commitText}
          onMouseDown={(e) => e.stopPropagation()}
          className="h-full w-full resize-none border-0 bg-transparent text-zinc-900 text-sm focus-visible:ring-0 focus-visible:ring-offset-0"
        />
      ) : (
        <div className="h-full w-full p-2 text-zinc-900 text-sm whitespace-pre-wrap overflow-hidden">
          {text || (
            <span className="text-zinc-700/60 italic">
              double-click to edit
            </span>
          )}
        </div>
      )}
    </div>
  );
}
