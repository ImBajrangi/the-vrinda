#!/usr/bin/env node
/**
 * Configures Cloudflare R2 (`vrindopnishad-media`) Bucket Lifecycle Rules via Cloudflare API v4:
 *  - Aborts incomplete multipart uploads after 1 day (prevents orphaned hidden storage billing)
 *  - Expires ephemeral client share images (`generated/share/`) after 180 days so R2 stays
 *    cleanly well under the 10 GB/month free tier while `books/`, `audio/`, `media/`, and
 *    canonical `generated/pdf/` remain preserved permanently (governed by Edge byte-quota LRU).
 *
 * Usage:
 *   CLOUDFLARE_API_TOKEN="..." node scripts/configure-r2-lifecycle.mjs --apply
 *   CLOUDFLARE_API_TOKEN="..." node scripts/configure-r2-lifecycle.mjs          # dry-run inspect
 */
import process from 'node:process';

const BUCKET = 'vrindopnishad-media';
const TOKEN = (process.env.CLOUDFLARE_API_TOKEN || '').trim();
const APPLY = process.argv.includes('--apply');

if (!TOKEN) {
  console.error('Missing CLOUDFLARE_API_TOKEN');
  process.exit(1);
}

const headers = {
  Authorization: `Bearer ${TOKEN}`,
  'Content-Type': 'application/json',
};

async function main() {
  const accRes = await fetch('https://api.cloudflare.com/client/v4/accounts', { headers });
  const accData = await accRes.json();
  const accId = accData?.result?.[0]?.id;
  if (!accId) throw new Error('Could not resolve Cloudflare Account ID');

  const lifecycleUrl = `https://api.cloudflare.com/client/v4/accounts/${accId}/r2/buckets/${BUCKET}/lifecycle`;

  const currentRes = await fetch(lifecycleUrl, { headers });
  const currentJson = await currentRes.json();
  console.log('Current R2 lifecycle config:', JSON.stringify(currentJson?.result || currentJson, null, 2));

  const desiredRules = [
    {
      id: 'vrind-abort-stale-multipart',
      enabled: true,
      conditions: { prefix: '' },
      abortMultipartUploadsTransition: {
        condition: { maxAge: 86400, type: 'Age' },
      },
    },
    {
      id: 'vrind-expire-ephemeral-share-cards-180d',
      enabled: true,
      conditions: { prefix: 'generated/share/' },
      deleteObjectsTransition: {
        condition: { maxAge: 180 * 86400, type: 'Age' },
      },
    },
  ];

  if (!APPLY) {
    console.log('\nDry-run only. Re-run with `--apply` to install rules cleanly.');
    return;
  }

  const putRes = await fetch(lifecycleUrl, {
    method: 'PUT',
    headers,
    body: JSON.stringify({ rules: desiredRules }),
  });
  const putJson = await putRes.json();
  if (!putRes.ok || !putJson.success) {
    throw new Error(`Failed setting lifecycle policy: ${JSON.stringify(putJson)}`);
  }
  console.log('\n✓ R2 lifecycle rules installed cleanly for 10GB free-tier hygiene!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
