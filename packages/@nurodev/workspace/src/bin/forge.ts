#!/usr/bin/env node

import { forge } from '#/forge/index.ts';

await forge(process.argv.slice(2));
