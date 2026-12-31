import { expect, it } from 'vitest';
import project from '../../ios/App/App.xcodeproj/project.pbxproj?raw';
import pkg from '../../package.json';
import { APP } from './constants';

/** O Android lê-a do package.json. As outras duas escrevem-se à mão, e esquecem-se. */
it('a versão é a mesma no site, no Android e no iPhone', () => {
  const ios = [...project.matchAll(/MARKETING_VERSION = ([^;]+);/g)].map(([, version]) => version);
  expect(new Set([APP.version, pkg.version, ...ios])).toEqual(new Set([APP.version]));
});
