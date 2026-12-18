import { RuleTester } from 'vite-plus/lint/plugins-dev';
import { describe, it } from 'vite-plus/test';

// oxlint-disable-next-line typescript/strict-void-return -- The rule tester ignores the suite that `describe` returns.
RuleTester.describe = describe;
RuleTester.it = it;

export const ruleTester = new RuleTester();
