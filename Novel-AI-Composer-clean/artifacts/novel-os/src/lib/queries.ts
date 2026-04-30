import { useQuery } from "@tanstack/react-query";
import * as api from "@workspace/api-client-react";

export const useListProjects = (enabled = true) =>
  useQuery({ ...api.getListProjectsQueryOptions(), enabled });

export const useGetProject = (id: number, enabled = true) =>
  useQuery({ ...api.getGetProjectQueryOptions(id), enabled: enabled && !!id });

export const useGetProjectDashboard = (id: number, enabled = true) =>
  useQuery({ ...api.getGetProjectDashboardQueryOptions(id), enabled: enabled && !!id });

export const useGetProjectSettings = (id: number, enabled = true) =>
  useQuery({ ...api.getGetProjectSettingsQueryOptions(id), enabled: enabled && !!id });

export const useGetStoryBible = (id: number, enabled = true) =>
  useQuery({ ...api.getGetStoryBibleQueryOptions(id), enabled: enabled && !!id });

export const useListCharacters = (id: number, enabled = true) =>
  useQuery({ ...api.getListCharactersQueryOptions(id), enabled: enabled && !!id });

export const useGetCharacter = (id: number, enabled = true) =>
  useQuery({ ...api.getGetCharacterQueryOptions(id), enabled: enabled && !!id });

export const useListUniqueCharacters = (id: number, enabled = true) =>
  useQuery({ ...api.getListUniqueCharactersQueryOptions(id), enabled: enabled && !!id });

export const useGetUniqueCharacter = (id: number, enabled = true) =>
  useQuery({ ...api.getGetUniqueCharacterQueryOptions(id), enabled: enabled && !!id });

export const useListRelationships = (id: number, enabled = true) =>
  useQuery({ ...api.getListRelationshipsQueryOptions(id), enabled: enabled && !!id });

export const useGetWorld = (id: number, enabled = true) =>
  useQuery({ ...api.getGetWorldQueryOptions(id), enabled: enabled && !!id });

export const useListLocations = (id: number, enabled = true) =>
  useQuery({ ...api.getListLocationsQueryOptions(id), enabled: enabled && !!id });

export const useGetLocation = (id: number, enabled = true) =>
  useQuery({ ...api.getGetLocationQueryOptions(id), enabled: enabled && !!id });

export const useListTimelineEvents = (id: number, enabled = true) =>
  useQuery({ ...api.getListTimelineEventsQueryOptions(id), enabled: enabled && !!id });

export const useListTimelineNodes = (id: number, enabled = true) =>
  useQuery({ ...api.getListTimelineNodesQueryOptions(id), enabled: enabled && !!id });

export const useGetPrelude = (id: number, enabled = true) =>
  useQuery({ ...api.getGetPreludeQueryOptions(id), enabled: enabled && !!id });

export const useGetPlotArchitecture = (id: number, enabled = true) =>
  useQuery({ ...api.getGetPlotArchitectureQueryOptions(id), enabled: enabled && !!id });

export const useListPlotlines = (id: number, enabled = true) =>
  useQuery({ ...api.getListPlotlinesQueryOptions(id), enabled: enabled && !!id });

export const useListChapters = (id: number, enabled = true) =>
  useQuery({ ...api.getListChaptersQueryOptions(id), enabled: enabled && !!id });

export const useGetChapter = (id: number, enabled = true) =>
  useQuery({ ...api.getGetChapterQueryOptions(id), enabled: enabled && !!id });

export const useListScenes = (chapterId: number, enabled = true) =>
  useQuery({
    ...api.getListScenesQueryOptions(chapterId),
    enabled: enabled && !!chapterId,
  });

export const useGetStyle = (id: number, enabled = true) =>
  useQuery({ ...api.getGetStyleQueryOptions(id), enabled: enabled && !!id });

export const useListContinuityWarnings = (id: number, enabled = true) =>
  useQuery({
    ...api.getListContinuityWarningsQueryOptions(id),
    enabled: enabled && !!id,
  });

export const useGetFinalRunStatus = (
  id: number,
  enabled = true,
  refetchInterval?: number,
) =>
  useQuery({
    ...api.getGetFinalRunStatusQueryOptions(id),
    enabled: enabled && !!id,
    refetchInterval,
  });

export const useListSnapshots = (id: number, enabled = true) =>
  useQuery({
    ...api.getListSnapshotsQueryOptions(id),
    enabled: enabled && !!id,
  });

export const useSearchProject = (
  id: number,
  params: api.SearchProjectParams,
  enabled = true,
) =>
  useQuery({
    ...api.getSearchProjectQueryOptions(id, params),
    enabled: enabled && !!id && !!params.q,
  });

export const useListInfoDumps = (id: number, enabled = true) =>
  useQuery({ ...api.getListInfoDumpsQueryOptions(id), enabled: enabled && !!id });

export const useGetInfoDumpDigest = (id: number, enabled = true) =>
  useQuery({ ...api.getGetInfoDumpDigestQueryOptions(id), enabled: enabled && !!id });

export const useListNoteBubbles = (id: number, enabled = true) =>
  useQuery({ ...api.getListNoteBubblesQueryOptions(id), enabled: enabled && !!id });

export const useGetOpenaiKeyStatus = (enabled = true) =>
  useQuery({ ...api.getGetOpenaiKeyStatusQueryOptions(), enabled });

export const useListLearnedPreferences = (id: number, enabled = true) =>
  useQuery({
    ...api.getListLearnedPreferencesQueryOptions(id),
    enabled: enabled && !!id,
  });
