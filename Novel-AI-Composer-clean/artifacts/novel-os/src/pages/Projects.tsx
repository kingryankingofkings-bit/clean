import { useState } from "react";
import { Link } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import * as api from "@workspace/api-client-react";
import { CreateProjectBody } from "@workspace/api-zod";
import { useQueryClient } from "@tanstack/react-query";
import { useListProjects } from "@/lib/queries";
import { Button } from "@/components/ui/button";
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
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { BookOpen, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";

type FormData = z.infer<typeof CreateProjectBody> & { premise?: string };

export default function Projects() {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();
  const { data: projects, isLoading } = useListProjects();
  const createProject = api.useCreateProject();
  const deleteProject = api.useDeleteProject();

  const form = useForm<FormData>({
    resolver: zodResolver(CreateProjectBody.extend({ premise: z.string().optional() })),
    defaultValues: { title: "", premise: "" },
  });

  const onSubmit = (values: FormData) => {
    const { premise: _premise, ...payload } = values;
    void _premise;
    createProject.mutate(
      { data: payload },
      {
        onSuccess: () => {
          toast.success("Project created");
          setOpen(false);
          form.reset();
          queryClient.invalidateQueries({ queryKey: api.getListProjectsQueryKey() });
        },
        onError: (err) => toast.error((err as Error).message ?? "Failed to create project"),
      },
    );
  };

  const onDelete = (id: number, title: string) => {
    if (!confirm(`Delete project "${title}"? This cannot be undone.`)) return;
    deleteProject.mutate(
      { id },
      {
        onSuccess: () => {
          toast.success("Project deleted");
          queryClient.invalidateQueries({ queryKey: api.getListProjectsQueryKey() });
        },
        onError: (err) => toast.error((err as Error).message ?? "Failed to delete"),
      },
    );
  };

  return (
    <div className="min-h-screen w-full bg-background text-foreground p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-serif tracking-tight" data-testid="text-page-title">
              Projects
            </h1>
            <p className="text-muted-foreground mt-1">Choose a project or start a new novel.</p>
          </div>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button data-testid="button-new-project">
                <Plus className="h-4 w-4 mr-1" />
                New Project
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>New project</DialogTitle>
                <DialogDescription>Title and one-line premise.</DialogDescription>
              </DialogHeader>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <div className="space-y-1">
                  <Label htmlFor="title">Title</Label>
                  <Input
                    id="title"
                    {...form.register("title")}
                    placeholder="Untitled novel"
                    data-testid="input-project-title"
                  />
                  {form.formState.errors.title && (
                    <p className="text-xs text-destructive">{form.formState.errors.title.message}</p>
                  )}
                </div>
                <div className="space-y-1">
                  <Label htmlFor="premise">Premise (optional)</Label>
                  <Textarea
                    id="premise"
                    {...form.register("premise")}
                    placeholder="A one-line elevator pitch."
                    data-testid="input-project-premise"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="genre">Genre</Label>
                  <Input
                    id="genre"
                    {...form.register("genre")}
                    placeholder="sci-fi / horror / action"
                    data-testid="input-project-genre"
                  />
                </div>
                <DialogFooter>
                  <Button type="submit" disabled={createProject.isPending} data-testid="button-create-project">
                    {createProject.isPending ? "Creating..." : "Create"}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        {isLoading ? (
          <div className="text-muted-foreground">Loading projects...</div>
        ) : !projects || projects.length === 0 ? (
          <Card>
            <CardContent className="py-16 flex flex-col items-center text-center text-muted-foreground">
              <BookOpen className="h-10 w-10 mb-3" />
              <p>No projects yet. Create your first novel.</p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {projects.map((p) => (
              <Card key={p.id} data-testid={`card-project-${p.id}`}>
                <CardHeader>
                  <CardTitle className="font-serif">{p.title}</CardTitle>
                  <CardDescription>
                    {p.genre || "—"} · {p.codename || "no codename"}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <p className="text-xs text-muted-foreground">
                    Updated {format(new Date(p.updatedAt), "PP")}
                  </p>
                </CardContent>
                <CardFooter className="justify-between">
                  <Link href={`/projects/${p.id}/dashboard`}>
                    <Button size="sm" data-testid={`button-open-project-${p.id}`}>
                      Open
                    </Button>
                  </Link>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => onDelete(p.id, p.title)}
                    data-testid={`button-delete-project-${p.id}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </CardFooter>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
