import { useParams } from 'react-router-dom';
import { PagePlaceholder } from './PagePlaceholder';

export function ContractFormPage() {
  const { id } = useParams();
  return <PagePlaceholder title={id ? 'Edit contract' : 'New contract'} ticket="US-23 B" />;
}
