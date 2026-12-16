import { AuthGate } from "@/components/AuthGate";
import { WordsClient } from "@/components/WordsClient";

export const metadata = { title: "Từ vựng – Study English" };

export default function WordsPage() {
  return (
    <AuthGate>
      <div className="mx-auto w-full max-w-3xl px-4 py-8">
        <h1 className="mb-6 text-2xl font-semibold">Từ vựng của tôi</h1>
        <WordsClient />
      </div>
    </AuthGate>
  );
}
