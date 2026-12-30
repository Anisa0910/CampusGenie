import { FileQuestion } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../components/ui/StateViews';

export function NotFoundPage() {
  return (
    <div className="py-8">
      <EmptyState
        icon={<FileQuestion className="h-5 w-5" aria-hidden="true" />}
        title="Page not found"
        description="The requested CampusGenie destination does not exist or has moved."
        action={
          <Link
            to="/chat"
            className="cg-primary-gradient inline-flex min-h-[42px] items-center justify-center rounded-xl px-5 py-2 text-sm font-semibold text-white transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CF6]"
          >
            Go to Student Chat
          </Link>
        }
      />
    </div>
  );
}
