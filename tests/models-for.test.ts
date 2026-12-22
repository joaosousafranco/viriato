import { describe, expect, it } from 'vitest';
import { kindOfModel, modelsFor } from '../src/render/models';

describe('kindOfModel', () => {
  it('strips the suffixes of states and stages', () => {
    expect(kindOfModel('boatshed_stocks')).toBe('boatshed');
    expect(kindOfModel('fishrack_bare')).toBe('fishrack');
    expect(kindOfModel('farm_crop2')).toBe('farm');
    expect(kindOfModel('greattheatre_stage1')).toBe('greattheatre');
    expect(kindOfModel('house7')).toBe('house');
    expect(kindOfModel('market')).toBe('market');
  });
});

describe('modelsFor', () => {
  const all = ['house3', 'farm', 'farm_crop1', 'boatshed', 'boatshed_stocks', 'fishrack', 'fishrack_bare', 'rubble'];

  it('leaves the Norse-only models out for Rome', () => {
    expect(modelsFor('models', all)).toEqual(['house3', 'farm', 'farm_crop1', 'rubble']);
  });

  it('keeps them for the Norse, and keeps rubble for everyone', () => {
    expect(modelsFor('models/norse', all)).toEqual(all);
    expect(modelsFor('models/andalus', all)).toEqual(['rubble']);
  });

  it('does not filter art that belongs to no civilization', () => {
    expect(modelsFor('elsewhere', all)).toEqual(all);
  });
});
