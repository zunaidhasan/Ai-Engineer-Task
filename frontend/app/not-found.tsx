import Link from "next/link";
import { FileQuestion } from "lucide-react";

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
        <FileQuestion size={24} aria-hidden="true" />
      </span>
      <h1 className="mt-4 text-2xl font-bold tracking-tight text-gray-900">Page not found</h1>
      <p className="mt-1 max-w-md text-sm text-gray-500">
        The page you are looking for does not exist, or the record may have been deleted.
      </p>
      <Link
        href="/"
        className="mt-5 inline-flex items-center justify-center gap-1.5 rounded-lg border border-transparent bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"
      >
        Back to dashboard
      </Link>
    </div>
  );
}
