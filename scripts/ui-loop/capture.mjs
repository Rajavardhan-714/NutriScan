import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const globalModules = process.env.APPDATA
  ? path.join(process.env.APPDATA, 'npm', 'node_modules')
  : '';

let playwright;
try {
  playwright = require('playwright');
} catch {
  playwright = require(path.join(globalModules, 'playwright'));
}

const { chromium } = playwright;

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const STITCH_DIR = path.join(ROOT_DIR, 'stitch_nutriscan_design_system');
const APP_BASE = 'http://localhost:3000';

const DESKTOP = { width: 1440, height: 900 };
const MOBILE = { width: 375, height: 812 };

const SCREENS = [
  {
    name: 'app_home_signed_out_desktop',
    stitchFolder: 'app_home_signed_out_desktop',
    appUrl: `${APP_BASE}/`,
    anchor: null,
    viewport: DESKTOP,
  },
  {
    name: 'app_home_signed_out_mobile',
    stitchFolder: 'app_home_signed_out_mobile',
    appUrl: `${APP_BASE}/`,
    anchor: null,
    viewport: MOBILE,
  },
  {
    name: 'app_home_signed_in_desktop',
    stitchFolder: 'app_home_signed_in_desktop',
    appUrl: `${APP_BASE}/dev-preview?state=header_signed_in_desktop`,
    anchor: '#header_signed_in_desktop > div',
    viewport: DESKTOP,
  },
  {
    name: 'app_home_signed_in_mobile',
    stitchFolder: 'app_home_signed_in_mobile',
    appUrl: `${APP_BASE}/dev-preview?state=header_signed_in_mobile`,
    anchor: '#header_signed_in_mobile > div',
    viewport: MOBILE,
  },
  {
    name: 'scan_progress_cancel_desktop',
    stitchFolder: 'scan_progress_cancel_desktop',
    appUrl: `${APP_BASE}/dev-preview?state=scan_progress_desktop`,
    anchor: '#scan_progress_desktop > div',
    viewport: DESKTOP,
  },
  {
    name: 'scan_progress_cancel_mobile',
    stitchFolder: 'scan_progress_cancel_mobile',
    appUrl: `${APP_BASE}/dev-preview?state=scan_progress_mobile`,
    anchor: '#scan_progress_mobile > div',
    viewport: MOBILE,
  },
  {
    name: 'scan_could_not_read_desktop',
    stitchFolder: 'scan_could_not_read_desktop',
    appUrl: `${APP_BASE}/dev-preview?state=unreadable`,
    anchor: '#unreadable > article',
    viewport: DESKTOP,
  },
  {
    name: 'scan_could_not_read_mobile',
    stitchFolder: 'scan_could_not_read_mobile',
    appUrl: `${APP_BASE}/dev-preview?state=unreadable`,
    anchor: '#unreadable > article',
    viewport: MOBILE,
  },
  {
    name: 'scan_camera_file_errors_desktop',
    stitchFolder: 'scan_camera_file_errors_desktop',
    appUrl: `${APP_BASE}/dev-preview?state=file_size`,
    anchor: '#file_size > div',
    viewport: DESKTOP,
  },
  {
    name: 'scan_camera_file_errors_mobile',
    stitchFolder: 'scan_camera_file_errors_mobile',
    appUrl: `${APP_BASE}/dev-preview?state=file_size`,
    anchor: '#file_size > div',
    viewport: MOBILE,
  },
  {
    name: 'scan_network_rate_errors_desktop',
    stitchFolder: 'scan_network_rate_errors_desktop',
    appUrl: `${APP_BASE}/dev-preview?state=connection_lost`,
    anchor: '#connection_lost > div',
    viewport: DESKTOP,
  },
  {
    name: 'scan_network_rate_errors_mobile',
    stitchFolder: 'scan_network_rate_errors_mobile',
    appUrl: `${APP_BASE}/dev-preview?state=connection_lost`,
    anchor: '#connection_lost > div',
    viewport: MOBILE,
  },
  {
    name: 'app_auth_modal_sign_in_desktop',
    stitchFolder: 'app_auth_modal_sign_in_desktop',
    appUrl: `${APP_BASE}/`,
    action: async (page) => {
      await page.getByRole('button', { name: 'Sign In' }).first().click();
      await page.waitForSelector('[role="dialog"]', { timeout: 5000 });
    },
    anchor: '[role="dialog"]',
    viewport: DESKTOP,
  },
  {
    name: 'app_auth_sheet_sign_in_mobile',
    stitchFolder: 'app_auth_sheet_sign_in_mobile',
    appUrl: `${APP_BASE}/`,
    action: async (page) => {
      await page.getByRole('button', { name: 'Sign In' }).first().click();
      await page.waitForSelector('[role="dialog"]', { timeout: 5000 });
    },
    anchor: '[role="dialog"]',
    viewport: MOBILE,
  },
  {
    name: 'app_auth_modal_create_account',
    stitchFolder: 'app_auth_modal_create_account',
    appUrl: `${APP_BASE}/`,
    action: async (page) => {
      await page.getByRole('button', { name: 'Sign In' }).first().click();
      await page.waitForSelector('[role="dialog"]', { timeout: 5000 });
      await page.locator('[role="dialog"]').getByRole('tab', { name: 'Create Account' }).click();
    },
    anchor: '[role="dialog"]',
    viewport: DESKTOP,
  },
  {
    name: 'app_auth_modal_sign_in_error',
    stitchFolder: 'app_auth_modal_sign_in_error',
    appUrl: `${APP_BASE}/dev-preview?state=signin_error`,
    anchor: '#signin_error > div',
    viewport: DESKTOP,
  },
  {
    name: 'app_auth_modal_account_created',
    stitchFolder: 'app_auth_modal_account_created',
    appUrl: `${APP_BASE}/dev-preview?state=confirmation_sent`,
    anchor: '#confirmation_sent > div',
    viewport: DESKTOP,
  },
  {
    name: 'auth_email_confirm_rate_limit_desktop',
    stitchFolder: 'auth_email_confirm_rate_limit_desktop',
    appUrl: `${APP_BASE}/dev-preview?state=resend_countdown`,
    anchor: '#resend_countdown > div',
    viewport: DESKTOP,
  },
  {
    name: 'auth_email_confirm_rate_limit_mobile',
    stitchFolder: 'auth_email_confirm_rate_limit_mobile',
    appUrl: `${APP_BASE}/dev-preview?state=resend_countdown`,
    anchor: '#resend_countdown > div',
    viewport: MOBILE,
  },
  {
    name: 'auth_session_expired_desktop',
    stitchFolder: 'auth_session_expired_desktop',
    appUrl: `${APP_BASE}/dev-preview?state=session_expired_file`,
    anchor: '#session_expired_file > div',
    viewport: DESKTOP,
  },
  {
    name: 'auth_session_expired_mobile',
    stitchFolder: 'auth_session_expired_mobile',
    appUrl: `${APP_BASE}/dev-preview?state=session_expired_file`,
    anchor: '#session_expired_file > div',
    viewport: MOBILE,
  },
  {
    name: 'auth_weak_password_desktop',
    stitchFolder: 'auth_weak_password_desktop',
    appUrl: `${APP_BASE}/dev-preview?state=weak_password`,
    anchor: '#weak_password > div',
    viewport: DESKTOP,
  },
  {
    name: 'auth_weak_password_mobile',
    group: 'home-scanner-auth',
    stitchFolder: 'auth_weak_password_mobile',
    appUrl: `${APP_BASE}/dev-preview?state=weak_password`,
    anchor: '#weak_password > div',
    viewport: MOBILE,
  },
  // === RESULTS, HISTORY & PROFILE ===
  {
    name: 'results_loading_skeleton',
    group: 'results-history-profile',
    stitchFolder: 'results_loading_skeleton',
    appUrl: `${APP_BASE}/dev-preview?state=results_skeleton`,
    anchor: '#results_skeleton > div',
    viewport: DESKTOP,
  },
  {
    name: 'results_default_desktop',
    group: 'results-history-profile',
    stitchFolder: 'results_default_desktop',
    appUrl: `${APP_BASE}/dev-preview?state=results_default_desktop`,
    anchor: '#results_default_desktop > div',
    viewport: DESKTOP,
  },
  {
    name: 'results_default_mobile',
    group: 'results-history-profile',
    stitchFolder: 'results_default_mobile',
    appUrl: `${APP_BASE}/dev-preview?state=results_default_mobile`,
    anchor: '#results_default_mobile > div',
    viewport: MOBILE,
  },
  {
    name: 'results_allergen_alert',
    group: 'results-history-profile',
    stitchFolder: 'results_allergen_alert',
    appUrl: `${APP_BASE}/dev-preview?state=results_allergen_capped`,
    anchor: '#results_allergen_capped > div',
    viewport: DESKTOP,
  },
  {
    name: 'results_allergen_unreviewed_desktop',
    group: 'results-history-profile',
    stitchFolder: 'results_allergen_unreviewed_desktop',
    appUrl: `${APP_BASE}/dev-preview?state=results_allergen_uncapped`,
    anchor: '#results_allergen_uncapped > div',
    viewport: DESKTOP,
  },
  {
    name: 'results_allergen_unreviewed_mobile',
    group: 'results-history-profile',
    stitchFolder: 'results_allergen_unreviewed_mobile',
    appUrl: `${APP_BASE}/dev-preview?state=results_allergen_uncapped`,
    anchor: '#results_allergen_uncapped > div',
    viewport: MOBILE,
  },
  {
    name: 'results_diabetic_profile',
    group: 'results-history-profile',
    stitchFolder: 'results_diabetic_profile',
    appUrl: `${APP_BASE}/dev-preview?state=results_diabetic`,
    anchor: '#results_diabetic > div',
    viewport: DESKTOP,
  },
  {
    name: 'results_incomplete_analysis',
    group: 'results-history-profile',
    stitchFolder: 'results_incomplete_analysis',
    appUrl: `${APP_BASE}/dev-preview?state=results_incomplete`,
    anchor: '#results_incomplete > div',
    viewport: DESKTOP,
  },
  {
    name: 'results_score_floor_0_desktop',
    group: 'results-history-profile',
    stitchFolder: 'results_score_floor_0_desktop',
    appUrl: `${APP_BASE}/dev-preview?state=results_score_floor`,
    anchor: '#results_score_floor > div',
    viewport: DESKTOP,
  },
  {
    name: 'results_score_floor_0_mobile',
    group: 'results-history-profile',
    stitchFolder: 'results_score_floor_0_mobile',
    appUrl: `${APP_BASE}/dev-preview?state=results_score_floor`,
    anchor: '#results_score_floor > div',
    viewport: MOBILE,
  },
  {
    name: 'results_empty_list_desktop',
    group: 'results-history-profile',
    stitchFolder: 'results_empty_list_desktop',
    appUrl: `${APP_BASE}/dev-preview?state=results_empty_list`,
    anchor: '#results_empty_list > div',
    viewport: DESKTOP,
  },
  {
    name: 'results_empty_list_mobile',
    group: 'results-history-profile',
    stitchFolder: 'results_empty_list_mobile',
    appUrl: `${APP_BASE}/dev-preview?state=results_empty_list`,
    anchor: '#results_empty_list > div',
    viewport: MOBILE,
  },
  {
    name: 'results_edit_toast',
    group: 'results-history-profile',
    stitchFolder: 'results_edit_toast',
    appUrl: `${APP_BASE}/dev-preview?state=results_edit_toast`,
    anchor: '#results_edit_toast > div',
    viewport: DESKTOP,
  },
  {
    name: 'results_row_recheck_unknown_desktop',
    group: 'results-history-profile',
    stitchFolder: 'results_row_recheck_unknown_desktop',
    appUrl: `${APP_BASE}/dev-preview?state=results_row_recheck_unknown`,
    anchor: '#results_row_recheck_unknown > ul',
    viewport: DESKTOP,
  },
  {
    name: 'results_row_recheck_unknown_mobile',
    group: 'results-history-profile',
    stitchFolder: 'results_row_recheck_unknown_mobile',
    appUrl: `${APP_BASE}/dev-preview?state=results_row_recheck_unknown`,
    anchor: '#results_row_recheck_unknown > ul',
    viewport: MOBILE,
  },
  {
    name: 'results_reopened_rescore_desktop',
    group: 'results-history-profile',
    stitchFolder: 'results_reopened_rescore_desktop',
    appUrl: `${APP_BASE}/dev-preview?state=results_profile_changed`,
    anchor: '#results_profile_changed > div',
    viewport: DESKTOP,
  },
  {
    name: 'results_reopened_rescore_mobile',
    group: 'results-history-profile',
    stitchFolder: 'results_reopened_rescore_mobile',
    appUrl: `${APP_BASE}/dev-preview?state=results_profile_changed`,
    anchor: '#results_profile_changed > div',
    viewport: MOBILE,
  },
  {
    name: 'history_default_desktop',
    group: 'results-history-profile',
    stitchFolder: 'history_default_desktop',
    appUrl: `${APP_BASE}/dev-preview?state=history_default`,
    anchor: '#history_default > div',
    viewport: DESKTOP,
  },
  {
    name: 'history_default_mobile',
    group: 'results-history-profile',
    stitchFolder: 'history_default_mobile',
    appUrl: `${APP_BASE}/dev-preview?state=history_default`,
    anchor: '#history_default > div',
    viewport: MOBILE,
  },
  {
    name: 'history_loading',
    group: 'results-history-profile',
    stitchFolder: 'history_loading',
    appUrl: `${APP_BASE}/dev-preview?state=history_loading`,
    anchor: '#history_loading > div',
    viewport: DESKTOP,
  },
  {
    name: 'history_empty',
    group: 'results-history-profile',
    stitchFolder: 'history_empty',
    appUrl: `${APP_BASE}/dev-preview?state=history_empty`,
    anchor: '#history_empty > div',
    viewport: DESKTOP,
  },
  {
    name: 'history_error',
    group: 'results-history-profile',
    stitchFolder: 'history_error',
    appUrl: `${APP_BASE}/dev-preview?state=history_error`,
    anchor: '#history_error > div',
    viewport: DESKTOP,
  },
  {
    name: 'history_delete_swipe_mobile',
    group: 'results-history-profile',
    stitchFolder: 'history_delete_swipe_mobile',
    appUrl: `${APP_BASE}/dev-preview?state=history_delete_swipe`,
    anchor: '#history_delete_swipe > div',
    viewport: MOBILE,
  },
  {
    name: 'history_deleted_empty_undo_desktop',
    group: 'results-history-profile',
    stitchFolder: 'history_deleted_empty_undo_desktop',
    appUrl: `${APP_BASE}/dev-preview?state=history_deleted_empty_undo`,
    anchor: '#history_deleted_empty_undo > div',
    viewport: DESKTOP,
  },
  {
    name: 'history_deleted_empty_undo_mobile',
    group: 'results-history-profile',
    stitchFolder: 'history_deleted_empty_undo_mobile',
    appUrl: `${APP_BASE}/dev-preview?state=history_deleted_empty_undo`,
    anchor: '#history_deleted_empty_undo > div',
    viewport: MOBILE,
  },
  {
    name: 'profile_default_desktop',
    group: 'results-history-profile',
    stitchFolder: 'profile_default_desktop',
    appUrl: `${APP_BASE}/dev-preview?state=profile_default`,
    anchor: '#profile_default > div',
    viewport: DESKTOP,
  },
  {
    name: 'profile_default_mobile',
    group: 'results-history-profile',
    stitchFolder: 'profile_default_mobile',
    appUrl: `${APP_BASE}/dev-preview?state=profile_default`,
    anchor: '#profile_default > div',
    viewport: MOBILE,
  },
  {
    name: 'profile_edited',
    group: 'results-history-profile',
    stitchFolder: 'profile_edited',
    appUrl: `${APP_BASE}/dev-preview?state=profile_edited`,
    anchor: '#profile_edited > div',
    viewport: DESKTOP,
  },
  {
    name: 'profile_saving',
    group: 'results-history-profile',
    stitchFolder: 'profile_saving',
    appUrl: `${APP_BASE}/dev-preview?state=profile_saving`,
    anchor: '#profile_saving > div',
    viewport: DESKTOP,
  },
  {
    name: 'profile_saved_toast',
    group: 'results-history-profile',
    stitchFolder: 'profile_saved_toast',
    appUrl: `${APP_BASE}/dev-preview?state=profile_saved_toast`,
    anchor: '#profile_saved_toast > div',
    viewport: DESKTOP,
  },
  {
    name: 'profile_error',
    group: 'results-history-profile',
    stitchFolder: 'profile_error',
    appUrl: `${APP_BASE}/dev-preview?state=profile_error`,
    anchor: '#profile_error > div',
    viewport: DESKTOP,
  },
  {
    name: 'profile_loading',
    group: 'results-history-profile',
    stitchFolder: 'profile_loading',
    appUrl: `${APP_BASE}/dev-preview?state=profile_loading`,
    anchor: '#profile_loading > div',
    viewport: DESKTOP,
  },
  {
    name: 'profile_load_failed_desktop',
    group: 'results-history-profile',
    stitchFolder: 'profile_load_failed_desktop',
    appUrl: `${APP_BASE}/dev-preview?state=profile_load_failed`,
    anchor: '#profile_load_failed > div',
    viewport: DESKTOP,
  },
  {
    name: 'profile_load_failed_mobile',
    group: 'results-history-profile',
    stitchFolder: 'profile_load_failed_mobile',
    appUrl: `${APP_BASE}/dev-preview?state=profile_load_failed`,
    anchor: '#profile_load_failed > div',
    viewport: MOBILE,
  },
  {
    name: 'profile_discard_changes_desktop',
    group: 'results-history-profile',
    stitchFolder: 'profile_discard_changes_desktop',
    appUrl: `${APP_BASE}/dev-preview?state=profile_discard_changes`,
    anchor: '#profile_discard_changes > div',
    viewport: DESKTOP,
  },
  {
    name: 'profile_discard_changes_mobile',
    group: 'results-history-profile',
    stitchFolder: 'profile_discard_changes_mobile',
    appUrl: `${APP_BASE}/dev-preview?state=profile_discard_changes`,
    anchor: '#profile_discard_changes > div',
    viewport: MOBILE,
  },
];

function parseArgs() {
  const args = process.argv.slice(2);
  let iter = 0;
  let group = 'home-scanner-auth';
  let only = null;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--iter' && args[i + 1] !== undefined) iter = Number(args[++i]);
    else if (args[i] === '--group' && args[i + 1]) group = args[++i];
    else if (args[i] === '--only' && args[i + 1]) only = new Set(args[++i].split(',').map((s) => s.trim()));
  }
  return { iter, group, only };
}

async function waitForPageReady(page) {
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  await page.evaluate(async () => {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }
  });
  await page.waitForTimeout(200);
}

async function main() {
  const { iter, group, only } = parseArgs();
  const outBase = path.join(ROOT_DIR, 'docs', 'ui-loop', group, `iter-${iter}`);
  const appOutDir = path.join(outBase, 'app');
  const stitchOutDir = path.join(outBase, 'stitch');
  fs.mkdirSync(appOutDir, { recursive: true });
  fs.mkdirSync(stitchOutDir, { recursive: true });

  const list = only
    ? SCREENS.filter((s) => only.has(s.name))
    : SCREENS.filter((s) => (s.group ?? 'home-scanner-auth') === group);
  const browser = await chromium.launch({ channel: 'chrome', headless: true });

  const results = { captured: [], failed: [] };

  try {
    for (const item of list) {
      const vpTag = item.viewport.width;
      const appDest = path.join(appOutDir, `${item.name}-${vpTag}.png`);
      const stitchDest = path.join(stitchOutDir, `${item.name}-${vpTag}.png`);

      // 1. Capture App
      const appCtx = await browser.newContext({ viewport: item.viewport });
      const appPage = await appCtx.newPage();
      try {
        await appPage.goto(item.appUrl, { waitUntil: 'networkidle', timeout: 25000 });
        await waitForPageReady(appPage);
        if (item.action) {
          await item.action(appPage);
          await appPage.waitForTimeout(300);
        }
        if (item.anchor) {
          const el = appPage.locator(item.anchor).first();
          await el.waitFor({ state: 'visible', timeout: 8000 });
          await el.screenshot({ path: appDest });
        } else {
          await appPage.screenshot({ path: appDest, fullPage: true });
        }
        results.captured.push(`app:${item.name}-${vpTag}`);
      } catch (err) {
        results.failed.push(`app:${item.name}-${vpTag} -> ${err.message}`);
      } finally {
        await appCtx.close();
      }

      // 2. Capture Stitch code.html
      const stitchHtml = path.join(STITCH_DIR, item.stitchFolder, 'code.html');
      if (!fs.existsSync(stitchHtml)) {
        results.failed.push(`stitch:${item.name}-${vpTag} -> missing code.html`);
        continue;
      }

      const stitchCtx = await browser.newContext({ viewport: item.viewport });
      const stitchPage = await stitchCtx.newPage();
      try {
        await stitchPage.goto(pathToFileURL(stitchHtml).href, { waitUntil: 'networkidle', timeout: 25000 });
        await waitForPageReady(stitchPage);
        await stitchPage.screenshot({ path: stitchDest, fullPage: true });
        results.captured.push(`stitch:${item.name}-${vpTag}`);
      } catch (err) {
        results.failed.push(`stitch:${item.name}-${vpTag} -> ${err.message}`);
      } finally {
        await stitchCtx.close();
      }
    }
  } finally {
    await browser.close();
  }

  console.log(`CAPTURED (${results.captured.length}):`);
  for (const c of results.captured) console.log(`  + ${c}`);
  console.log(`FAILED (${results.failed.length}):`);
  for (const f of results.failed) console.log(`  - ${f}`);

  if (results.failed.length > 0) {
    process.exitCode = 1;
  }
}

main();
