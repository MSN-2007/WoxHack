import { SearchX } from 'lucide-react';
import { ButtonLink } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/Feedback';

export default function NotFoundPage() {
  return (
    <div className="mx-auto max-w-xl px-4 py-24">
      <EmptyState
        icon={<SearchX className="h-5 w-5" />}
        title="Page not found"
        description="The page you are looking for does not exist."
        action={<ButtonLink to="/">Back to home</ButtonLink>}
      />
    </div>
  );
}
