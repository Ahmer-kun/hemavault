import { useQueryClient } from '@tanstack/react-query';
import { Button } from '../../components/ui/Button';
import { PageHeader } from '../../components/ui/PageHeader';
import { SystemStatus } from '../../features/system/SystemStatus';

/**
 * Operator-facing dependency check. It intentionally exposes only liveness and
 * database readiness, never configuration values or stack details.
 */
export function SystemStatusPage() {
  const queryClient = useQueryClient();
  return (
    <div>
      <PageHeader
        title="System status"
        description="Availability of the API and its database dependency. Refreshing re-checks both endpoints."
        actions={
          <Button
            variant="secondary"
            onClick={() => {
              void queryClient.invalidateQueries({ queryKey: ['health'] });
            }}
          >
            Re-check status
          </Button>
        }
      />
      <SystemStatus />
    </div>
  );
}
