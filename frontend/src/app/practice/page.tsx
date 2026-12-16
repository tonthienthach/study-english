import { AuthGate } from "@/components/AuthGate";
import { PracticeClient } from "@/components/PracticeClient";

export const metadata = { title: "Luyện phát âm – Study English" };

export default function PracticePage() {
  return (
    <AuthGate>
      <div className="mx-auto w-full max-w-3xl px-4 py-8">
        <h1 className="mb-6 text-2xl font-semibold">Luyện phát âm</h1>
        <PracticeClient />
      </div>
    </AuthGate>
  );
}
