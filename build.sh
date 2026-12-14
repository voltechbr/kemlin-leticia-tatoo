#!/bin/sh
cd "$(dirname "$0")"
npx esbuild src/simulator.js --bundle --minify --format=iife --loader:.webp=dataurl --loader:.json=json --outfile=js/simulator.bundle.js --log-level=warning
