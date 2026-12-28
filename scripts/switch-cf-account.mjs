#!/usr/bin/env node
/**
 * One-command, zero-downtime Cloudflare Pages account switcher (Account A <-> Account B).
 *
 * Keeps the vrindopnishad.in DNS zone, mail, WAF, Cache Rules, and Tiered Cache on Account A,
 * while toggling bhav.vrindopnishad.in & path.vrindopnishad.in Pages compute between:
 *   - Account A: 755b9a1ccd831885774adfd2898ab5bc (the-vrinda.pages.dev)
 *   - Account B: 4104273056709adfa1e78cf597e5b2c9 (the-vrinda-pd8.pages.dev)
 *
 * Usage:
 *   ./scripts/switch-cf-account.mjs            # Auto-switches to the OTHER account + deploys dist/
 *   ./scripts/switch-cf-account.mjs a          # Switch explicitly to Account A
 *   ./scripts/switch-cf-account.mjs b          # Switch explicitly to Account B
 *   ./scripts/switch-cf-account.mjs --status   # Show live quotas, DNS targets, and active account
 *   ./scripts/switch-cf-account.mjs --no-deploy # Switch domains/DNS only (skip dist/ upload)
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const ZONE_ID_A = '3552f4679e432276dd2699a6a588c524';
const DOMAINS = ['bhav.vrindopnishad.in', 'path.vrindopnishad.in'];
const PROJECT_NAME = 'the-vrinda';

const ACCOUNTS = {
  a: {
    key: 'a',
    label: 'Account A (Primary + DNS Zone)',
    accountId: '755b9a1ccd831885774adfd2898ab5bc',
    pagesHost: 'the-vrinda.pages.dev',
    envBackup: path.join(ROOT, 'backups/cloudflare-account-a-2026-12-14/env.local.account-a.bak'),
    tomlBackup: path.join(ROOT, 'backups/cloudflare-account-a-2026-12-14/wrangler.toml.account-a.bak'),
  },
  b: {
    key: 'b',
    label: 'Account B (Failover Compute)',
    accountId: '4104273056709adfa1e78cf597e5b2c9',
    pagesHost: 'the-vrinda-pd8.pages.dev',
    envBackup: path.join(ROOT, 'backups/cloudflare-account-b-2026-12-14/env.local.account-b.bak'),
    tomlBackup: path.join(ROOT, 'backups/cloudflare-account-b-2026-12-14/wrangler.toml.account-b.bak'),
  },
};

function parseEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const out = {};
  for (const raw of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || !line.includes('=')) continue;
    const idx = line.indexOf('=');
    const k = line.slice(0, idx).trim();
    const v = line.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
    out[k] = v;
  }
  return out;
}

async function cfApi(token, method, apiPath, body) {
  const res = await fetch(`https://api.cloudflare.com/client/v4${apiPath}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'vrindopnisad-switcher/1.0',
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  try {
    return { status: res.status, data: JSON.parse(text) };
  } catch {
    return { status: res.status, data: { success: false, raw: text } };
  }
}

async function fetchTodayRequests(token, accountId) {
  const now = new Date();
  const start = now.toISOString().slice(0, 10) + 'T00:00:00Z';
  const end = now.toISOString().slice(0, 19) + 'Z';
  const query = `query($acct: String!, $start: Time!, $end: Time!) {
    viewer {
      accounts(filter: {accountTag: $acct}) {
        pagesFunctionsInvocationsAdaptiveGroups(limit: 5, filter: {datetime_geq: $start, datetime_leq: $end}) {
          sum { requests errors }
        }
      }
    }
  }`;
  const res = await cfApi(token, 'POST', '/graphql', {
    query,
    variables: { acct: accountId, start, end },
  });
  const groups = res.data?.data?.viewer?.accounts?.[0]?.pagesFunctionsInvocationsAdaptiveGroups || [];
  const total = groups.reduce((acc, g) => acc + (g?.sum?.requests || 0), 0);
  const errors = groups.reduce((acc, g) => acc + (g?.sum?.errors || 0), 0);
  return { total, errors };
}

async function getDnsTargets(tokenA) {
  const res = await cfApi(tokenA, 'GET', `/zones/${ZONE_ID_A}/dns_records?per_page=100`);
  const recs = res.data?.result || [];
  const out = {};
  for (const d of DOMAINS) {
    const rec = recs.find((r) => r.name === d && r.type === 'CNAME');
    out[d] = rec ? { id: rec.id, content: rec.content, proxied: rec.proxied } : null;
  }
  return out;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  const args = process.argv.slice(2);
  const statusOnly = args.includes('--status') || args.includes('-s');
  const skipDeploy = args.includes('--no-deploy');
  const explicitTarget = args.find((a) => a === 'a' || a === 'b' || a === 'A' || a === 'B')?.toLowerCase();

  for (const cfg of Object.values(ACCOUNTS)) {
    if (!fs.existsSync(cfg.envBackup)) {
      throw new Error(`Missing credential backup: ${cfg.envBackup}`);
    }
    if (!fs.existsSync(cfg.tomlBackup)) {
      throw new Error(`Missing wrangler.toml backup: ${cfg.tomlBackup}`);
    }
  }

  const creds = {
    a: parseEnvFile(ACCOUNTS.a.envBackup),
    b: parseEnvFile(ACCOUNTS.b.envBackup),
  };
  const tokenA = creds.a.CLOUDFLARE_API_TOKEN;
  const tokenB = creds.b.CLOUDFLARE_API_TOKEN;
  if (!tokenA || !tokenB) {
    throw new Error('Missing CLOUDFLARE_API_TOKEN in Account A or Account B backup file.');
  }

  const [quotaA, quotaB, dnsTargets] = await Promise.all([
    fetchTodayRequests(tokenA, ACCOUNTS.a.accountId),
    fetchTodayRequests(tokenB, ACCOUNTS.b.accountId),
    getDnsTargets(tokenA),
  ]);

  const curEnv = parseEnvFile(path.join(ROOT, '.env.local'));
  const liveHost = dnsTargets['bhav.vrindopnishad.in']?.content || '';
  const currentLiveKey =
    liveHost === ACCOUNTS.b.pagesHost
      ? 'b'
      : liveHost === ACCOUNTS.a.pagesHost
        ? 'a'
        : curEnv.CLOUDFLARE_ACCOUNT_ID === ACCOUNTS.b.accountId
          ? 'b'
          : 'a';

  console.log('\n=== Cloudflare Account Status ===');
  console.log(`Live DNS target   : ${liveHost || 'unknown'} (${ACCOUNTS[currentLiveKey].label})`);
  console.log(`Local .env.local  : ${curEnv.CLOUDFLARE_ACCOUNT_ID || 'unset'}`);
  console.log(`Account A today   : ${quotaA.total.toLocaleString()} / 100,000 reqs (errors: ${quotaA.errors})`);
  console.log(`Account B today   : ${quotaB.total.toLocaleString()} / 100,000 reqs (errors: ${quotaB.errors})`);

  if (statusOnly) {
    return;
  }

  const targetKey = explicitTarget || (currentLiveKey === 'a' ? 'b' : 'a');
  const sourceKey = targetKey === 'a' ? 'b' : 'a';
  const target = ACCOUNTS[targetKey];
  const source = ACCOUNTS[sourceKey];
  const targetToken = creds[targetKey].CLOUDFLARE_API_TOKEN;
  const sourceToken = creds[sourceKey].CLOUDFLARE_API_TOKEN;

  console.log(`\nSwitching live Pages compute: ${source.label} -> ${target.label}\n`);

  // 1. Swap .env.local and wrangler.toml
  const envDest = path.join(ROOT, '.env.local');
  const tomlDest = path.join(ROOT, 'wrangler.toml');
  fs.copyFileSync(target.envBackup, envDest);
  fs.chmodSync(envDest, 0o600);
  fs.copyFileSync(target.tomlBackup, tomlDest);
  console.log(`[1/5] Updated .env.local & wrangler.toml -> ${target.accountId}`);

  // 2. Deploy dist/ + Functions to target account (unless --no-deploy)
  if (!skipDeploy) {
    const distDir = path.join(ROOT, 'dist');
    if (!fs.existsSync(path.join(distDir, 'index.html'))) {
      throw new Error('dist/index.html missing — run npm run build first.');
    }
    console.log(`[2/5] Deploying dist/ to ${target.label} (${target.pagesHost})...`);
    const dep = spawnSync(
      'npx',
      ['wrangler', 'pages', 'deploy', 'dist', '--project-name', PROJECT_NAME, '--branch', 'main', '--commit-dirty=true'],
      {
        cwd: ROOT,
        stdio: 'inherit',
        env: {
          ...process.env,
          CLOUDFLARE_ACCOUNT_ID: target.accountId,
          CLOUDFLARE_API_TOKEN: targetToken,
        },
      }
    );
    if (dep.status !== 0) {
      throw new Error(`wrangler pages deploy failed with exit code ${dep.status}`);
    }
  } else {
    console.log('[2/5] Skipped dist/ deploy (--no-deploy)');
  }

  // 3. Remove custom domains from old account Pages (ignore 404 if absent)
  console.log(`[3/5] Detaching custom domains from ${source.label}...`);
  for (const d of DOMAINS) {
    const del = await cfApi(sourceToken, 'DELETE', `/accounts/${source.accountId}/pages/projects/${PROJECT_NAME}/domains/${d}`);
    console.log(`      - ${d}: ${del.data?.success ? 'detached' : `status=${del.status}`}`);
  }

  // 4. Update DNS CNAME records in Account A Zone -> target pagesHost
  console.log(`[4/5] Pointing Account A DNS CNAMEs -> ${target.pagesHost}...`);
  for (const d of DOMAINS) {
    const rec = dnsTargets[d];
    if (!rec) throw new Error(`Missing CNAME record for ${d} in Account A DNS`);
    const patch = await cfApi(tokenA, 'PATCH', `/zones/${ZONE_ID_A}/dns_records/${rec.id}`, {
      type: 'CNAME',
      name: d.split('.')[0],
      content: target.pagesHost,
      proxied: true,
      ttl: 1,
    });
    if (!patch.data?.success) {
      throw new Error(`Failed updating DNS for ${d}: ${JSON.stringify(patch.data)}`);
    }
    console.log(`      - ${d} -> ${patch.data.result.content} (proxied)`);
  }

  // 5. Attach domains on target account Pages, purge cache, and poll activation
  console.log(`[5/5] Attaching custom domains on ${target.label} & purging Edge cache...`);
  for (const d of DOMAINS) {
    const add = await cfApi(targetToken, 'POST', `/accounts/${target.accountId}/pages/projects/${PROJECT_NAME}/domains`, { name: d });
    console.log(`      - ${d}: ${add.data?.result?.status || add.data?.errors?.[0]?.message || add.status}`);
  }
  await cfApi(tokenA, 'POST', `/zones/${ZONE_ID_A}/purge_cache`, { hosts: DOMAINS });

  for (let i = 0; i < 6; i++) {
    await sleep(4000);
    for (const d of DOMAINS) {
      await cfApi(targetToken, 'PATCH', `/accounts/${target.accountId}/pages/projects/${PROJECT_NAME}/domains/${d}`);
    }
    const list = await cfApi(targetToken, 'GET', `/accounts/${target.accountId}/pages/projects/${PROJECT_NAME}/domains`);
    const rows = (list.data?.result || []).filter((x) => DOMAINS.includes(x.name));
    const states = rows.map((x) => `${x.name}=${x.status}`).join(', ');
    console.log(`      - poll ${i + 1}: ${states}`);
    if (rows.length === DOMAINS.length && rows.every((x) => x.status === 'active')) {
      break;
    }
  }

  // Quick live HTTP verification
  for (const d of DOMAINS) {
    const r = await fetch(`https://${d}/`, { method: 'HEAD' });
    console.log(`      - live HEAD https://${d}/ -> HTTP ${r.status}`);
  }
  console.log(`\nDone! Live traffic is now on ${target.label} (${target.pagesHost}).\n`);
}

main().catch((err) => {
  console.error('\nERROR:', err.message || err);
  process.exit(1);
});
