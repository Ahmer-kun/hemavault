import { execFileSync } from 'node:child_process';

const CONTAINER_NAME = 'hemavault-test-db';
const EXPECTED_IMAGE = 'postgres:16';
const EXPECTED_HOST = 'localhost';
const EXPECTED_PORT = '5433';
const EXPECTED_DATABASE = 'hemavault_test';
const EXPECTED_USER = 'hemavault';

function run(command: string, args: string[]): string {
  try {
    return execFileSync(command, args, {
      encoding: 'utf8',
      timeout: 15_000,
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  } catch {
    throw new Error('E2E_DATABASE_GUARD: isolated container verification failed');
  }
}

/**
 * Fail closed before any browser-suite database operation.
 *
 * The terminal journeys are only permitted against the dedicated local
 * PostgreSQL container. This checks the URL target, Docker identity, image,
 * health, and published host port without printing the connection string.
 */
export function assertIsolatedTestDatabase(url: string): void {
  const parsed = new URL(url);
  const database = parsed.pathname.replace(/^\//, '').split('?')[0];
  if (
    parsed.protocol !== 'postgresql:' ||
    parsed.hostname !== EXPECTED_HOST ||
    parsed.port !== EXPECTED_PORT ||
    database !== EXPECTED_DATABASE ||
    decodeURIComponent(parsed.username) !== EXPECTED_USER
  ) {
    throw new Error('E2E_DATABASE_GUARD: expected localhost:5433/hemavault_test as hemavault');
  }

  const inspectRaw = run('docker', ['inspect', CONTAINER_NAME]);
  const inspected = JSON.parse(inspectRaw) as Array<{
    Name?: string;
    Config?: { Image?: string };
    State?: { Status?: string; Running?: boolean };
    NetworkSettings?: {
      Ports?: Record<string, Array<{ HostIp?: string; HostPort?: string }> | null>;
    };
  }>;
  const container = inspected[0];
  const bindings = container?.NetworkSettings?.Ports?.['5432/tcp'] ?? [];
  const publishedOn5433 = bindings.some(
    (binding) =>
      binding.HostPort === EXPECTED_PORT && (!binding.HostIp || binding.HostIp === '0.0.0.0'),
  );
  if (
    container?.Name !== `/${CONTAINER_NAME}` ||
    container.Config?.Image !== EXPECTED_IMAGE ||
    container.State?.Status !== 'running' ||
    container.State.Running !== true ||
    !publishedOn5433
  ) {
    throw new Error(
      'E2E_DATABASE_GUARD: container identity, image, health, or host port does not match the isolated fixture',
    );
  }

  const readiness = run('docker', [
    'exec',
    CONTAINER_NAME,
    'pg_isready',
    '-U',
    EXPECTED_USER,
    '-d',
    EXPECTED_DATABASE,
  ]);
  if (!readiness.includes('accepting connections')) {
    throw new Error('E2E_DATABASE_GUARD: isolated PostgreSQL is not accepting connections');
  }
}
