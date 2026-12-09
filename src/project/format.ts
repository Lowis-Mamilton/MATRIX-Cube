import type { BlockMode } from '../blocks/setup';
import type { SWorkspace } from '../ir/compile';
import { I2C_PORTS, MOTOR_PORTS, type DriveConfig, type SensorConfig } from '../ir/types';
import { DEFAULT_SENSORS } from '../ir/compile';

export const FILE_EXTENSION = '.mbng';
export const FILE_FORMAT = 'matrixblock-ng';
export const FILE_VERSION = 1;

/** Everything that makes up a project; also the `.mbng` file body. */
export interface ProjectFile {
  format: typeof FILE_FORMAT;
  version: number;
  name: string;
  mode: BlockMode;
  drive: DriveConfig;
  /** I2C ports of the colour and distance sensors used by Icon blocks. */
  sensors: SensorConfig;
  /** AI camera settings (Word mode): which camera to use. */
  camera: CameraConfig;
  workspace: SWorkspace;
}

export interface CameraConfig {
  /** `user` = front camera (shown mirrored), `environment` = back camera. */
  facing: 'user' | 'environment';
}

export const DEFAULT_CAMERA: CameraConfig = { facing: 'user' };

export const DEFAULT_DRIVE: DriveConfig = { left: 'M1', right: 'M2', leftReversed: false, rightReversed: false };

export function newProject(name: string, mode: BlockMode): ProjectFile {
  const start = mode === 'icon' ? 'i_start' : 'w_when_start';
  return {
    format: FILE_FORMAT,
    version: FILE_VERSION,
    name,
    mode,
    drive: { ...DEFAULT_DRIVE },
    sensors: { ...DEFAULT_SENSORS },
    camera: { ...DEFAULT_CAMERA },
    workspace: { blocks: { blocks: [{ type: start, id: 'start', x: 60, y: 60 } as never] } },
  };
}

/** Validate untrusted JSON (a file the user opened) and return a project. */
export function parseProject(text: string): ProjectFile {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('not JSON');
  }
  const p = data as Partial<ProjectFile>;
  if (!p || typeof p !== 'object' || p.format !== FILE_FORMAT) throw new Error('not a MATRIX Cube project');
  if (typeof p.version !== 'number' || p.version > FILE_VERSION) throw new Error('made by a newer version');
  if (p.mode !== 'icon' && p.mode !== 'word') throw new Error('unknown block mode');
  if (!p.workspace || typeof p.workspace !== 'object') throw new Error('missing blocks');
  const pick = <T extends string>(options: readonly T[], v: unknown, fallback: T): T =>
    options.includes(v as T) ? (v as T) : fallback;
  return {
    format: FILE_FORMAT,
    version: FILE_VERSION,
    name: typeof p.name === 'string' && p.name.trim() ? p.name : 'project',
    mode: p.mode,
    drive: {
      left: pick(MOTOR_PORTS, p.drive?.left, DEFAULT_DRIVE.left),
      right: pick(MOTOR_PORTS, p.drive?.right, DEFAULT_DRIVE.right),
      // Older files have no reverse flags: their wheels run as before.
      leftReversed: p.drive?.leftReversed === true,
      rightReversed: p.drive?.rightReversed === true,
    },
    sensors: {
      color: pick(I2C_PORTS, p.sensors?.color, DEFAULT_SENSORS.color),
      distance: pick(I2C_PORTS, p.sensors?.distance, DEFAULT_SENSORS.distance),
    },
    // Files from before the AI camera have no camera settings.
    camera: { facing: pick(['user', 'environment'] as const, p.camera?.facing, DEFAULT_CAMERA.facing) },
    workspace: p.workspace,
  };
}
