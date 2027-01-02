#!/usr/bin/env node
import { run } from './run.js';

process.exitCode = run(process.argv.slice(2), {
  log: (line) => {
    console.log(line);
  },
  error: (line) => {
    console.error(line);
  },
});
