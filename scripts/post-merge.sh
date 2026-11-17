#!/bin/bash
set -e
npm install --no-audit --no-fund --prefer-offline
npm run db:push
npx tsx scripts/setup-judgment-boundary.ts
