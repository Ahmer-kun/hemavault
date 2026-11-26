import { PrismaClient } from '@prisma/client';
import { assertIsolatedTestDatabase } from './database-guard';
import { E2E_IDS, requiredEnv } from './fixtures';
import { cleanupTerminalFixtures } from './terminal-fixtures';

export default async function globalTeardown(): Promise<void> {
  const url = requiredEnv('TEST_DATABASE_URL');
  assertIsolatedTestDatabase(url);
  const prisma = new PrismaClient({ datasources: { db: { url } } });
  const adminIds = [E2E_IDS.adminUser, E2E_IDS.adminReportsUser, E2E_IDS.adminFulfilmentUser];

  try {
    // The non-clinical fixture must not remain active for later API suites.
    await prisma.compatibilityRule.deleteMany({ where: { ruleSetId: E2E_IDS.ruleSet } });
    await prisma.compatibilityRuleSet.deleteMany({ where: { id: E2E_IDS.ruleSet } });
    await cleanupTerminalFixtures(prisma);
    // Remove only the browser suite's global roles so backend RBAC tests that
    // assert the last super-admin guard see their original catalogue.
    await prisma.userRole.deleteMany({
      where: { userId: { in: adminIds }, role: { code: 'PLATFORM_SUPER_ADMIN' } },
    });

    const [activeRuleSets, leftoverSuperAdmins] = await Promise.all([
      prisma.compatibilityRuleSet.count({ where: { status: 'ACTIVE' } }),
      prisma.userRole.count({
        where: { userId: { in: adminIds }, role: { code: 'PLATFORM_SUPER_ADMIN' } },
      }),
    ]);
    if (activeRuleSets > 0 || leftoverSuperAdmins > 0) {
      throw new Error(
        `E2E_TEARDOWN_INVARIANT: activeRuleSets=${activeRuleSets}, browserSuiteSuperAdmins=${leftoverSuperAdmins}`,
      );
    }
  } finally {
    await prisma.$disconnect();
  }
}
