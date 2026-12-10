export default function LoadingPage() {
  return (
    <div className="grid min-h-[50vh] place-items-center bg-[#F6F7FB]" role="status">
      <div className="flex items-center gap-3 font-medium text-[#17203A]">
        <span className="h-6 w-6 rounded-full border-2 border-[#B9C7FF] border-t-[#17203A] motion-safe:animate-spin" aria-hidden />
        Loading…
      </div>
    </div>
  );
}
