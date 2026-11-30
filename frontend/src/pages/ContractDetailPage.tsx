import { useParams } from 'react-router-dom';
import { PagePlaceholder } from './PagePlaceholder';

export function ContractDetailPage() {
  const { id } = useParams();
  return (
    <PagePlaceholder title="Contract" ticket="US-22 A">
      <p className="subtle">Contract id: {id}</p>
    </PagePlaceholder>
  );
}
