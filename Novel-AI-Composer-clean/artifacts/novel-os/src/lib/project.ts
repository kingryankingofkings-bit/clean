import { useParams } from "wouter";

export function useProjectId(): number {
  const params = useParams<{ id?: string }>();
  const raw = params.id ?? "0";
  const n = Number(raw);
  return Number.isFinite(n) ? n : 0;
}
