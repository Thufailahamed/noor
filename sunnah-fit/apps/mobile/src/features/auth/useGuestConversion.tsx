import React, { useCallback, useState } from 'react';
import { ShieldCheck } from 'lucide-react-native';
import {
  completeGuestConversion,
  getGuestConversionPreview,
  type GuestConversionPreview,
} from '@/services/guestConversion';
import { useToast } from '@/providers/ToastProvider';
import { AlertDialog } from '@/components/feedback/Modals';

export interface GuestConversionFlow {
  preview: GuestConversionPreview | null;
  mergeRequired: boolean;
  processing: boolean;
  continueAfterAuth: (after: () => void) => Promise<void>;
  confirm: () => Promise<void>;
  skip: () => void;
}

/** Coordinates guest-data detection and confirmation dialogs after account auth. */
export function useGuestConversionFlow(): GuestConversionFlow {
  const toast = useToast();
  const [preview, setPreview] = useState<GuestConversionPreview | null>(null);
  const [mergeRequired, setMergeRequired] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [afterAction, setAfterAction] = useState<(() => void) | null>(null);

  const continueAfterAuth = useCallback(async (after: () => void) => {
    let pending: GuestConversionPreview | null;
    try {
      pending = await getGuestConversionPreview();
    } catch {
      pending = null;
    }
    if (pending) {
      setPreview(pending);
      setMergeRequired(false);
      setAfterAction(() => after);
      return;
    }
    after();
  }, []);

  const finish = useCallback(() => {
    const after = afterAction;
    setPreview(null);
    setAfterAction(null);
    setMergeRequired(false);
    setProcessing(false);
    after?.();
  }, [afterAction]);

  const confirm = useCallback(async () => {
    if (!preview) return;
    setProcessing(true);
    const outcome = await completeGuestConversion({ guestId: preview.guestId, confirmMerge: mergeRequired });
    if (outcome.status === 'confirmation_required') {
      setMergeRequired(true);
      setProcessing(false);
      return;
    }
    if (outcome.status === 'converted') {
      toast.showToast('Guest data transferred safely.', { variant: 'success' });
    } else if (outcome.status === 'queued') {
      toast.showToast('Guest data stays safe on this device and will transfer when you reconnect.', {
        variant: 'info',
        durationMs: 4200,
      });
    } else if (outcome.status === 'failed') {
      toast.showToast(outcome.message, { variant: 'error', durationMs: 4200 });
      setProcessing(false);
      return;
    }
    finish();
  }, [finish, mergeRequired, preview, toast]);

  const skip = useCallback(() => {
    finish();
  }, [finish]);

  return { preview, mergeRequired, processing, continueAfterAuth, confirm, skip };
}

export function GuestConversionDialog({ flow }: { flow: GuestConversionFlow }) {
  if (!flow.preview) return null;
  const counts = flow.preview.counts;
  const transferable = flow.preview.transferable.length
    ? flow.preview.transferable.join(', ')
    : 'your local guest records';
  const message = flow.mergeRequired
    ? `This account already has saved data. Merge ${transferable} from your guest profile? Existing account records and preferences will be kept, and duplicate records will be skipped. Original timestamps are preserved.`
    : `We found guest data on this device: ${transferable}. Transfer it to this account? Existing records are never overwritten, duplicates are skipped and original timestamps are preserved.${
        counts.workoutSessions ? ' Workout history is included.' : ''
      }`;
  return (
    <AlertDialog
      visible={Boolean(flow.preview)}
      title={flow.mergeRequired ? 'Merge guest data carefully?' : 'Bring your guest progress?'}
      message={message}
      confirmLabel={
        flow.processing
          ? 'Transferring…'
          : flow.mergeRequired
            ? 'Merge without overwriting'
            : 'Transfer my data'
      }
      cancelLabel="Not now — keep guest data on device"
      icon={ShieldCheck}
      onConfirm={() => {
        if (!flow.processing) void flow.confirm();
      }}
      onCancel={() => {
        if (!flow.processing) flow.skip();
      }}
    />
  );
}
