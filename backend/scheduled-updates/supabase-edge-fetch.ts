// ============================================================================
// SUPABASE EDGE FUNCTION TEMPLATE: Scheduled Allowlisted Official Feed Fetcher
// Deploy via: supabase functions deploy scheduled-official-updates
// Schedule via pg_cron or Supabase Cron to run every 6 hours.
// NOTE: Uses SUPABASE_SERVICE_ROLE_KEY strictly inside server-side Edge runtime!
// ============================================================================

// @ts-nocheck
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const ALLOWLIST_SUFFIXES = ['gov.in', 'nic.in', 'ac.in', 'edu.in', 'samarth.edu.in'];

function isOfficialDomain(urlStr: string): boolean {
  try {
    const host = new URL(urlStr).hostname.toLowerCase();
    return ALLOWLIST_SUFFIXES.some((s) => host === s || host.endsWith(`.${s}`));
  } catch {
    return false;
  }
}

Deno.serve(async (_req) => {
  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const supabase = createClient(supabaseUrl, serviceKey);

  const { data: sources, error } = await supabase
    .from('update_sources')
    .select('*')
    .eq('is_enabled', true)
    .eq('supports_auto', true);

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }

  let queued = 0;
  for (const src of sources || []) {
    if (!src.feed_url || !isOfficialDomain(src.feed_url)) continue;
    try {
      const resp = await fetch(src.feed_url, {
        headers: { 'User-Agent': 'KripyanshCyberHubBot/2.0' }
      });
      if (!resp.ok) continue;
      const xml = await resp.text();
      const items = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];

      for (const block of items.slice(0, 10)) {
        const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(block);
        const linkMatch = /<link[^>]*>([\s\S]*?)<\/link>/i.exec(block);
        const title = (titleMatch?.[1] || '').replace(/<!\[CDATA\[|\]\]>|<[^>]+>/g, '').trim().slice(0, 200);
        const link = (linkMatch?.[1] || '').replace(/<!\[CDATA\[|\]\]>/g, '').trim();
        if (!title || !link || !isOfficialDomain(link)) continue;

        const { data: dup } = await supabase
          .from('notifications')
          .select('id')
          .or(`source_url.eq.${link},title.eq.${title}`)
          .limit(1);

        if (dup && dup.length > 0) continue;

        await supabase.from('notifications').insert({
          section_type: src.target_section || 'scheme',
          sub_category: 'Auto-Fetched Official Update',
          title,
          department: src.name,
          status: 'Active',
          approval_status: 'Pending Review',
          official_apply_url: link,
          source_url: link,
          source_name: src.name
        });
        queued += 1;
      }

      await supabase
        .from('update_sources')
        .update({ last_checked_at: new Date().toISOString(), last_status: 'Checked OK' })
        .eq('id', src.id);
    } catch {
      // Never bypass anti-bot; log safely for manual admin check
    }
  }

  return new Response(JSON.stringify({ ok: true, queued }), {
    headers: { 'Content-Type': 'application/json' }
  });
});
