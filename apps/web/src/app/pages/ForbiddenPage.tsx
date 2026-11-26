import { Link } from 'react-router-dom';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { buttonClass } from '../../components/ui/buttonStyles';
import { PageHeader } from '../../components/ui/PageHeader';

export function ForbiddenPage() {
  return (
    <div>
      <PageHeader
        title="You do not have access to this area"
        description="Your account is signed in, but it does not hold the permission required for this page."
      />
      <Alert tone="warning" title="Permission required">
        Permissions are enforced by the server. If you believe you should have access, ask a
        facility manager or platform administrator to review your role assignment.
      </Alert>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link to="/" className={buttonClass('primary', 'md')}>
          Return to overview
        </Link>
        <Link to="/profile" className={buttonClass('secondary', 'md')}>
          View my access
        </Link>
      </div>
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div>
      <PageHeader
        title="Page not found"
        description="The page you requested does not exist, or the record is no longer available."
      />
      <div className="flex flex-wrap gap-2">
        <Link to="/" className={buttonClass('primary', 'md')}>
          Return to overview
        </Link>
        <Button variant="secondary" onClick={() => window.history.back()}>
          Go back
        </Button>
      </div>
    </div>
  );
}
