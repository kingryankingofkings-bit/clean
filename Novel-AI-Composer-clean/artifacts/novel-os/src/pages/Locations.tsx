import { useState } from "react";
import { Link } from "wouter";
import * as api from "@workspace/api-client-react";
import { useListLocations } from "@/lib/queries";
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

export default function Locations() {
  const projectId = useProjectId();
  const { data, isLoading } = useListLocations(projectId);
  const queryClient = useQueryClient();
  const create = api.useCreateLocation();
  const del = api.useDeleteLocation();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [region, setRegion] = useState("");
  const [type, setType] = useState("");

  const onCreate = () => {
    if (!name.trim()) { toast.error("Name required"); return; }
    create.mutate(
      {
        id: projectId,
        data: {
          name,
          region: region || undefined,
          locationType: type || undefined,
        },
      },
      {
        onSuccess: () => {
          toast.success("Created");
          setOpen(false);
          setName("");
          setRegion("");
          setType("");
          queryClient.invalidateQueries({ queryKey: api.getListLocationsQueryKey(projectId) });
        },
        onError: (err) => toast.error((err as Error).message ?? "Create failed"),
      },
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-serif tracking-tight" data-testid="text-page-title">
          Locations
        </h1>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button data-testid="button-new-location">
              <Plus className="h-4 w-4 mr-1" /> New
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>New location</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div className="space-y-1">
                <Label>Name</Label>
                <Input value={name} onChange={(e) => setName(e.target.value)} data-testid="input-location-name" />
              </div>
              <div className="space-y-1">
                <Label>Region</Label>
                <Input value={region} onChange={(e) => setRegion(e.target.value)} data-testid="input-location-region" />
              </div>
              <div className="space-y-1">
                <Label>Type</Label>
                <Input value={type} onChange={(e) => setType(e.target.value)} placeholder="city / facility / wilderness" data-testid="input-location-type" />
              </div>
            </div>
            <DialogFooter>
              <Button onClick={onCreate} disabled={create.isPending} data-testid="button-create-location">
                {create.isPending ? "Creating..." : "Create"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {isLoading ? (
        <div className="text-muted-foreground">Loading...</div>
      ) : !data || data.length === 0 ? (
        <p className="text-muted-foreground">No locations yet.</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {data.map((l) => (
            <Card key={l.id} data-testid={`card-location-${l.id}`}>
              <CardHeader>
                <CardTitle className="font-serif">{l.name}</CardTitle>
                <CardDescription>
                  {l.locationType || "—"} · {l.region || "—"}
                </CardDescription>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground line-clamp-3">
                {l.summary ?? "—"}
              </CardContent>
              <CardFooter className="justify-between">
                <Link href={`/projects/${projectId}/locations/${l.id}`}>
                  <Button variant="outline" size="sm" data-testid={`button-edit-location-${l.id}`}>
                    Edit
                  </Button>
                </Link>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => {
                    if (!confirm(`Delete ${l.name}?`)) return;
                    del.mutate(
                      { id: l.id },
                      {
                        onSuccess: () => {
                          queryClient.invalidateQueries({
                            queryKey: api.getListLocationsQueryKey(projectId),
                          });
                        },
                      },
                    );
                  }}
                  data-testid={`button-delete-location-${l.id}`}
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
