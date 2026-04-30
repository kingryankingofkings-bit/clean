import { useAuth } from "@workspace/replit-auth-web";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { BookOpenText } from "lucide-react";

export function AuthGate({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading, login } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-background">
        <Spinner />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-background text-foreground p-8">
        <div className="max-w-md text-center space-y-6">
          <div className="flex justify-center">
            <div className="rounded-full bg-primary/10 p-4">
              <BookOpenText className="h-10 w-10 text-primary" />
            </div>
          </div>
          <div className="space-y-2">
            <h1 className="text-3xl font-serif tracking-tight">Novel OS</h1>
            <p className="text-muted-foreground">
              A private workspace for sci-fi, horror, and action novels — omniscient narration, R-rated allowed.
            </p>
          </div>
          <Button onClick={login} size="lg" className="w-full">
            Sign in to continue
          </Button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
