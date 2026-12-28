import { RuleTester } from 'vite-plus/lint/plugins-dev';
import { describe, it } from 'vite-plus/test';

RuleTester.describe = describe as RuleTester.DescribeFn;
RuleTester.it = it;

export const ruleTester = new RuleTester();
