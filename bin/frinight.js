#!/usr/bin/env node
import { main } from '../src/cli.js';
main(process.argv.slice(2)).catch((err) => {
    if (err && err.name === 'UsageError') {
        console.error(String(err.message));
        process.exitCode = 2;
        return;
    }
    console.error(err && err.stack ? err.stack : String(err));
    process.exitCode = 1;
});
