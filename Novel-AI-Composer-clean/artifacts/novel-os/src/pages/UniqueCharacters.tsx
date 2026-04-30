import { useState } from "react";
import { Link } from "wouter";
import * as api from "@workspace/api-client-react";
import { useListUniqueCharacters } from "@/lib/queries";
import { useProjectId } from "@/lib/project";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { Plus, Trash2 } from "lucide-react";

export default function UniqueCharacters() {
  const projectId = useProjectId();
  const { data, isLoading } = useListUniqueCharacters(projectId);
  const queryClient = useQueryClient();
  const create = api.useCreateUniqueCharacter();
  const del = api.useDeleteUniqueCharacter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");

  const onCreate = () => {
    if (!name.trim()) { toast.error("Name required"); return; }
    create.mutate(
      { id: projectId, data: { name } },
      {
        onSuccess: () => {
          toast.success("Created");
          setOpen(false);
          setName("");
          queryClient.invalidateQueries({ queryKey: api.getListUniqueCharactersQueryKey(projectId) });
        },
        onError: (err) => toast.error((err as Error).message ?? "Create failed"),
      },
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-serif tracking-tight" data-testid="text-page-title">
            Unique Characters
          </h1>
          <p className="text-muted-foreground text-sm">
            Cosmic, eldritch, or singular entities — outside normal character rules.
          </p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button data-testid="button-new-unique">
              <Plus className="h-4 w-4 mr-1" /> New
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>New unique character</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div className="space-y-1">
                <Label>Name</Label>
                <Input value={name} onChange={(e) => setName(e.target.value)} data-testid="input-unique-name" />
              </div>
            </div>
            <DialogFooter>
              <Button onClick={onCreate} disabled={create.isPending} data-testid="button-create-unique">
                {create.isPending ? "Creating..." : "Create"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {isLoading ? (
        <div className="text-muted-foreground">Loading...</div>
      ) : !data || data.length === 0 ? (
        <p className="text-muted-foreground">No unique characters yet.</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {data.map((c) => (
            <Card key={c.id} data-testid={`card-unique-${c.id}`}>
              <CardHeader>
                <CardTitle className="font-serif">{c.name}</CardTitle>
                <CardDescription>{c.threatClassification || "—"}</CardDescription>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground line-clamp-3">
                {c.summary ?? "—"}
              </CardContent>
              <CardFooter className="justify-between">
                <Link href={`/projects/${projectId}/unique-characters/${c.id}`}>
                  <Button variant="outline" size="sm" data-testid={`button-edit-unique-${c.id}`}>
                    Edit
                  </Button>
                </Link>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => {
                    if (!confirm(`Delete ${c.name}?`)) return;
                    del.mutate(
                      { id: c.id },
                      {
                        onSuccess: () => {
                          toast.success("Deleted");
                          queryClient.invalidateQueries({
                            queryKey: api.getListUniqueCharactersQueryKey(projectId),
                          });
                        },
                        onError: (err) => toast.error((err as Error).message ?? "Delete failed"),
                      },
                    );
                  }}
                  data-testid={`button-delete-unique-${c.id}`}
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
