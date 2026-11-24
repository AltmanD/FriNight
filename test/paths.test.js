import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeProjectPath as key, projectName } from '../src/paths.js';
test('path styles are independent of host OS', () => { assert.equal(key('C:/Users/A/code/Demo'), key('c:/users/a/code/demo/')); assert.equal(key('/Users/a/Demo'), key('/Users/a/demo')); assert.notEqual(key('/home/a/Demo'), key('/home/a/demo')); assert.equal(projectName(''), '未知项目'); });
