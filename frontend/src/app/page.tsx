import Link from "next/link";

export default function Home() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-16">
      <h1 className="text-3xl font-semibold tracking-tight">Học tiếng Anh, nói tự tin hơn</h1>
      <p className="max-w-xl text-lg text-zinc-600 dark:text-zinc-400">
        Đọc một câu, nhận điểm phát âm từng từ và từng âm, rồi lưu từ vựng của riêng bạn.
      </p>
      <div className="flex gap-3">
        <Link href="/practice" className="rounded bg-foreground px-5 py-2.5 font-medium text-background">
          Luyện phát âm
        </Link>
        <Link href="/words" className="rounded border border-zinc-300 px-5 py-2.5 font-medium dark:border-zinc-700">
          Từ vựng
        </Link>
      </div>
    </div>
  );
}
