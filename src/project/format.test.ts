import { describe, expect, it } from 'vitest';
import { newProject, parseProject } from './format';

describe('project file format', () => {
  it('round-trips a project', () => {
    const p = newProject('My robot', 'word');
    expect(parseProject(JSON.stringify(p))).toEqual(p);
  });

  it('rejects files that are not MATRIX Cube projects', () => {
    expect(() => parseProject('hello')).toThrow();
    expect(() => parseProject('{"format":"other"}')).toThrow();
    expect(() => parseProject(JSON.stringify({ ...newProject('x', 'icon'), version: 99 }))).toThrow();
    expect(() => parseProject(JSON.stringify({ ...newProject('x', 'icon'), mode: 'python' }))).toThrow();
  });

  it('fills in sensor ports for older files', () => {
    const { sensors: _drop, ...old } = newProject('x', 'icon');
    void _drop;
    expect(parseProject(JSON.stringify(old)).sensors).toEqual({ color: 'I2C1', distance: 'I2C2' });
  });

  it('keeps wheel reverse flags and defaults them off in older files', () => {
    const drive = { left: 'M1', right: 'M2', rightReversed: true };
    expect(parseProject(JSON.stringify({ ...newProject('a', 'icon'), drive })).drive).toEqual({
      left: 'M1',
      right: 'M2',
      leftReversed: false,
      rightReversed: true,
    });
  });

  it('keeps the camera choice and defaults to the front camera', () => {
    const back = { ...newProject('a', 'word'), camera: { facing: 'environment' } };
    expect(parseProject(JSON.stringify(back)).camera).toEqual({ facing: 'environment' });
    const { camera: _, ...old } = newProject('a', 'word');
    expect(parseProject(JSON.stringify(old)).camera).toEqual({ facing: 'user' });
    expect(parseProject(JSON.stringify({ ...back, camera: { facing: 'sideways' } })).camera).toEqual({ facing: 'user' });
  });

  it('repairs bad drive ports and empty names', () => {
    const p = parseProject(JSON.stringify({ ...newProject('', 'icon'), drive: { left: 'M9', right: 'M3' } }));
    expect(p.drive).toEqual({ left: 'M1', right: 'M3', leftReversed: false, rightReversed: false });
    expect(p.name).toBe('project');
  });
});
