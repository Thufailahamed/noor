import { ReaderSettingsPanel } from '../src/reader-ui';
import { SubScreen } from '../src/kit';
import { useT } from '../src/store';

/** Reading preferences, reachable from Settings and the Quran tab. */
export default function ReaderSettingsScreen() {
  const t = useT();
  return (
    <SubScreen illustration="reader" eyebrow={t('readerSettingsBody')} title={t('readerSettings')} fallback="/quran">
      <ReaderSettingsPanel />
    </SubScreen>
  );
}
