import { IspLearnError } from '../../core/application';

export interface FormattedUiError {
  message: string;
  code?: string;
  details: string[];
}

export function formatUiError(error: unknown, fallbackMessage: string): FormattedUiError {
  if (error instanceof IspLearnError) {
    return {
      message: error.message,
      code: error.code,
      details: [...error.details],
    };
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    return {
      message: error.message,
      details: [],
    };
  }
  return {
    message: fallbackMessage,
    details: [],
  };
}
