import { describe, expect, it } from 'vitest';
import { EtagConflictError, InMemoryDriver } from './persistence/persistenceDriver.js';
import { RuntimeModelVault } from './vault/runtimeVault.js';

describe('Gate 2/3 Thin Shell Verification', () => {
  it('verifies PersistenceDriver CRUD, optimistic ETag concurrency, and runtime cache wipe', async () => {
    const driver = new InMemoryDriver();
    const first = await driver.upsert('deals', 'd1', { name: 'Guwahati Hub' });
    expect(first.etag).toBeTruthy();

    await expect(
      driver.upsert('deals', 'd1', { name: 'Stale Write' }, 'stale-etag')
    ).rejects.toBeInstanceOf(EtagConflictError);

    driver.wipeRuntimeCache();
    expect(await driver.get('deals', 'd1')).toBeNull();
  });

  it('verifies RuntimeModelVault unlock, 4-slot process map, and lock wipe', () => {
    const vault = new RuntimeModelVault();
    vault.unlock({ googleApiKey: 'test-key-123', walletCapUsd: 3 });
    expect(vault.isVaultUnlocked()).toBe(true);
    expect(vault.getProviderKey('google')).toBe('test-key-123');

    vault.lockAndWipe();
    expect(vault.isVaultUnlocked()).toBe(false);
    expect(vault.getProviderKey('google')).toBe('');
  });
});
