import type { EditorialPortResult, EditorialWorkflowPort } from '../../application';

const NOT_CONFIGURED_MESSAGE =
  'Mode local uniquement : aucun serveur éditorial connecté n’est configuré.';

function notConfiguredResult<T>(): EditorialPortResult<T> {
  return {
    kind: 'NOT_CONFIGURED',
    message: NOT_CONFIGURED_MESSAGE,
  };
}

/**
 * Local-only no-op EditorialWorkflowPort adapter used when no remote server is configured.
 */
export function createLocalNoopEditorialAdapter(): EditorialWorkflowPort {
  return {
    mode: 'LOCAL_NOOP',

    async listResources() {
      return notConfiguredResult();
    },

    async listReviews() {
      return notConfiguredResult();
    },

    async createDraft() {
      return notConfiguredResult();
    },

    async updateDraft() {
      return notConfiguredResult();
    },

    async submitReview() {
      return notConfiguredResult();
    },

    async transitionStatus() {
      return notConfiguredResult();
    },

    async createNewVersionFromPublished() {
      return notConfiguredResult();
    },

    async listAssessmentsForResource() {
      return notConfiguredResult();
    },

    async updateAssessment() {
      return notConfiguredResult();
    },

    async transitionAssessmentStatus() {
      return notConfiguredResult();
    },
  };
}
