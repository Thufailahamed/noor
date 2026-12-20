import { LocalRepository, FixtureRepository } from './localRepository';
import { RemoteRepository, RepositoryUnavailableError } from './remoteRepository';

export type {
  AddCustomFoodInput,
  AddHydrationInput,
  AddWeightInput,
  DashboardContext,
  SunnahRepository,
  SyncOperationInput,
} from './types';
export { DEMO_SCOPE, guestScope, accountScope } from './localRepository';
export { FixtureRepository, LocalRepository, RemoteRepository, RepositoryUnavailableError };

/** Singleton local repository used by the Phase 2 mobile application. */
export const repository = new LocalRepository();
