import { useTranslation } from 'react-i18next';

/** Full setup guide (Arduino IDE, libraries, troubleshooting). */
const GUIDE_URL = 'https://github.com/Lowis-Mamilton/MATRIX-Cube/blob/main/firmware/README.md';
const SEEN_KEY = 'mb.firmwareHintSeen';

/** True until the firmware hint has been dismissed once in this browser. */
export function firmwareHintPending(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) !== '1';
  } catch {
    return false;
  }
}

function markSeen() {
  try {
    localStorage.setItem(SEEN_KEY, '1');
  } catch {
    /* storage unavailable: the hint simply shows again next time */
  }
}

/**
 * Shown on first launch (and from the ☰ menu): a board must be flashed once
 * with MatrixCubeLink from a computer before the app can connect to it.
 */
export function FirmwareDialog({ onClose }: { onClose(): void }) {
  const { t } = useTranslation();
  const close = () => {
    markSeen();
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={close}>
      <div
        className="modal firmware-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="firmware-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="firmware-title">{t('ui.firmwareTitle')}</h2>
        <p className="hint">{t('ui.firmwareIntro')}</p>
        <ol className="firmware-steps">
          <li>{t('ui.firmwareStep1')}</li>
          <li>{t('ui.firmwareStep2')}</li>
          <li>{t('ui.firmwareStep3')}</li>
          <li>{t('ui.firmwareStep4')}</li>
        </ol>
        <p className="hint">{t('ui.firmwareSimHint')}</p>
        <div className="dialog-actions">
          <a className="secondary" href={GUIDE_URL} target="_blank" rel="noopener">
            {t('ui.firmwareGuide')}
          </a>
          <button type="button" className="primary" onClick={close}>{t('ui.gotIt')}</button>
        </div>
      </div>
    </div>
  );
}
