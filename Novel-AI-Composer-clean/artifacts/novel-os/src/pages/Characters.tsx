import { useState } from "react";
import { Link } from "wouter";
import * as api from "@workspace/api-client-react";
import { useListCharacters, useListRelationships } from "@/lib/queries";
import { useProjectId } from "@/lib/project";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Plus, Trash2 } from "lucide-react";

export default function Characters() {
  return (
    <div className="space-y-6">
      <h1
        className="text-3xl font-serif tracking-tight"
        data-testid="text-page-title"
      >
        Characters
      </h1>
      <Tabs defaultValue="cast">
        <TabsList>
          <TabsTrigger value="cast" data-testid="tab-cast">
            Cast
          </TabsTrigger>
          <TabsTrigger value="relationships" data-testid="tab-relationships">
            Relationships
          </TabsTrigger>
        </TabsList>
        <TabsContent value="cast" className="pt-4">
          <CastPanel />
        </TabsContent>
        <TabsContent value="relationships" className="pt-4">
          <RelationshipsPanel />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function CastPanel() {
  const projectId = useProjectId();
  const { data: characters, isLoading } = useListCharacters(projectId);
  const queryClient = useQueryClient();
  const create = api.useCreateCharacter();
  const del = api.useDeleteCharacter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [role, setRole] = useState("");

  const onCreate = () => {
    if (!name.trim()) {
      toast.error("Name required");
      return;
    }
    create.mutate(
      { id: projectId, data: { name, role: role || undefined } },
      {
        onSuccess: () => {
          toast.success("Character created");
          setOpen(false);
          setName("");
          setRole("");
          queryClient.invalidateQueries({
            queryKey: api.getListCharactersQueryKey(projectId),
          });
        },
        onError: (err) => toast.error((err as Error).message ?? "Create failed"),
      },
    );
  };

  const onDelete = (id: number, characterName: string) => {
    if (!confirm(`Delete ${characterName}?`)) return;
    del.mutate(
      { id },
      {
        onSuccess: () => {
          toast.success("Deleted");
          queryClient.invalidateQueries({
            queryKey: api.getListCharactersQueryKey(projectId),
          });
        },
        onError: (err) => toast.error((err as Error).message ?? "Delete failed"),
      },
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-end">
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button data-testid="button-new-character">
              <Plus className="h-4 w-4 mr-1" /> New character
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>New character</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="name">Name</Label>
                <Input
                  id="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  data-testid="input-character-name"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="role">Role</Label>
                <Input
                  id="role"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  data-testid="input-character-role"
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                onClick={onCreate}
                disabled={create.isPending}
                data-testid="button-create-character"
              >
                {create.isPending ? "Creating..." : "Create"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {isLoading ? (
        <div className="text-muted-foreground">Loading...</div>
      ) : !characters || characters.length === 0 ? (
        <p className="text-muted-foreground">No characters yet.</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {characters.map((c) => (
            <Card key={c.id} data-testid={`card-character-${c.id}`}>
              <CardHeader>
                <CardTitle className="font-serif">{c.name}</CardTitle>
                <CardDescription>
                  {c.role ?? "—"} · importance {c.importance}
                </CardDescription>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground line-clamp-3">
                {c.summary ?? "—"}
              </CardContent>
              <CardFooter className="justify-between">
                <Link href={`/projects/${projectId}/characters/${c.id}`}>
                  <Button
                    variant="outline"
                    size="sm"
                    data-testid={`button-edit-character-${c.id}`}
                  >
                    Edit
                  </Button>
                </Link>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => onDelete(c.id, c.name)}
                  data-testid={`button-delete-character-${c.id}`}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function RelationshipsPanel() {
  const projectId = useProjectId();
  const { data: rels, isLoading } = useListRelationships(projectId);
  const { data: characters } = useListCharacters(projectId);
  const queryClient = useQueryClient();
  const create = api.useCreateRelationship();
  const update = api.useUpdateRelationship();
  const del = api.useDeleteRelationship();
  const [open, setOpen] = useState(false);
  const [a, setA] = useState<string>("");
  const [b, setB] = useState<string>("");
  const [type, setType] = useState("");

  const charName = (id: number) =>
    characters?.find((c) => c.id === id)?.name ?? `#${id}`;

  const onCreate = () => {
    if (!a || !b || !type) {
      toast.error("Pick both characters and type");
      return;
    }
    create.mutate(
      {
        id: projectId,
        data: {
          characterAId: Number(a),
          characterBId: Number(b),
          relationType: type,
        },
      },
      {
        onSuccess: () => {
          toast.success("Created");
          setOpen(false);
          setA("");
          setB("");
          setType("");
          queryClient.invalidateQueries({
            queryKey: api.getListRelationshipsQueryKey(projectId),
          });
        },
        onError: (err) => toast.error((err as Error).message ?? "Create failed"),
      },
    );
  };

  const setSlider = (
    id: number,
    key: "trustLevel" | "hostilityLevel" | "intimacyLevel",
    value: number,
  ) => {
    update.mutate(
      { id, data: { [key]: value } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({
            queryKey: api.getListRelationshipsQueryKey(projectId),
          });
        },
      },
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-end">
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button data-testid="button-new-rel">
              <Plus className="h-4 w-4 mr-1" /> New relationship
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>New relationship</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div className="space-y-1">
                <Label>Character A</Label>
                <Select value={a} onValueChange={setA}>
                  <SelectTrigger data-testid="select-char-a">
                    <SelectValue placeholder="Choose..." />
                  </SelectTrigger>
                  <SelectContent>
                    {characters?.map((c) => (
                      <SelectItem key={c.id} value={String(c.id)}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Character B</Label>
                <Select value={b} onValueChange={setB}>
                  <SelectTrigger data-testid="select-char-b">
                    <SelectValue placeholder="Choose..." />
                  </SelectTrigger>
                  <SelectContent>
                    {characters?.map((c) => (
                      <SelectItem key={c.id} value={String(c.id)}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Type</Label>
                <Input
                  value={type}
                  onChange={(e) => setType(e.target.value)}
                  placeholder="ally, rival, mentor, lover..."
                  data-testid="input-rel-type"
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                onClick={onCreate}
                disabled={create.isPending}
                data-testid="button-create-rel"
              >
                {create.isPending ? "Creating..." : "Create"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {isLoading ? (
        <div className="text-muted-foreground">Loading...</div>
      ) : !rels || rels.length === 0 ? (
        <p className="text-muted-foreground">No relationships yet.</p>
      ) : (
        <div className="space-y-3">
          {rels.map((r) => (
            <Card key={r.id} data-testid={`card-rel-${r.id}`}>
              <CardHeader className="flex-row items-center justify-between">
                <CardTitle className="text-base font-serif">
                  {charName(r.characterAId)} ⇄ {charName(r.characterBId)}{" "}
                  <span className="text-muted-foreground text-sm">
                    ({r.relationType})
                  </span>
                </CardTitle>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => {
                    if (!confirm("Delete relationship?")) return;
                    del.mutate(
                      { id: r.id },
                      {
                        onSuccess: () => {
                          queryClient.invalidateQueries({
                            queryKey:
                              api.getListRelationshipsQueryKey(projectId),
                          });
                        },
                      },
                    );
                  }}
                  data-testid={`button-delete-rel-${r.id}`}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </CardHeader>
              <CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <SliderField
                  label="Trust"
                  value={r.trustLevel}
                  onChange={(v) => setSlider(r.id, "trustLevel", v)}
                />
                <SliderField
                  label="Hostility"
                  value={r.hostilityLevel}
                  onChange={(v) => setSlider(r.id, "hostilityLevel", v)}
                />
                <SliderField
                  label="Intimacy"
                  value={r.intimacyLevel}
                  onChange={(v) => setSlider(r.id, "intimacyLevel", v)}
                />
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function SliderField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="space-y-1">
      <Label className="text-xs uppercase tracking-wider text-muted-foreground">
        {label} <span className="tabular-nums text-foreground">{value}</span>
      </Label>
      <Slider
        value={[value]}
        min={-100}
        max={100}
        step={1}
        onValueChange={(v) => onChange(v[0] ?? 0)}
      />
    </div>
  );
}
