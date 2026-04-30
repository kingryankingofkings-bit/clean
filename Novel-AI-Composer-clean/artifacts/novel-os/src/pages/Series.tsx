import { useState } from "react";
import { Link } from "wouter";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as api from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Library, Plus } from "lucide-react";
import { toast } from "sonner";

export default function Series() {
  const qc = useQueryClient();
  const listQ = useQuery(api.getListSeriesQueryOptions());
  const create = api.useCreateSeries();
  const [name, setName] = useState("");
  const [premise, setPremise] = useState("");

  const items = listQ.data ?? [];

  return (
    <div className="space-y-6 max-w-4xl mx-auto p-6">
      <div className="flex items-center gap-2">
        <Library className="h-6 w-6 text-pink-400" />
        <h1 className="text-2xl font-semibold">Series</h1>
      </div>
      <p className="text-sm text-muted-foreground">
        Group novels into a series with a shared bible, tone and locked canon.
      </p>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Create new series</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <div>
            <Label className="text-xs">Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="The Hollow Trilogy" />
          </div>
          <div>
            <Label className="text-xs">Premise</Label>
            <Textarea
              rows={3}
              value={premise}
              onChange={(e) => setPremise(e.target.value)}
              placeholder="High-level idea spanning all books"
            />
          </div>
          <Button
            disabled={create.isPending || !name.trim()}
            onClick={() =>
              create.mutate(
                { data: { name, premise: premise || undefined } },
                {
                  onSuccess: () => {
                    toast.success("Series created");
                    setName("");
                    setPremise("");
                    qc.invalidateQueries({ queryKey: api.getListSeriesQueryKey() });
                  },
                  onError: (e) => toast.error(String(e)),
                },
              )
            }
          >
            <Plus className="h-4 w-4 mr-2" /> Create
          </Button>
        </CardContent>
      </Card>

      <div className="space-y-2">
        {items.length === 0 && (
          <p className="text-sm text-muted-foreground">No series yet.</p>
        )}
        {items.map((s) => (
          <Link
            key={s.id}
            href={`/series/${s.id}`}
            className="block border rounded-md p-3 hover-elevate"
          >
            <div className="flex items-center gap-2">
              <Library className="h-4 w-4 text-pink-400" />
              <span className="font-semibold">{s.name}</span>
              {s.codename && (
                <span className="text-xs text-muted-foreground">[{s.codename}]</span>
              )}
            </div>
            {s.premise && <p className="text-sm text-muted-foreground mt-1 line-clamp-2">{s.premise}</p>}
          </Link>
        ))}
      </div>
    </div>
  );
}
