import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <section className="page">
      <h1>Page not found</h1>
      <p className="muted">The page you're looking for doesn't exist or has moved.</p>
      <p>
        <Link to="/contracts">Go to Contracts</Link>
      </p>
    </section>
  );
}
