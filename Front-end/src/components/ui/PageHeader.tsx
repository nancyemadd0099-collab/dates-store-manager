import type { ReactNode } from 'react';

interface PageHeaderProps {
  title: string;
  description?: string;
  action?: ReactNode;
  filters?: ReactNode;
}

export default function PageHeader({ title, description, action, filters }: PageHeaderProps) {
  return (
    <div className="mb-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2.5 text-xl font-bold text-palm-900">
            <span className="h-6 w-1.5 rounded-full bg-gradient-to-b from-gold-400 to-palm-600" aria-hidden="true" />
            {title}
          </h1>
          {description && <p className="mt-1 text-sm text-sage-600">{description}</p>}
        </div>
        {action && <div className="flex items-center gap-2">{action}</div>}
      </div>
      {filters && <div className="mt-4">{filters}</div>}
    </div>
  );
}