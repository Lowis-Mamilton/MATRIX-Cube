import { useTranslation } from 'react-i18next';
import { useApp } from './store';
import { I2C_PORTS, MOTOR_PORTS } from '../ir/types';

export function SettingsDialog({ onClose }: { onClose(): void }) {
  const { t } = useTranslation();
  const project = useApp((s) => s.project);
  const setDrive = useApp((s) => s.setDrive);
  const setSensors = useApp((s) => s.setSensors);
  if (!project) return null;
  const { drive, sensors } = project;

  const dropdown = <T extends string>(label: string, value: T, options: readonly T[], onChange: (v: T) => void) => (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as T)}>
      {options.map((p) => (
        <option key={p} value={p}>{p}</option>
      ))}
    </select>
  );

  const select = <T extends string>(label: string, value: T, options: readonly T[], onChange: (v: T) => void) => (
    <label className="setting">
      <span>{label}</span>
      {dropdown(label, value, options, onChange)}
    </label>
  );

  /** A wheel: its motor port plus a Reverse switch for mirrored motors. */
  const wheel = (side: 'left' | 'right', label: string) => {
    const reversed = side === 'left' ? 'leftReversed' : 'rightReversed';
    return (
      <div className="setting">
        <span>{label}</span>
        <span className="setting-controls">
          {dropdown(label, drive[side], MOTOR_PORTS, (port) => setDrive({ ...drive, [side]: port }))}
          <label className="setting-check">
            <input
              type="checkbox"
              checked={!!drive[reversed]}
              onChange={(e) => setDrive({ ...drive, [reversed]: e.target.checked })}
            />
            {t('ui.reverseMotor')}
          </label>
        </span>
      </div>
    );
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="settings-title" onClick={(e) => e.stopPropagation()}>
        <h2 id="settings-title">{t('ui.settings')}</h2>
        <h3>{t('ui.driveSettings')}</h3>
        {wheel('left', t('ui.leftMotor'))}
        {wheel('right', t('ui.rightMotor'))}
        <p className="hint">{t('ui.reverseHint')}</p>
        {project.mode === 'icon' && (
          <>
            <h3>{t('ui.sensorPorts')}</h3>
            {select(t('ui.colorSensor'), sensors.color, I2C_PORTS, (color) => setSensors({ ...sensors, color }))}
            {select(t('ui.distanceSensor'), sensors.distance, I2C_PORTS, (distance) => setSensors({ ...sensors, distance }))}
          </>
        )}
        <button type="button" className="primary" onClick={onClose}>{t('ui.close')}</button>
      </div>
    </div>
  );
}
