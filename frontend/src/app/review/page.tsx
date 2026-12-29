import { AuthGate } from "@/components/AuthGate";
import { ReviewClient } from "@/components/ReviewClient";

export const metadata = { title: "Ôn từ vựng – Study English" };

export default function ReviewPage() {
  return (
    <AuthGate>
      <div className="mx-auto w-full max-w-3xl px-4 py-8">
        <h1 className="mb-6 text-2xl font-semibold">Ôn từ vựng</h1>
        <ReviewClient />
      </div>
    </AuthGate>
  );
}
