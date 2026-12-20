import { useState, useEffect } from 'react';
import { useT } from '../../store';
import { clearHD, storage, downloadHD } from './assets';
import { WaveButton } from '../ui';
export function MapStorage() {
  const t = useT(),
    [bytes, setBytes] = useState(0),
    [progress, setProgress] = useState<number | null>(null),
    [failed, setFailed] = useState(false);
  useEffect(() => {
    void storage()
      .then(setBytes)
      .catch(() => setFailed(true));
  }, []);
  async function toggle() {
    setProgress(0);
    setFailed(false);
    try {
      if (bytes) await clearHD();
      else await downloadHD(setProgress);
      setBytes(await storage());
    } catch {
      setFailed(true);
    } finally {
      setProgress(null);
    }
  }
  return (
    <WaveButton
      kind="secondary"
      label={
        progress !== null
          ? Math.round(progress * 100) + '%'
          : bytes
            ? t('waveClearHD') + ' · ' + (bytes / 1e6).toFixed(1) + ' MB'
            : t(failed ? 'waveRetryHD' : 'waveHD')
      }
      disabled={progress !== null}
      onPress={toggle}
    />
  );
}
