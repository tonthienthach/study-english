import { AuthGate } from "@/components/AuthGate";
import { HistoryClient } from "@/components/HistoryClient";

export const metadata = { title: "Lịch sử luyện tập – Study English" };

export default function HistoryPage() {
  return (
    <AuthGate>
      <div className="mx-auto w-full max-w-3xl px-4 py-8">
        <h1 className="mb-6 text-2xl font-semibold">Lịch sử luyện tập</h1>
        <HistoryClient />
      </div>
    </AuthGate>
  );
}
