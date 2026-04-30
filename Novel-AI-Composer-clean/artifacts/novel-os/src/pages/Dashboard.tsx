import { useProjectId } from "@/lib/project";
import { useGetProjectDashboard, useListChapters } from "@/lib/queries";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import { format } from "date-fns";

const Stat = ({ label, value }: { label: string; value: number | string }) => (
  <Card>
    <CardHeader className="pb-2">
      <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
        {label}
      </CardTitle>
    </CardHeader>
    <CardContent>
      <div className="text-3xl font-serif tabular-nums" data-testid={`stat-${label.toLowerCase().replace(/\s+/g, "-")}`}>
        {value}
      </div>
    </CardContent>
  </Card>
);

export default function Dashboard() {
  const projectId = useProjectId();
  const { data, isLoading } = useGetProjectDashboard(projectId);
  const { data: chapters } = useListChapters(projectId);

  if (isLoading || !data) {
    return <div className="text-muted-foreground">Loading dashboard...</div>;
  }

  const counts = data.counts ?? {
    characters: 0,
    uniqueCharacters: 0,
    locations: 0,
    timelineEvents: 0,
    plotlines: 0,
    chapters: 0,
    scenes: 0,
    relationships: 0,
    continuityWarnings: 0,
  };
  const progress = data.progress ?? {
    outlineComplete: false,
    chaptersDrafted: 0,
    totalChaptersPlanned: 0,
    wordsWritten: 0,
    targetWords: 0,
    estimatedPages: 0,
  };
  const recent = data.recent ?? [];
  const chapterChartData =
    chapters?.map((c) => ({ name: `Ch ${c.orderIndex}`, words: c.wordCount })) ?? [];

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-serif tracking-tight" data-testid="text-page-title">
        Dashboard
      </h1>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <Stat label="Characters" value={counts.characters} />
        <Stat label="Unique" value={counts.uniqueCharacters} />
        <Stat label="Locations" value={counts.locations} />
        <Stat label="Chapters" value={counts.chapters} />
        <Stat label="Scenes" value={counts.scenes} />
        <Stat label="Warnings" value={counts.continuityWarnings} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="font-serif">Words per chapter</CardTitle>
          </CardHeader>
          <CardContent className="h-72">
            {chapterChartData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-muted-foreground text-sm">
                No chapters yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chapterChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                  <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
                  <Tooltip
                    contentStyle={{
                      background: "hsl(var(--popover))",
                      border: "1px solid hsl(var(--border))",
                    }}
                  />
                  <Bar dataKey="words" fill="hsl(var(--primary))" />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="font-serif">Progress</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div>
              <div className="flex justify-between mb-1 text-muted-foreground">
                <span>Words</span>
                <span className="tabular-nums">
                  {progress.wordsWritten.toLocaleString()} / {progress.targetWords.toLocaleString()}
                </span>
              </div>
              <div className="h-2 rounded bg-muted overflow-hidden">
                <div
                  className="h-full bg-primary"
                  style={{
                    width: `${Math.min(100, (progress.wordsWritten / Math.max(1, progress.targetWords)) * 100)}%`,
                  }}
                />
              </div>
            </div>
            <div>
              <div className="flex justify-between mb-1 text-muted-foreground">
                <span>Chapters drafted</span>
                <span className="tabular-nums">
                  {progress.chaptersDrafted} / {progress.totalChaptersPlanned}
                </span>
              </div>
            </div>
            <div className="text-muted-foreground">
              Outline: {progress.outlineComplete ? "Complete" : "Incomplete"}
            </div>
            <div className="text-muted-foreground">~{progress.estimatedPages} pages</div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="font-serif">Recent activity</CardTitle>
        </CardHeader>
        <CardContent>
          {recent.length === 0 ? (
            <p className="text-sm text-muted-foreground">No recent activity.</p>
          ) : (
            <ul className="divide-y divide-border">
              {recent.map((r) => (
                <li key={`${r.kind}-${r.id}`} className="py-2 flex justify-between text-sm">
                  <span>
                    <span className="text-muted-foreground mr-2">[{r.kind}]</span>
                    {r.label}
                  </span>
                  <span className="text-muted-foreground tabular-nums">
                    {format(new Date(r.at), "PP p")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
