import { requireUser } from "@/lib/auth";
import { Card } from "@/components/ui";
import { CreateWorkspaceForm } from "./create-workspace-form";

export const metadata = { title: "Criar workspace" };

export default async function OnboardingPage() {
  const user = await requireUser();
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-12">
      <Card className="w-full max-w-md">
        <h1 className="text-xl font-semibold">Olá{user.fullName ? `, ${user.fullName}` : ""}!</h1>
        <p className="mb-6 mt-2 text-sm text-muted">
          Crie um workspace para a sua empresa. Os dados de cada workspace ficam isolados: só os membros convidados
          conseguem ver.
        </p>
        <CreateWorkspaceForm />
      </Card>
    </main>
  );
}
