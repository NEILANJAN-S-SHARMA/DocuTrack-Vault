import { CreditCard, ShieldCheck, GraduationCap, IdCard } from 'lucide-react';
import type { DocumentCategory } from '../types';

interface CategoryIconProps {
  category: DocumentCategory;
  className?: string;
}

export function CategoryIcon({ category, className = 'h-5 w-5' }: CategoryIconProps) {
  switch (category) {
    case 'Cards':
      return <CreditCard className={className} aria-hidden="true" />;
    case 'Insurance':
      return <ShieldCheck className={className} aria-hidden="true" />;
    case 'Academic':
      return <GraduationCap className={className} aria-hidden="true" />;
    case 'Official IDs':
    default:
      return <IdCard className={className} aria-hidden="true" />;
  }
}
