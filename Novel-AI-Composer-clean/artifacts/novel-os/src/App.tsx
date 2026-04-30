import { Switch, Route, Router as WouterRouter, Redirect } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import { Toaster } from "sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useAuth } from "@workspace/replit-auth-web";
import NotFound from "@/pages/not-found";
import { AuthGate } from "@/components/AuthGate";
import { AppShell } from "@/components/AppShell";
import Projects from "@/pages/Projects";
import Dashboard from "@/pages/Dashboard";
import StoryBible from "@/pages/StoryBible";
import Characters from "@/pages/Characters";
import CharacterEdit from "@/pages/CharacterEdit";
import UniqueCharacters from "@/pages/UniqueCharacters";
import UniqueCharacterEdit from "@/pages/UniqueCharacterEdit";
import World from "@/pages/World";
import InfoDump from "@/pages/InfoDump";
import Account from "@/pages/Account";
import Locations from "@/pages/Locations";
import LocationEdit from "@/pages/LocationEdit";
import Timeline from "@/pages/Timeline";
import Plot from "@/pages/Plot";
import Chapters from "@/pages/Chapters";
import SceneEditor from "@/pages/SceneEditor";
import Style from "@/pages/Style";
import Continuity from "@/pages/Continuity";
import Final from "@/pages/Final";
import Data from "@/pages/Data";
import Workshop from "@/pages/Workshop";
import Series from "@/pages/Series";
import SeriesEdit from "@/pages/SeriesEdit";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 5_000, refetchOnWindowFocus: false },
  },
});

function ProjectWorkspace({ params }: { params: { id: string } }) {
  const projectId = Number(params.id);
  if (!Number.isFinite(projectId) || projectId <= 0) return <NotFound />;
  return (
    <AppShell projectId={projectId}>
      <Switch>
        <Route path={`/projects/${projectId}`}>
          <Redirect to={`/projects/${projectId}/dashboard`} />
        </Route>
        <Route path={`/projects/${projectId}/dashboard`}>
          <Dashboard />
        </Route>
        <Route path={`/projects/${projectId}/bible`}>
          <StoryBible />
        </Route>
        <Route path={`/projects/${projectId}/characters`}>
          <Characters />
        </Route>
        <Route path={`/projects/${projectId}/characters/:characterId`}>
          <CharacterEdit />
        </Route>
        <Route path={`/projects/${projectId}/unique-characters`}>
          <UniqueCharacters />
        </Route>
        <Route path={`/projects/${projectId}/unique-characters/:uniqueId`}>
          <UniqueCharacterEdit />
        </Route>
        <Route path={`/projects/${projectId}/info-dump`}>
          <InfoDump />
        </Route>
        <Route path={`/projects/${projectId}/account`}>
          <Account />
        </Route>
        <Route path={`/projects/${projectId}/world`}>
          <World />
        </Route>
        <Route path={`/projects/${projectId}/locations`}>
          <Locations />
        </Route>
        <Route path={`/projects/${projectId}/locations/:locationId`}>
          <LocationEdit />
        </Route>
        <Route path={`/projects/${projectId}/timeline`}>
          <Timeline />
        </Route>
        <Route path={`/projects/${projectId}/plot`}>
          <Plot />
        </Route>
        <Route path={`/projects/${projectId}/chapters`}>
          <Chapters />
        </Route>
        <Route path={`/projects/${projectId}/workshop`}>
          <Workshop />
        </Route>
        <Route path={`/projects/${projectId}/chapters/:chapterId/scenes/:sceneId`}>
          {(p) => (
            <SceneEditor
              chapterId={Number(p.chapterId)}
              sceneId={Number(p.sceneId)}
            />
          )}
        </Route>
        <Route path={`/projects/${projectId}/style`}>
          <Style />
        </Route>
        <Route path={`/projects/${projectId}/continuity`}>
          <Continuity />
        </Route>
        <Route path={`/projects/${projectId}/final`}>
          <Final />
        </Route>
        <Route path={`/projects/${projectId}/data`}>
          <Data />
        </Route>
        <Route><NotFound /></Route>
      </Switch>
    </AppShell>
  );
}

function AppRoutes() {
  return (
    <AuthGate>
    <Switch>
      <Route path="/"><Projects /></Route>
      <Route path="/series"><Series /></Route>
      <Route path="/series/:seriesId"><SeriesEdit /></Route>
      <Route path="/projects/:id/:rest*">
        {(params) => <ProjectWorkspace params={{ id: params.id }} />}
      </Route>
      <Route path="/projects/:id">
        {(params) => <ProjectWorkspace params={{ id: params.id }} />}
      </Route>
      <Route><NotFound /></Route>
    </Switch>
    </AuthGate>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider attribute="class" defaultTheme="dark" enableSystem>
        <TooltipProvider>
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
            <AppRoutes />
          </WouterRouter>
          <Toaster position="bottom-right" richColors />
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
