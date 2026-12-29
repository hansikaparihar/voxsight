import {
  parseVoiceCommand,
  redactSensitiveText,
  type NavView,
  type ParsedVoiceIntent,
  type VisionMode,
} from '../utils/voxsightLogic';

export interface VoiceCommandExecutors {
  isLogoutConfirmOpen: () => boolean;
  onConfirmLogout: () => void;
  onCancelLogout: () => void;
  onPrivacyBlocked: () => void;
  onNavigate: (view: NavView, visionMode?: VisionMode) => void;
  onAddItem: (itemName: string) => void;
  onAction: (action: Extract<ParsedVoiceIntent, { type: 'action' }>['action']) => void;
  onFollowUp: (question: string) => void;
}

/**
 * Central voice command handler reusable across the entire VOXSIGHT application.
 * Guarantees deterministic application actions instead of vague AI replies for navigation & controls.
 */
export function dispatchVoiceCommand(
  rawTranscript: string,
  executors: VoiceCommandExecutors
): ParsedVoiceIntent | null {
  const trimmed = rawTranscript.trim();
  if (!trimmed) return null;

  const safeText = redactSensitiveText(trimmed);
  if (safeText === '[Sensitive detail omitted for privacy]') {
    executors.onPrivacyBlocked();
    return null;
  }

  const intent = parseVoiceCommand(trimmed);

  // Scoped confirmation when logout modal is active.
  if (executors.isLogoutConfirmOpen()) {
    if (
      (intent.type === 'action' && intent.action === 'confirm-logout') ||
      /\b(yes|confirm|हां)\b/i.test(trimmed)
    ) {
      executors.onConfirmLogout();
      return { type: 'action', action: 'confirm-logout' };
    }
    if (
      (intent.type === 'action' && intent.action === 'cancel-logout') ||
      /\b(no|cancel|stay|नहीं)\b/i.test(trimmed)
    ) {
      executors.onCancelLogout();
      return { type: 'action', action: 'cancel-logout' };
    }
  }

  if (intent.type === 'navigate') {
    executors.onNavigate(intent.view, intent.visionMode);
    return intent;
  }

  if (intent.type === 'add-item') {
    executors.onAddItem(intent.itemName);
    return intent;
  }

  if (intent.type === 'action') {
    executors.onAction(intent.action);
    return intent;
  }

  if (intent.type === 'followup' && intent.question) {
    executors.onFollowUp(intent.question);
    return intent;
  }

  return null;
}
