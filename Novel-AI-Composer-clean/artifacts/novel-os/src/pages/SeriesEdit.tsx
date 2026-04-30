import { useEffect, useState } from "react";
import { Link, useParams } from "wouter";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as api from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { ChevronLeft, Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";

export default function SeriesEdit() {
  const params = useParams<{ seriesId: string }>();
  const seriesId = Number(params.seriesId);
  const qc = useQueryClient();
  const detailQ = useQuery(api.getGetSeriesQueryOptions(seriesId));
  const update = api.useUpdateSeries();
  const del = api.useDeleteSeries();
  const addCanon = api.useAddSeriesCanonLock();
  const delCanon = api.useDeleteSeriesCanonLock();

  const [form, setForm] = useState({ name: "", codename: "", premise: "", tone: "", arcSummary: "" });
  const [lockTitle, setLockTitle] = useState("");
  const [lockKind, setLockKind] = useState("fact");
  const [lockBody, setLockBody] = useState("");

  useEffect(() => {
    if (detailQ.data) {
      const d = detailQ.data;
      setForm({
        name: d.name,
        codename: d.codename ?? "",
        premise: d.premise ?? "",
        tone: d.tone ?? "",
        arcSummary: d.arcSummary ?? "",
      });
    }
  }, [detailQ.data?.id]);

  if (detailQ.isLoading) return <p className="p-6">Loading...</p>;
  if (!detailQ.data) return <p className="p-6 text-muted-foreground">Series not found.</p>;

  const data = detailQ.data;
  const invalidate = () => qc.invalidateQueries({ queryKey: api.getGetSeriesQueryKey(seriesId) });

  return (
    <div className="space-y-4 max-w-4xl mx-auto p-6">
      <div className="flex items-center gap-2">
        <Link href="/series">
          <Button variant="ghost" size="icon"><ChevronLeft className="h-4 w-4" /></Button>
        </Link>
        <h1 className="text-2xl font-semibold">{data.name}</h1>
        <Button
          variant="ghost"
          size="sm"
          className="ml-auto text-destructive"
          onClick={() => {
            if (!confirm(`Delete series "${data.name}"? Projects stay; their seriesId will be cleared.`)) return;
            del.mutate(
              { id: seriesId },
              {
                onSuccess: () => {
                  toast.success("Deleted");
                  qc.invalidateQueries({ queryKey: api.getListSeriesQueryKey() });
                  history.back();
                },
                onError: (e) => toast.error(String(e)),
              },
            );
          }}
        >
          <Trash2 className="h-4 w-4 mr-1" /> Delete series
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Series bible</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Name</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div>
              <Label className="text-xs">Codename</Label>
              <Input value={form.codename} onChange={(e) => setForm({ ...form, codename: e.target.value })} />
            </div>
          </div>
          <div>
            <Label className="text-xs">Premise</Label>
            <Textarea rows={3} value={form.premise} onChange={(e) => setForm({ ...form, premise: e.target.value })} />
          </div>
          <div>
            <Label className="text-xs">Tone</Label>
            <Textarea rows={2} value={form.tone} onChange={(e) => setForm({ ...form, tone: e.target.value })} />
          </div>
          <div>
            <Label className="text-xs">Arc summary</Label>
            <Textarea rows={4} value={form.arcSummary} onChange={(e) => setForm({ ...form, arcSummary: e.target.value })} />
          </div>
          <Button
            disabled={update.isPending}
            onClick={() =>
              update.mutate(
                { id: seriesId, data: form },
                {
                  onSuccess: () => {
                    toast.success("Saved");
                    invalidate();
                    qc.invalidateQueries({ queryKey: api.getListSeriesQueryKey() });
                  },
                  onError: (e) => toast.error(String(e)),
                },
              )
            }
          >
            <Save className="h-4 w-4 mr-2" /> Save
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Books in this series</CardTitle>
        </CardHeader>
        <CardContent>
          {data.projects.length === 0 ? (
            <p className="text-sm text-muted-foreground">No projects assigned. Set a project's series in Project settings.</p>
          ) : (
            <div className="space-y-1">
              {data.projects.map((p) => (
                <Link key={p.id} href={`/projects/${p.id}/dashboard`} className="block text-sm hover-elevate p-2 rounded">
                  <Badge variant="outline" className="mr-2">#{p.seriesOrder ?? "?"}</Badge>
                  {p.title}
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Canon locks</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            <Input placeholder="Title" value={lockTitle} onChange={(e) => setLockTitle(e.target.value)} />
            <Input placeholder="Kind (fact, character, world, ...)" value={lockKind} onChange={(e) => setLockKind(e.target.value)} />
            <Button
              disabled={!lockTitle.trim() || addCanon.isPending}
              onClick={() =>
                addCanon.mutate(
                  { id: seriesId, data: { title: lockTitle, kind: lockKind, body: lockBody || undefined } },
                  {
                    onSuccess: () => {
                      toast.success("Added");
                      setLockTitle("");
                      setLockBody("");
                      invalidate();
                    },
                    onError: (e) => toast.error(String(e)),
                  },
                )
              }
            >
              <Plus className="h-4 w-4 mr-2" /> Lock
            </Button>
          </div>
          <Textarea rows={2} placeholder="Body" value={lockBody} onChange={(e) => setLockBody(e.target.value)} />
          <div className="space-y-1">
            {data.canonLocks.length === 0 && (
              <p className="text-sm text-muted-foreground">No canon locks yet.</p>
            )}
            {data.canonLocks.map((l) => (
              <div key={l.id} className="border rounded p-2 text-sm flex items-start gap-2">
                <Badge variant="outline">{l.kind}</Badge>
                <div className="flex-1">
                  <div className="font-semibold">{l.title}</div>
                  {l.body && <div className="text-xs text-muted-foreground whitespace-pre-wrap">{l.body}</div>}
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() =>
                    confirm("Delete this lock?") &&
                    delCanon.mutate({ id: l.id }, { onSuccess: invalidate, onError: (e) => toast.error(String(e)) })
                  }
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
