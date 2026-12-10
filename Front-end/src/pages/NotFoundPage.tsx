import { Link } from 'react-router-dom';
import { SearchX } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import EmptyState from '@/components/ui/EmptyState';

export default function NotFoundPage() {
  return (
    <Card>
      <EmptyState
        icon={<SearchX className="h-7 w-7" />}
        title="الصفحة غير موجودة"
        description="الرابط ده غلط أو الصفحة اتنقلت"
        action={
          <Link to="/" className="btn-primary">
            الرجوع للرئيسية
          </Link>
        }
      />
    </Card>
  );
}
