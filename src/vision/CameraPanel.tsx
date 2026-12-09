import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../app/store';
import { CAMERA_MODELS, type CameraModel } from '../ir/types';
import { cameraModels } from '../ir/camera';
import { compile } from '../ir/compile';
import { cameraSupported, cameraVideo, parkVideo, setModels, startCamera, stopCamera } from './camera';
import { useVision, type Overlay } from './state';

/** Body landmark pairs drawn as the skeleton (MediaPipe pose indices). */
const BONES: [number, number][] = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24],
];
const MODEL_LABELS: Record<CameraModel, string> = { hand: 'ui.cameraHand', face: 'ui.cameraFace', pose: 'ui.cameraBody' };

/** Models the open project's program uses; hand gestures when it uses none. */
function programModels(): Set<CameraModel> {
  const project = useApp.getState().project;
  try {
    const models = project ? cameraModels(compile(project.workspace, project.sensors)) : new Set<CameraModel>();
    return models.size ? models : new Set(['hand']);
  } catch {
    // A half-built program may not compile yet.
    return new Set(['hand']);
  }
}

/** Draw what the models found over the preview (in raw image coordinates; CSS mirrors it). */
function draw(canvas: HTMLCanvasElement | null, overlay: Overlay) {
  if (!canvas) return;
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * dpr)) canvas.width = Math.round(w * dpr);
  if (canvas.height !== Math.round(h * dpr)) canvas.height = Math.round(h * dpr);
  const g = canvas.getContext('2d');
  if (!g) return;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  g.lineWidth = 3;
  g.lineCap = 'round';

  g.strokeStyle = '#FDD835';
  for (const f of overlay.faces) g.strokeRect(f.x * w, f.y * h, f.w * w, f.h * h);

  if (overlay.pose) {
    const p = overlay.pose;
    g.strokeStyle = '#43A047';
    for (const [a, b] of BONES) {
      if ((p[a]?.visibility ?? 0) < 0.5 || (p[b]?.visibility ?? 0) < 0.5) continue;
      g.beginPath();
      g.moveTo(p[a].x * w, p[a].y * h);
      g.lineTo(p[b].x * w, p[b].y * h);
      g.stroke();
    }
  }

  g.fillStyle = '#6EC9EF';
  for (const pt of overlay.hand ?? []) {
    g.beginPath();
    g.arc(pt.x * w, pt.y * h, 3.5, 0, Math.PI * 2);
    g.fill();
  }
}

/**
 * The "AI camera" section of the simulator dock (Word projects): preview with
 * what the AI sees drawn on top, model switches and live readings.
 */
export function CameraPanel() {
  const { t } = useTranslation();
  const facing = useApp((s) => s.project?.camera.facing ?? 'user');
  const setCamera = useApp((s) => s.setCamera);
  const { status, error, errorText, models, readings: r, panelOpen } = useVision();
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const active = status === 'starting' || status === 'loading' || status === 'on';

  // Show the camera inside the panel while both are open.
  useEffect(() => {
    const el = box.current;
    if (!panelOpen || !active || !el) return;
    el.prepend(cameraVideo());
    return () => parkVideo();
  }, [panelOpen, active]);

  useEffect(() => useVision.subscribe((s, prev) => s.overlay !== prev.overlay && draw(canvas.current, s.overlay)), []);

  const turnOn = () => {
    if (!CAMERA_MODELS.some((m) => models[m])) {
      // Start with what the program uses, or hand gestures if it uses none yet.
      setModels(Object.fromEntries([...programModels()].map((m) => [m, true])));
    }
    startCamera(facing).catch(() => {
      /* the panel shows the error */
    });
  };

  const switchCamera = () => {
    const next = facing === 'user' ? 'environment' : 'user';
    setCamera({ facing: next });
    if (active) startCamera(next).catch(() => {});
  };

  const onToggle = (open: boolean) => {
    useVision.setState({ panelOpen: open });
    // A closed panel keeps the camera only for a running program.
    if (!open && !useApp.getState().running) stopCamera();
  };

  const errorMessage =
    error === 'unsupported' || !cameraSupported()
      ? t('ui.cameraUnsupported')
      : error === 'denied'
        ? t('ui.cameraDenied')
        : error === 'failed'
          ? t('ui.cameraFailed', { detail: errorText })
          : null;
  const nothing = <span className="muted">{t('ui.cameraNothing')}</span>;

  return (
    <details className="sim-sensors sim-camera" open={panelOpen} onToggle={(e) => onToggle(e.currentTarget.open)}>
      <summary>{t('ui.camera')}</summary>

      <div className="camera-actions">
        {active ? (
          <button type="button" className="secondary" onClick={stopCamera}>{t('ui.cameraOff')}</button>
        ) : (
          <button type="button" className="primary" onClick={turnOn} disabled={!cameraSupported()}>{t('ui.cameraOn')}</button>
        )}
        <button type="button" className="secondary" onClick={switchCamera}>{t('ui.cameraSwitch')}</button>
      </div>

      <div className="sim-field">
        <span>{t('ui.cameraModels')}</span>
        <div className="chips">
          {CAMERA_MODELS.map((m) => (
            <button key={m} type="button" className="chip" aria-pressed={models[m]} onClick={() => setModels({ [m]: !models[m] })}>
              {t(MODEL_LABELS[m])}
            </button>
          ))}
        </div>
      </div>

      {active && (
        <div ref={box} className={`camera-view ${facing === 'user' ? 'mirrored' : ''}`}>
          <canvas ref={canvas} className="camera-overlay" aria-hidden />
        </div>
      )}
      {status === 'starting' && <p className="sim-hint">{t('ui.cameraStarting')}</p>}
      {status === 'loading' && <p className="sim-hint">{t('ui.cameraLoading')}</p>}
      {errorMessage && <p className="camera-error" role="alert">{errorMessage}</p>}
      {status === 'off' && !errorMessage && <p className="sim-hint">{t('ui.cameraIdle')}</p>}

      {status === 'on' && (
        <dl className="live-readings">
          {models.hand && (
            <>
              <div>
                <dt>{t('ui.cameraHand')}</dt>
                <dd>
                  {r.gesture !== 'none'
                    ? `${t(`blocks.MB_CG_${r.gesture.toUpperCase()}`)} (${Math.round(r.gestureScore * 100)}%)`
                    : nothing}
                </dd>
              </div>
              <div>
                <dt>{t('ui.cameraHandPos')}</dt>
                <dd>{r.handSeen ? t('ui.cameraXY', { x: r.handX, y: r.handY }) : nothing}</dd>
              </div>
            </>
          )}
          {models.face && (
            <div>
              <dt>{t('ui.cameraFace')}</dt>
              <dd>{r.faces > 0 ? t('ui.cameraFaceInfo', { count: r.faces, x: r.faceX, size: r.faceSize }) : nothing}</dd>
            </div>
          )}
          {models.pose && (
            <>
              <div>
                <dt>{t('ui.cameraPose')}</dt>
                <dd>{r.pose !== 'none' ? t(`blocks.MB_CP_${r.pose.toUpperCase()}`) : nothing}</dd>
              </div>
              <div>
                <dt>{t('ui.cameraBody')}</dt>
                <dd>
                  {r.bodySeen
                    ? t('ui.cameraBodyInfo', { x: r.bodyX, lean: r.bodyLean, left: r.leftHandHeight, right: r.rightHandHeight })
                    : nothing}
                </dd>
              </div>
            </>
          )}
        </dl>
      )}
      <p className="sim-hint">{t('ui.cameraPrivacy')}</p>
    </details>
  );
}
